import csv
import json
import tempfile
import unittest
import urllib.request
import threading
from pathlib import Path
from unittest.mock import patch

import painel as p
from rodadas import Round


class Pesquisa(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder=Path(tmp.name)
        self.board=p.Scoreboard(self.folder,True,True)
        self.board.track(self.folder)
        self.addCleanup(self.board.log.db.close)
        for name in p.PLAYERS:
            self.board.post(name,dict(telemetry=p.sample(name,1)))

    def entries(self):
        return json.loads(self.board.log.export(True))['events']

    def test_complete(self):
        b=self.board
        b.post('juiz',dict(action='iniciar',number=0))
        for name in p.PLAYERS:
            b.post(name,dict(telemetry=p.sample(name,1),number=1,action='pronto',
                             text='Ataque',plan={'scheme':'ALVO OCULTO'}))
        b.post('juiz',dict(action='liberar',number=1))
        for name in p.PLAYERS:
            b.post(name,dict(telemetry=p.sample(name,1),number=1,action='feito',text='Falhou'))
        data=self.entries()
        self.assertEqual([x['event'] for x in data],
                         ['sessao_aberta','telemetria','telemetria','inicio','estado_inicial',
                          'plano','plano','autorizacao','resultado_declarado',
                          'resultado_declarado','conclusao'])
        self.assertIn('ALVO OCULTO',str(data))
        self.assertNotIn('ALVO OCULTO',b.log.export(False).decode())
        restarted=p.Scoreboard(self.folder,True,True)
        restarted.track(self.folder)
        self.addCleanup(restarted.log.db.close)
        self.assertEqual(restarted.round.number,1)
        self.assertEqual(restarted.log.status()['count'],len(data)+1)
        self.assertEqual(restarted.round.phase,'Aguardando')

    def test_modes(self):
        demo=p.Scoreboard(self.folder,False)
        demo.track(self.folder)
        self.addCleanup(demo.log.db.close)
        self.assertEqual(demo.log.status()['count'],1)
        self.assertEqual(demo.log.source,'simulacao')
        with self.assertRaises(ValueError):
            demo.log.note(dict(kind='configuracao',actor='juiz',text='x',number=0,source='partida'),0,None)

    def test_http(self):
        patcher=patch.object(p,'board',self.board)
        patcher.start()
        self.addCleanup(patcher.stop)
        srv=p.ThreadingHTTPServer(('127.0.0.1',0),p.View)
        threading.Thread(target=srv.serve_forever,daemon=True).start()
        self.addCleanup(srv.server_close)
        self.addCleanup(srv.shutdown)

        def call(path,key,data=None):
            req=urllib.request.Request('http://127.0.0.1:%s/'%srv.server_port+path,
                json.dumps(data).encode() if data else None,{'X-Viewer':key})
            with urllib.request.urlopen(req,timeout=3) as response:
                return response.read().decode('utf-8-sig')

        note=dict(actor='ronan',kind='acordo',number=0,text='=CONFIDENCIAL()')
        for key in [p.KEYS['publico'],*p.AGENTS.values(),'']:
            for path in ['pesquisa.csv','privado.json','nota']:
                with self.assertRaises(urllib.error.HTTPError) as ctx:
                    call(path,key,note if path=='nota' else None)
                self.assertEqual(ctx.exception.code,403)
        call('nota',p.KEYS['juiz'],note)
        private=call('privado.json',p.KEYS['juiz'])
        public=call('pesquisa.csv',p.KEYS['juiz'])
        self.assertIn('CONFIDENCIAL',private)
        self.assertNotIn('CONFIDENCIAL',public)
        self.assertNotIn('active_schemes',public)
        self.assertNotIn('journal',call('placar',p.KEYS['publico']))
        self.assertNotIn(p.KEYS['juiz'],private)
        self.assertEqual(list(csv.DictReader(public.splitlines(),delimiter=';'))[-1]['evento'],'acordo')
