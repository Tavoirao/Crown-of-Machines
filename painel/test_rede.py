import json
import threading
import unittest
import urllib.error
import urllib.request
from unittest.mock import patch

import painel as p
from rodadas import Round


class TestMesa(unittest.TestCase):
    def setUp(self):
        self.t=0
        self.board=p.Scoreboard(p.ROOT,True,True)
        self.board.round=Round(clock=lambda:self.t)
        replace=patch.object(p,'board',self.board)
        replace.start()
        self.addCleanup(replace.stop)
        server=p.ThreadingHTTPServer(('127.0.0.1',0),p.View)
        self.url='http://127.0.0.1:%d'%server.server_port
        threading.Thread(target=server.serve_forever,daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)

    def api(self,role='juiz',path='/placar',data=None):
        token={**p.KEYS,**p.AGENTS}[role]
        body=json.dumps(data).encode() if data else None
        req=urllib.request.Request(self.url+path,body,{'X-Viewer':token})
        with urllib.request.urlopen(req,timeout=3) as response:
            return json.load(response)

    def agent(self,name,step=1,**kwargs):
        return self.api(name,'/agente',dict(telemetry=p.sample(name,step),**kwargs))

    def judge(self,action,n=1):
        return self.api('juiz','/comando',dict(action=action,number=n))

    def reject(self,code,fn,*args):
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            fn(*args)
        self.assertEqual(ctx.exception.code,code)

    def start(self):
        for name in p.PLAYERS:
            self.agent(name)
        self.judge('iniciar',0)

    def test_round(self):
        self.start()
        self.agent('ronan',action='pronto',text='Plano secreto',number=1)
        self.reject(409,self.judge,'liberar')
        result=self.agent('guilherme',action='pronto',text='Defender',number=1)
        self.assertEqual(set(result),{'number','status'})
        self.assertIn('Plano secreto',str(self.api()))
        self.assertNotIn('round',self.api('publico'))
        self.judge('liberar')
        for name in p.PLAYERS:
            self.agent(name,action='feito',text='OK',number=1)
        self.assertEqual(self.api()['round']['phase'],'Finalizada')

    def test_permissions(self):
        for who in (*p.PLAYERS,'publico'):
            self.reject(403,self.api,who,'/comando',{'action':'iniciar','number':0})
        self.reject(403,self.api,'ronan')
        self.reject(409,self.api,'ronan','/agente',{'telemetry':p.sample('guilherme',1)})
        self.agent('ronan',2)
        self.agent('guilherme')
        self.reject(409,self.judge,'iniciar',0)

    def test_stop(self):
        self.start()
        self.t=3
        self.judge('parar')
        self.assertEqual(self.api()['round']['elapsed'],3)
        self.judge('iniciar')
        self.reject(409,self.api,'ronan','/agente',
                    dict(telemetry=p.sample('ronan',1),number=1,action='pronto',text='Antigo'))
        self.t=14
        self.assertEqual(self.api()['round']['phase'],'Interrompida')

    def test_demo(self):
        self.board.network=self.board.live=False
        self.board.round=Round(True,lambda:self.t)
        self.judge('iniciar',0)
        self.t=6
        self.assertEqual(self.api()['round']['phase'],'Prontos')
        self.judge('liberar')
        self.t=13
        self.assertEqual(self.api()['round']['phase'],'Finalizada')

    def test_conselho(self):
        from participante import parse_plan
        self.start()
        text, plan = parse_plan('Fortalecer Munster | Diplomática | Casar | Segredo')
        response = self.agent('ronan', action='pronto', text=text, plan=plan, number=1)
        self.assertNotIn('Segredo',str(response))
        self.assertNotIn('Segredo',str(self.agent('guilherme')))
        self.assertNotIn('Segredo',str(self.api('publico')))
        self.assertEqual(self.api()['round']['council']['ronan']['scheme'],'Segredo')
        self.agent('guilherme',action='pronto',text='Defender',number=1)
        self.assertEqual(self.judge('liberar')['council']['ronan']['status'],'authorized')
        self.agent('ronan',action='feito',text='Recusado',number=1)
        final=self.judge('parar')['council']
        self.assertEqual(final['ronan']['result'],'Recusado')
        self.assertEqual(final['guilherme']['status'],'cancelled')
        self.assertFalse(self.judge('iniciar')['council'])

    def test_plano_nao_pode_autorizar(self):
        self.start()
        self.reject(409,self.api,'ronan','/agente',dict(telemetry=p.sample('ronan',1),
                    action='pronto',number=1,text='Plano',plan={'status':'authorized'}))
        self.assertFalse(self.api()['round']['council'])

    def test_data_alterada(self):
        self.start()
        self.agent('ronan',action='pronto',text='Defender',number=1)
        self.agent('guilherme',step=2)
        self.assertEqual(self.api()['round']['phase'],'Interrompida')
        self.reject(409,self.judge,'liberar')
