import json
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path
from unittest.mock import patch

import painel as p


class Sala(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root=Path(tmp.name)
        self.board=p.Scoreboard(self.root,False)
        self.board.track(self.root)
        self.addCleanup(self.board.log.db.close)
        swap=patch.object(p,'board',self.board)
        swap.start()
        self.addCleanup(swap.stop)
        server=p.ThreadingHTTPServer(('127.0.0.1',0),p.View)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        self.url='http://127.0.0.1:%d/' % server.server_port

    def api(self,key,path='conversa?apos=0',data=None):
        req=urllib.request.Request(self.url+path,
            json.dumps(data).encode() if data is not None else None,{'X-Viewer':key})
        with urllib.request.urlopen(req,timeout=3) as r:
            return json.load(r)

    def test_conversation(self):
        self.board.snapshot('juiz')
        self.board.log.note(dict(number=0,actor='juiz',kind='mensagem',text='segredo'),0,None)
        self.api(p.CHAT['ronan'],'conversa',dict(text='Paz?'))
        self.board.post('juiz',dict(action='iniciar',number=0))
        self.api(p.CHAT['guilherme'],'conversa',dict(text='Vamos negociar.'))
        for key in [*p.CHAT.values(),p.KEYS['juiz']]:
            msgs=self.api(key)['messages']
            self.assertEqual([(m['actor'],m['number']) for m in msgs],[('ronan',0),('guilherme',1)])
            self.assertNotIn('segredo',str(msgs))
            self.assertEqual(self.api(key,'conversa?apos=1')['messages'],msgs[1:])
        self.assertNotIn('Vamos negociar.',self.board.log.export(False).decode())
        self.assertIn('Vamos negociar.',self.board.log.export(True).decode())
        new=p.Scoreboard(self.root,False)
        new.track(self.root)
        self.addCleanup(new.log.db.close)
        self.assertFalse(new.log.chat(0))
        self.assertIn('Vamos negociar.',new.log.export(True).decode())

    def test_limits(self):
        for key in [p.KEYS['publico'],*p.AGENTS.values(),'']:
            with self.assertRaises(urllib.error.HTTPError):
                self.api(key)
        for key in [*p.KEYS.values(),*p.AGENTS.values()]:
            with self.assertRaises(urllib.error.HTTPError):
                self.api(key,'conversa',dict(text='oi'))
        for path in ('privado.json','placar','pesquisa.csv'):
            with self.assertRaises(urllib.error.HTTPError):
                self.api(p.CHAT['ronan'],path)
        for body in [dict(text='oi',actor='ronan'),dict(text=' '),dict(text='a'*4001),
                     dict(text=p.KEYS['juiz'])]:
            with self.assertRaises(urllib.error.HTTPError):
                self.api(p.CHAT['guilherme'],'conversa',body)
        self.assertFalse(self.board.log.chat(0))
