"""Coordenação de dois participantes. Nenhuma entrada é enviada ao CK3."""
from collections import deque
import time

PLAYERS = ('guilherme','ronan')
ACTIVE = ('Análise','Prontos','Execução')
IDLE = ('Aguardando','Finalizada','Interrompida')


class Round:
    # O servidor serializa estas operações com o lock do placar.
    def __init__(self, demo=False, clock=time.monotonic):
        self.demo, self.clock = demo, clock
        self.number = 0
        self.phase = 'Aguardando'
        self.events = deque(maxlen=40)
        self.seen = {}
        self.status = dict.fromkeys(PLAYERS,'Aguardando')
        self.started = self.elapsed = 0

    def online(self, player):
        return self.demo or self.clock()-self.seen.get(player,float('-inf')) < 9

    def record(self, who, note):
        self.events.appendleft([self.number,who,note])

    def end(self, phase, reason):
        self.elapsed = int(self.clock()-self.started)
        self.phase = phase
        self.record('Mesa',reason)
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
                        plan=['Revisar a sucessão','Avaliar aliança em Leinster'][i]
                        self.report(name,'pronto',plan)
                    elif self.status[name]=='Executando':
                        self.report(name,'feito','Simulação concluída')

    def command(self, action, number, synced):
        self.update()
        if action=='parar' and self.phase in ACTIVE:
            self.end('Interrompida','Rodada cancelada pelo juiz')
            return
        if number != self.number or not synced or not all(map(self.online, PLAYERS)):
            raise ValueError
        if action=='iniciar' and self.phase in IDLE:
            self.number+=1
            self.started=self.since=self.clock()
            self.phase='Análise'
            self.status=dict.fromkeys(PLAYERS,'Analisando')
            self.record('Mesa','Análise solicitada')
        elif action=='liberar' and self.phase=='Prontos':
            self.since=self.clock()
            self.phase='Execução'
            self.status=dict.fromkeys(PLAYERS,'Executando')
            self.record('Mesa','Execução autorizada pelo juiz')
        else:
            raise ValueError

    def report(self, name, action, text):
        if not isinstance(text,str) or not 1<=len(text.strip())<=300:
            raise ValueError
        if action=='pronto' and self.status[name]=='Analisando':
            self.status[name]='Pronto'
            self.record(name,'Plano · '+text.strip())
            if all(v=='Pronto' for v in self.status.values()):
                self.phase='Prontos'
        elif action=='feito' and self.status[name]=='Executando':
            self.status[name]='Concluído'
            self.record(name,'Resultado · '+text.strip())
            if all(v=='Concluído' for v in self.status.values()):
                self.end('Finalizada','Ambos concluíram')
        else:
            raise ValueError

    def view(self):
        self.update()
        active=self.phase in ACTIVE
        return dict(number=self.number,phase=self.phase,active=active,
                    elapsed=int(self.clock()-self.started) if active else self.elapsed,
                    online=[self.online(n) for n in PLAYERS],
                    states=[self.status[n] for n in PLAYERS], events=list(self.events))
