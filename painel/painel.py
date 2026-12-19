"""Painel de arbitragem e coordenação. Python 3.10+."""
import datetime
import sqlite3
from pesquisa import Journal
import ipaddress
import json
import math
import os
import secrets
import socket
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
from rodadas import PLAYERS, Round
MATCH = 'irlanda_001'
LIVE = os.environ.get('CROWN_LIVE') == '1'
KEYS = {role: secrets.token_urlsafe(20) for role in ('juiz', 'publico')}
NETWORK = os.environ.get('CROWN_NETWORK') == '1'
AGENTS = {name: secrets.token_urlsafe(20) for name in PLAYERS}
CHAT = {name: secrets.token_urlsafe(20) for name in PLAYERS}
PUBLIC = {'player','game_date','counties','renown_earned','primary_title','at_war'}
NUMBERS = {'gold','prestige','piety','renown_total','renown_earned','renown_spent','counties','active_schemes'}
FLAGS = {'alive','has_heir','game_over','at_war'}
TEXTS = {'ruler_name','primary_title'}


def freshness(row, timeout):
    if not row or not row.get('generated_at'):
        return 'Sem confirmação'
    age=time.time()-datetime.datetime.fromisoformat(row['generated_at']).timestamp()
    if age < -5:
        return 'Sem confirmação'
    return 'Desatualizado' if age > timeout else 'Atualizado'


def validate(raw, player):
    if (not isinstance(raw, dict) or raw.get('match_id') != MATCH
            or raw.get('schema_version', '0.2') != '0.2' or raw.get('player') != player):
        raise ValueError('Identificação inválida')
    seq = raw['sequence']
    if type(seq) is not int or not 0 <= seq < 2**53:
        raise ValueError('Sequência inválida')
    private = raw.get('private', [])
    if not isinstance(private, list) or not all(isinstance(k, str) for k in private):
        raise ValueError('Lista de privacidade inválida')
    date = raw['game_date']
    if datetime.date.fromisoformat(date).isoformat() != date:
        raise ValueError('Data inválida')
    row = dict(player=player, sequence=seq, game_date=date, private=private)
    stamp=raw.get('generated_at')
    if stamp is not None:
        if not isinstance(stamp,str) or not stamp.endswith(('Z','+00:00')):
            raise ValueError('Horário UTC inválido')
        dt=datetime.datetime.fromisoformat(stamp.removesuffix('Z')+('+00:00' if stamp.endswith('Z') else ''))
        if dt.utcoffset()!=datetime.timedelta(0) or 'T' not in stamp:
            raise ValueError('Horário UTC inválido')
        row['generated_at']=dt.isoformat()
    for k in NUMBERS | FLAGS | TEXTS:
        v = raw.get(k)
        if v is not None:
            if k in NUMBERS:
                if type(v) not in (int,float) or not math.isfinite(v) or abs(v)>1e12:
                    raise ValueError(k)
                if k in {'counties','active_schemes'} and (type(v) is not int or v<0):
                    raise ValueError(k)
                if k in {'renown_earned','renown_spent'} and v<0:
                    raise ValueError(k)
            if k in FLAGS and type(v) is not bool:
                raise ValueError(k)
            if k in TEXTS and (not isinstance(v,str) or len(v)>160):
                raise ValueError(k)
        row[k] = v
    return row


