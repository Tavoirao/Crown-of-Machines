"""Ponte local para o leitor v0.2 e confirmações manuais. Sem automação do jogo."""
import json
import ipaddress
import time
import threading
import queue
import urllib.request
from pathlib import Path


def exchange(ip,key,body):
    req=urllib.request.Request('http://'+ip+':8765/agente',json.dumps(body).encode(),
                               {'X-Viewer':key,'Content-Type':'application/json'})
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
    with opener.open(req,timeout=4) as res:
        return json.load(res)


def parse_plan(line):
    if '|' not in line:
        return line, {}
    parts=[s.strip() for s in line.split('|')]
    if len(parts)!=4 or not parts[2] or any(len(s)>300 for s in parts):
        raise ValueError('Use objetivo | postura | acao | intriga')
    return parts[2], dict(objective=parts[0],stance=parts[1],scheme=parts[3])


def run():
    ip,name,key=input('Cole apenas o codigo do seu jogador (IP|nome|chave): ').strip().split('|')
    addr=ipaddress.IPv4Address(ip)
    if not addr.is_private or name not in ('ronan','guilherme'):
        raise SystemExit('Codigo invalido')
    source=Path(input('Caminho do JSON completo do leitor (Enter para esta pasta): ').strip().strip('"')
                or Path(__file__).with_name(name+'.json'))
    print('Coordenacao manual. Nao controla o CK3. Ctrl+C para sair.')
    pending=queue.Queue()
    current=None

    def console():
        while True:
            try:
                line=input().strip()
            except EOFError:
                return
            if line and current and current[1] in ('Analisando','Executando'):
                pending.put((current,line))

    threading.Thread(target=console,daemon=True).start()
    while True:
        try:
            body={'telemetry':json.loads(source.read_text(encoding='utf-8-sig'))}
            if not pending.empty():
                stamp,line=pending.get_nowait()
                if current==stamp:
                    if stamp[1]=='Analisando':
                        line,body['plan']=parse_plan(line)
                    body.update(number=stamp[0],text=line,
                                action='pronto' if stamp[1]=='Analisando' else 'feito')
            result=exchange(ip,key,body)
            stamp=result['number'],result['status']
            if stamp!=current:
                current=stamp
                print('Rodada',*stamp)
                if stamp[1]=='Analisando':
                    print('Digite acao ou objetivo | postura | acao | intriga. Aguarde a liberacao.')
                elif stamp[1]=='Executando':
                    print('Liberado. Digite o resultado e pressione Enter.')
        except (OSError,ValueError,KeyError) as error:
            print('Sem confirmacao. Pare e confira o arquivo e a conexao.',error)
            current=None
        time.sleep(2)


if __name__=='__main__':
    run()
