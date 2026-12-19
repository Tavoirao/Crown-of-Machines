"""Coordenação de dois participantes. Nenhuma entrada é enviada ao CK3."""
from collections import deque
import time

PLAYERS = ('guilherme','ronan')
ACTIVE = ('Análise','Prontos','Execução')
IDLE = ('Aguardando','Finalizada','Interrompida')


def proposal(name, number, date, text, fields):
    """Só aceita conteúdo declarado. Identidade e autorização vêm da mesa."""
    if not isinstance(fields, dict) or set(fields)-{'objective','stance','scheme','category','target_id'}:
        raise ValueError
    clean = {}
    for key in ('objective','stance','scheme','category','target_id'):
        value = fields.get(key)
        if value is not None and (not isinstance(value,str) or len(value)>300):
            raise ValueError
        clean[key] = (value or '').strip() or None
    return dict(schema_version='0.1', round_id=number, game_date=date,
                player=name, priority=1, action=text.strip(), **clean,
                requires_confirmation=True, status='proposed', result=None)


class Round:
    # O servidor serializa estas operações com o lock do placar.
    def __init__(self, demo=False, clock=time.monotonic):
        self.demo, self.clock = demo, clock
        self.log = None
        self.plans = {}
        self.date = None
        self.number = 0
        self.phase = 'Aguardando'
        self.events = deque(maxlen=40)
        self.seen = {}
        self.status = dict.fromkeys(PLAYERS,'Aguardando')
        self.started = self.elapsed = 0

    def online(self, player):
        return self.demo or self.clock()-self.seen.get(player,float('-inf')) < 9

    def record(self, who, note, kind):
        if self.log:
            self.log.add(self.number,self.date,who.lower(),kind,
                         dict(note=note,phase=self.phase,plans=self.plans,
                              elapsed=int(self.clock()-self.started)))
        self.events.appendleft([self.number,who,note])

    def end(self, phase, reason):
        self.elapsed = int(self.clock()-self.started)
        if phase=='Interrompida':
            for plan in self.plans.values():
                if plan['status']!='reported':
                    plan['status']='cancelled'
        self.phase = phase
        self.record('Mesa',reason,'interrupcao' if phase=='Interrompida' else 'conclusao')
        self.status = dict.fromkeys(PLAYERS,phase)

    def update(self):
        if self.phase not in ACTIVE:
            return
        if not all(map(self.online,PLAYERS)):
            self.end('Interrompida','Perda de conexão com um participante')
            return
        if self.demo:
            for i,name in enumerate(PLAYERS):
                if self.clock()-self.since >= 3+2*i:
                    if self.status[name]=='Analisando':
                        scenarios = [
                            ('Pedir uma reivindicação sobre um condado vizinho',
                             dict(objective='Expandir Connacht',stance='Expansionista',
                                  category='Conselho',scheme='Buscar apoio na corte rival')),
                            ('Propor um casamento à casa de Leinster',
                             dict(objective='Proteger Munster',stance='Diplomática',
                                  category='Diplomacia',scheme='Nenhuma planejada'))]
                        action, fields = scenarios[(i+self.number-1)%2]
                        fields = dict(fields,objective=fields['objective'].split()[0]+' '+['Connacht','Munster'][i])
                        self.report(name,'pronto',action,fields)
                    elif self.status[name]=='Executando':
                        self.report(name,'feito','Tentativa simulada. Desfecho no jogo desconhecido.')

    def command(self, action, number, synced, date=None):
        self.update()
        if action=='parar' and self.phase in ACTIVE:
            self.end('Interrompida','Rodada cancelada pelo juiz')
            return
        if number != self.number or not synced or not all(map(self.online, PLAYERS)):
            raise ValueError
        if action=='iniciar' and self.phase in IDLE:
            self.plans = {}
            self.date = date
            self.number+=1
            self.started=self.since=self.clock()
            self.phase='Análise'
            self.status=dict.fromkeys(PLAYERS,'Analisando')
            self.record('Mesa','Análise solicitada','inicio')
        elif action=='liberar' and self.phase=='Prontos':
            self.since=self.clock()
            for plan in self.plans.values():
                plan['status']='authorized'
            self.phase='Execução'
            self.status=dict.fromkeys(PLAYERS,'Executando')
            self.record('Mesa','Execução autorizada pelo juiz','autorizacao')
        else:
            raise ValueError

    def report(self, name, action, text, fields=None):
        if not isinstance(text,str) or not 1<=len(text.strip())<=300:
            raise ValueError
        if action=='pronto' and self.status[name]=='Analisando':
            self.plans[name]=proposal(name,self.number,self.date,text,{} if fields is None else fields)
            self.status[name]='Pronto'
            self.record(name,'Plano · '+text.strip(),'plano')
            if all(v=='Pronto' for v in self.status.values()):
                self.phase='Prontos'
        elif action=='feito' and self.status[name]=='Executando':
            self.plans[name].update(status='reported',result=text.strip())
            self.status[name]='Concluído'
            self.record(name,'Resultado · '+text.strip(),'resultado_declarado')
            if all(v=='Concluído' for v in self.status.values()):
                self.end('Finalizada','Ambos concluíram')
        else:
            raise ValueError

    def view(self):
        self.update()
        active=self.phase in ACTIVE
        return dict(council=self.plans.copy(),date=self.date,number=self.number,phase=self.phase,active=active,
                    elapsed=int(self.clock()-self.started) if active else self.elapsed,
                    online=[self.online(n) for n in PLAYERS],
                    states=[self.status[n] for n in PLAYERS], events=list(self.events))