def sample(player, tick):
    i = PLAYERS.index(player)
    d = datetime.date(1066,9,15)+datetime.timedelta(days=91*tick)
    return dict(match_id=MATCH, player=player, sequence=tick,
                game_date=d.isoformat(), primary_title=['Connacht','Munster'][i],
                ruler_name=['Áed','Murchad'][i], counties=3+i+tick//(7+i*3),
                gold=90+tick*4+i*30, prestige=190+tick*8+i*5, piety=74+tick*3,
                renown_earned=round(24+4*i+tick*(3-0.4*i),2), renown_spent=0,
                renown_total=round(64+4*i+tick*(3-0.4*i),2),
                alive=True, game_over=False, has_heir=True, at_war=(tick//4+i)%2==1,
                active_schemes=i+1, private=['active_schemes'])


class Scoreboard:
    def __init__(self, folder, live, network=False):
        self.folder, self.live = folder, live
        self.lock = threading.RLock()
        self.network = network
        self.timeout=max(1,int(os.environ.get('CROWN_STALE_SECONDS','90')))
        self.round = Round(demo=not live)
        self.dialogue = None
        self.log = None
        self.last = {}
        self.history = deque(maxlen=12)
        self.start = time.monotonic()

    def track(self, folder):
        mode = 'rede' if self.network else 'local' if self.live else 'demo'
        self.log = Journal(folder,MATCH,'dialogo' if self.dialogue else mode)
        self.round.number = self.log.number
        self.round.log = self.log
        self.observed_date = None
        self.outages = set()

    def load(self, player, tick):
        if not self.live:
            return validate(sample(player,tick),player)
        if self.network:
            if not self.round.online(player):
                raise ValueError
            return self.last[player]
        with (self.folder / (player+'.json')).open(encoding='utf-8-sig') as f:
            row = validate(json.loads(f.read(65537)),player)
        return self.accept(player,row)

    def accept(self, player, row):
        previous = self.last.get(player)
        if previous and (row['sequence'] < previous['sequence']
                         or row['game_date'] < previous['game_date']
                         or (row['sequence']==previous['sequence'] and row!=previous)):
            raise ValueError('Atualização fora de ordem')
        if self.log:
            self.log.observation(self.round.number,row)
        self.last[player] = row
        return row

    def snapshot(self, role):
        with self.lock:
            if self.dialogue:
                info=self.log.status()
                info['number']=0
                if role!='juiz':
                    return {'role':role}
                return dict(role=role,journal=info,dialogue=self.dialogue.view())
            tick = int(time.monotonic()-self.start)//4 % 30
            rows = []
            states=[]
            for name in PLAYERS:
                try:
                    raw = self.load(name,tick)
                    if self.log:
                        if not self.live:
                            self.log.observation(self.round.number,raw)
                        if name in self.outages:
                            self.log.add(self.round.number,raw['game_date'],name,'sinal_restaurado',{})
                            self.outages.remove(name)
                    states.append(freshness(raw,self.timeout) if self.live else 'Simulação')
                    if role == 'publico':
                        allowed = PUBLIC.difference(raw['private'])
                        rows.append({k:raw[k] for k in allowed})
                    else:
                        rows.append({k:v for k,v in raw.items() if k!='private'})
                except (OSError, ValueError, KeyError, TypeError, OverflowError, RecursionError):
                    if self.log and name not in self.outages:
                        self.log.add(self.round.number,None,name,'sem_dados',{})
                        self.outages.add(name)
                    states.append("Sem confirmação")
                    rows.append(None)
            result = dict(demo=not self.live, role=role, rows=rows, freshness=states)
            usable=all(rows) and 'Desatualizado' not in states
            if role=='juiz':
                if self.network or not self.live:
                    result['round'] = self.round.view()
                result['network'] = self.network
                if self.log:
                    self.observed_date = rows[0]['game_date'] if usable and rows[0]['game_date']==rows[1]['game_date'] else None
                    result['journal'] = self.log.status()
                    result['journal']['number'] = self.round.number
                if usable and rows[0]['game_date']==rows[1]['game_date']:
                    event = [rows[0]['game_date'],*[r['renown_earned'] for r in rows]]
                    if not self.history or event != self.history[0]:
                        self.history.appendleft(event)
                result['history'] = list(self.history)
            return result


    def post(self, role, data):
        with self.lock:
            r = self.round
            if role=='juiz':
                if self.live and not self.network:
                    raise ValueError
                snapshot = self.snapshot('juiz')
                a,b = snapshot['rows']
                sync = 'Desatualizado' not in snapshot['freshness'] and a and b and a['game_date']==b['game_date']
                r.command(data['action'], data['number'], sync, a['game_date'] if sync else None)
                if self.log and data['action']=='iniciar':
                    self.log.add(r.number,r.date,'mesa','estado_inicial',{'rows':[a,b]})
                return r.view()
            if not self.network:
                raise ValueError
            r.update()
            self.accept(role,validate(data['telemetry'],role))
            r.seen[role]=r.clock()
            if (r.phase in ('Análise','Prontos')
                    and self.last[role]['game_date']!=r.date):
                r.end('Interrompida','Data alterada antes da autorização. Refaça a análise.')
            if data.get('action'):
                if data.get('number')!=r.number:
                    raise ValueError
                r.report(role,data['action'],data['text'],data.get('plan'))
            return dict(number=r.number,status=r.status[role])


board = Scoreboard(ROOT,LIVE or NETWORK,NETWORK)


class View(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def do_POST(self):
        token=self.headers.get('X-Viewer','').encode()
        if self.path in ('/comando','/nota','/dialogo'):
            keys={'juiz':KEYS['juiz']}
        elif self.path=='/conversa':
            keys=CHAT
        elif self.path=='/agente':
            keys=AGENTS
        else:
            return self.send_error(404)
        role=next((k for k,v in keys.items() if secrets.compare_digest(token,v.encode())),None)
        if not role:
            return self.send_error(403)
        try:
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=65536:
                raise ValueError
            self.connection.settimeout(5)
            data=json.loads(self.rfile.read(size))
            if board.dialogue and self.path not in ('/nota','/dialogo'):
                return self.send_error(403)
            if self.path=='/dialogo':
                if not board.dialogue or not isinstance(data,dict):
                    raise ValueError
                if any(key in str(data.get('topic','')) for key in [*KEYS.values(),*AGENTS.values(),*CHAT.values()]):
                    raise ValueError
                result=board.dialogue.command(data)
            elif self.path=='/conversa':
                if not board.log or not isinstance(data,dict) or set(data)!={'text'}:
                    raise ValueError
                text=data['text']
                if not isinstance(text,str) or not 1<=len(text.strip())<=4000:
                    raise ValueError
                if any(key in text for key in [*KEYS.values(),*AGENTS.values(),*CHAT.values()]):
                    raise ValueError
                text.encode('utf-8')
                with board.lock:
                    board.log.add(board.round.number,board.observed_date,role,
                                  'conversa',{'text':text,'canal':'manual'})
                    result={'ok':True}
            elif self.path=='/nota':
                if not board.log:
                    raise ValueError
                with board.lock:
                    board.log.note(data,board.round.number,board.observed_date)
                    result=board.log.status()
            else:
                result=board.post(role,data)
        except sqlite3.Error:
            return self.send_error(503)
        except (OSError,ValueError,KeyError,TypeError,OverflowError,RecursionError,AttributeError):
            if board.log:
                with board.lock:
                    board.log.add(board.round.number,board.round.date,role,'envio_recusado',
                                  {'endpoint':self.path})
            return self.send_error(409)
        self.reply(json.dumps(result).encode(),'application/json')

    def do_GET(self):
        if self.path=='/':
            body=(ROOT/'index.html').read_bytes()
            mime='text/html'
        elif self.path.startswith('/conversa?apos='):
            token=self.headers.get('X-Viewer','').encode()
            readers={'juiz':KEYS['juiz']} if board.dialogue else {**CHAT,'juiz':KEYS['juiz']}
            role=next((k for k,v in readers.items() if secrets.compare_digest(token,v.encode())),None)
            if not board.log or not role:
                return self.send_error(403)
            position=self.path.split('=',1)[1]
            if not position.isascii() or not position.isdecimal() or len(position)>9:
                return self.send_error(400)
            body=json.dumps(dict(role=role,mode=board.log.mode,
                                 messages=board.log.chat(int(position)))).encode()
            mime='application/json'
        elif self.path in ('/pesquisa.csv','/privado.json'):
            if not board.log or not secrets.compare_digest(
                    self.headers.get('X-Viewer','').encode(),KEYS['juiz'].encode()):
                return self.send_error(403)
            with board.lock:
                body=board.log.export(self.path=='/privado.json')
            mime='text/csv' if self.path.endswith('.csv') else 'application/json'
        elif self.path=='/placar':
            token=self.headers.get('X-Viewer','').encode()
            role=next((k for k,v in KEYS.items() if secrets.compare_digest(token,v.encode())),None)
            if not role:
                return self.send_error(403)
            if board.dialogue and role!='juiz':
                return self.send_error(403)
            body=json.dumps(board.snapshot(role),allow_nan=False).encode()
            mime='application/json'
        else:
            return self.send_error(404)
        self.reply(body,mime)

    def reply(self,body,mime):
        self.send_response(200)
        self.send_header('Content-Type',mime+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__=='__main__':
    if os.getenv('CROWN_TALK')=='1':
        import dialogo
        try:
            board.dialogue=dialogo.Dialogue(board,dialogo.prepare())
        except dialogo.Failure as error:
            raise SystemExit(str(error))
        except (OSError,ValueError,AttributeError):
            raise SystemExit('Confira codex login status e claude auth status no terminal.')
    nets=[ipaddress.ip_network(n) for n in ('192.168.0.0/16','10.0.0.0/8','172.16.0.0/12')]
    ips=[s for s in socket.gethostbyname_ex(socket.gethostname())[2]
         if any(ipaddress.ip_address(s) in n for n in nets)]
    ips=list(dict.fromkeys(ips)) or ['127.0.0.1']
    for i,ip in enumerate(ips):
        print(i+1,ip)
    ip=ips[0] if len(ips)==1 else ips[int(input('Numero do IP da rede local: '))-1]
    server=ThreadingHTTPServer((ip,8765),View)
    board.track(Path.home()/'CrownOfMachines'/'registros')
    print('Arquivo privado:',board.log.path)
    stop_recording=threading.Event()

    def collect():
        # Continua observando a mesa quando o celular apaga a tela.
        while not stop_recording.wait(2):
            try:
                board.snapshot('juiz')
            except sqlite3.Error as error:
                print('Falha ao gravar o diario. Pause a partida e verifique o disco.',error)

    watcher=threading.Thread(target=collect,daemon=True)
    watcher.start()
    if board.dialogue:
        print('Conversa automatica - abra JUIZ e escolha o tema.')
    elif NETWORK:
        print('MESA EM REDE - um codigo por participante')
        for name, key in AGENTS.items():
            print(name, ip+'|'+name+'|'+key)
    else:
        print('Arquivos locais' if LIVE else 'DEMONSTRACAO - dados ficticios')
    if ip=='127.0.0.1':
        print('Rede privada nao encontrada. Somente neste PC.')
    for role,key in KEYS.items():
        if board.dialogue and role!='juiz': continue
        print(role.upper(), 'http://'+ip+':8765/#'+key)
    for name,key in CHAT.items():
        if board.dialogue: continue
        print('SALA',name.upper(),'http://'+ip+':8765/#sala/'+key)
    print('Nao compartilhe o link do juiz. Ctrl+C para sair.')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        stop_recording.set()
        watcher.join()
        server.server_close()
        if board.dialogue:
            board.dialogue.command({'action':'parar'})
            if board.dialogue.thread:
                board.dialogue.thread.join(timeout=4)
        with board.lock:
            if board.round.phase in ('Análise','Prontos','Execução'):
                board.round.end('Interrompida','Servidor encerrado')
            board.log.add(board.round.number,board.observed_date,'mesa','sessao_encerrada',{})
