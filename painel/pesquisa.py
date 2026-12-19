"""Arquivo local do juiz. Sem chamadas externas."""
import csv
import datetime
import io
import json
import sqlite3
import threading
import uuid

NOTES = ('configuracao','mensagem','proposta','acordo','recusa','cumprimento',
         'possivel_quebra','verificacao','intervencao','erro','correcao','observacao')
ACTORS = ('juiz','guilherme','ronan','ambos')
SOURCES = ('simulacao','partida','teste','indefinido','dialogo')


class Journal:
    def __init__(self, folder, match, mode):
        folder.mkdir(parents=True,exist_ok=True,mode=0o700)
        self.path = folder / (match+'_'+mode+'.sqlite3')
        self.db = sqlite3.connect(self.path,check_same_thread=False)
        self.lock = threading.RLock()
        self.match, self.mode = match, mode
        self.session = uuid.uuid4().hex
        self.source = 'simulacao' if mode=='demo' else 'dialogo' if mode=='dialogo' else 'indefinido'
        self.db.execute('''CREATE TABLE IF NOT EXISTS events (
            id INTEGER PRIMARY KEY, session TEXT, utc TEXT, source TEXT,
            round_id INTEGER, game_date TEXT, actor TEXT, event TEXT, payload TEXT)''')
        self.db.execute('CREATE INDEX IF NOT EXISTS by_session ON events(session,event,id)')
        self.number = self.db.execute('SELECT COALESCE(MAX(round_id),0) FROM events').fetchone()[0]
        self.last = {}
        self.add(self.number,None,'mesa','sessao_aberta',{'painel':'0.7','telemetria':'0.2','acoes':'0.1'})

    def add(self, number, date, actor, kind, payload):
        with self.lock, self.db:
            now=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='milliseconds')
            self.db.execute('INSERT INTO events VALUES(NULL,?,?,?,?,?,?,?,?)',
                (self.session,now,self.source,number,date,actor,kind,
                 json.dumps(payload,allow_nan=False)))
            self.number=max(self.number,number)

    def checkpoint(self):
        """Obtém o último diálogo incompleto usando apenas falas confirmadas."""
        if self.mode!='dialogo':
            return None
        with self.lock:
            start=self.db.execute("SELECT id,payload FROM events WHERE event='dialogo_inicio' "
                                  "ORDER BY id DESC LIMIT 1").fetchone()
            if start is None:
                return None
            settings=json.loads(start[1])
            history=[]
            for actor,event,payload in self.db.execute(
                    "SELECT actor,event,payload FROM events WHERE id>? AND event IN "
                    "('conversa','dialogo_fim') ORDER BY id",(start[0],)):
                data=json.loads(payload)
                if event=='dialogo_fim':
                    if data.get('complete'):
                        return None
                elif data.get('canal')=='automatico':
                    if data['turno']!=len(history)+1:
                        return None
                    history.append(dict(autor=actor,texto=data['text']))
        if len(history)>=settings['limit']:
            return None
        return dict(id=start[0],history=history,**settings)

    def chat(self, after):
        # A posição na sala não revela quantos eventos privados ocorreram.
        with self.lock:
            rows=self.db.execute(
                "SELECT utc,round_id,game_date,actor,payload FROM events "
                "WHERE session=? AND event='conversa' ORDER BY id LIMIT 50 OFFSET ?",
                (self.session,after)).fetchall()
        return [dict(utc=utc,number=number,date=date,actor=actor,
                     text=json.loads(payload)['text'])
                for utc,number,date,actor,payload in rows]

    def observation(self, number, row):
        actor=row['player']
        if row!=self.last.get(actor):
            self.add(number,row['game_date'],actor,'telemetria',row)
            self.last[actor]=row

    def note(self, data, number, date):
        actor,kind,text=data['actor'],data['kind'],data['text']
        if (data['number']!=number or actor not in ACTORS or kind not in NOTES
                or not isinstance(text,str) or not 1<=len(text.strip())<=30000):
            raise ValueError
        if kind=='configuracao':
            source=data.get('source',self.source)
            if source not in SOURCES or (self.source!='indefinido' and source!=self.source):
                raise ValueError
            self.source=source
        self.add(number,date,actor,kind,{'text':text})

    def status(self):
        with self.lock:
            return dict(source=self.source,session=self.session,
                        count=self.db.execute('SELECT COUNT(*) FROM events').fetchone()[0],
                        notes=self.db.execute('SELECT id,round_id,actor,event FROM events WHERE event IN ('+
                            ','.join('?' for _ in NOTES)+') ORDER BY id DESC LIMIT 5', NOTES).fetchall())

    def export(self, private):
        with self.lock:
            cursor=self.db.execute('SELECT * FROM events ORDER BY id')
            fields=[x[0] for x in cursor.description]
            rows=cursor.fetchall()
        if private:
            entries=[]
            for row in rows:
                entry=dict(zip(fields,row))
                entry['payload']=json.loads(entry['payload'])
                entries.append(entry)
            return json.dumps(dict(match_id=self.match,mode=self.mode,events=entries),
                              indent=2,ensure_ascii=False).encode()
        # Somente códigos de uma lista fechada, datas ISO e valores validados.
        out=io.StringIO()
        writer=csv.writer(out,delimiter=';')
        writer.writerow(['id','sessao','modo','origem','rodada','data_jogo','ator','evento',
                         'segundos_rodada','renome_estimado','condados'])
        sessions={}
        for idx,session,utc,source,num,date,who,kind,encoded in rows:
            payload=json.loads(encoded)
            label=sessions.setdefault(session,len(sessions)+1)
            if kind=='telemetria':
                hidden=payload['private']
                if 'game_date' in hidden:
                    date=None
                stats=[payload[key] if key not in hidden else None
                       for key in ('renown_earned','counties')]
            else:
                stats=[None,None]
            writer.writerow([idx,label,self.mode,source,num,date,who,kind,
                             payload.get('elapsed') if kind!='telemetria' else None,*stats])
        return out.getvalue().encode('utf-8-sig')
