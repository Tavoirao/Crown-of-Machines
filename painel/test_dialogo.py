import json
import sys
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path
from unittest.mock import patch

import dialogo as d
import painel as p


class DialogTest(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder=Path(tmp.name)
        self.board=p.Scoreboard(self.folder,False)
        self.calls=[]
        def respond(paths,name,prompt,cancel):
            self.calls.append((name,prompt))
            return name+' resposta'
        self.talk=self.board.dialogue=d.Dialogue(self.board,[],respond)
        self.talk.timeout=10
        self.board.track(self.folder)
        self.addCleanup(self.board.log.db.close)
        self.start=dict(action='iniciar',owner='0123456789abcdef',topic='Uma aliança?',limit=2,delay=5)

    def test_alternate(self):
        self.board.log.add(0,None,'juiz','observacao',{'text':'NAO ENVIAR'})
        self.talk.command(self.start)
        self.talk.thread.join(8)
        self.assertFalse(self.talk.view()['active'])
        self.assertEqual([x[0] for x in self.calls],['guilherme','ronan'])
        self.assertIn('guilherme resposta',self.calls[1][1])
        self.assertNotIn('NAO ENVIAR',str(self.calls))
        self.assertEqual(len(self.board.log.chat(0)),2)
        self.assertNotIn('resposta',self.board.log.export(False).decode())
        self.assertIn('resposta',self.board.log.export(True).decode())

    def test_presence(self):
        self.talk.respond=lambda a,b,c,event: event.wait(3) and 'atrasada'
        self.talk.command(self.start)
        with self.assertRaises(ValueError):
            self.talk.command(dict(action='presenca',owner='outra'))
        self.talk.command(dict(action='presenca',owner=self.start['owner']))
        self.talk.deadline=0
        self.talk.thread.join(2)
        self.assertFalse(self.talk.view()['active'])
        self.assertFalse(self.board.log.chat(0))
        self.talk.command(self.start)
        self.talk.command(dict(action='ocultar',owner=self.start['owner']))
        self.talk.thread.join(1)
        self.assertFalse(self.talk.view()['active'])

    def test_abort(self):
        self.talk.respond=lambda a,b,c,event: event.wait(3) and 'atrasada'
        self.talk.command(self.start)
        with self.assertRaises(ValueError):
            self.talk.command(self.start)
        self.talk.command({'action':'parar'})
        self.talk.thread.join(1)
        self.assertFalse(self.board.log.chat(0))
        self.assertFalse(self.talk.view()['active'])

    def test_limits(self):
        for bad in [dict(limit=13),dict(delay=0),dict(topic=' '),dict(limit=2.1)]:
            with self.assertRaises(ValueError):
                self.talk.command({**self.start,**bad})
        def fail(*args):
            raise d.Failure('Limite')
        self.talk.respond=fail
        self.talk.command(self.start)
        self.talk.thread.join(1)
        self.assertEqual(self.talk.status,'Limite')
        self.assertEqual(self.talk.count,0)

    def test_access(self):
        swap=patch.object(p,'board',self.board)
        swap.start()
        self.addCleanup(swap.stop)
        server=p.ThreadingHTTPServer(('127.0.0.1',0),p.View)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        url='http://127.0.0.1:%d/'%server.server_port
        def api(key,path,data=None):
            req=urllib.request.Request(url+path,json.dumps(data).encode() if data else None,{'X-Viewer':key})
            with urllib.request.urlopen(req,timeout=3) as r:
                return json.load(r)
        for key in [p.KEYS['publico'],*p.AGENTS.values(),*p.CHAT.values()]:
            with self.assertRaises(urllib.error.HTTPError):
                api(key,'dialogo',self.start)
        self.talk.respond=lambda *args:'[FIM]'
        api(p.KEYS['juiz'],'dialogo',self.start)
        self.talk.thread.join(1)
        self.assertIn('encerrou',api(p.KEYS['juiz'],'placar')['dialogue']['status'])
        self.assertEqual(self.talk.count,0)

    def test_fail_closed(self):
        for status in ['api_key','third_party','oauth_token']:
            with patch.object(d,'run',side_effect=[('','Logged in using ChatGPT'),(json.dumps({'authMethod':status}),'')]):
                with self.assertRaises(d.Failure):
                    d.verify(['a','b'],self.folder,threading.Event())
        with patch.object(d,'run',return_value=('','Logged in using an API key')):
            with self.assertRaises(d.Failure):
                d.verify(['a','b'],self.folder,threading.Event())

    def test_stdin(self):
        with patch.dict('os.environ',{'ANTHROPIC_API_KEY':'fake','OPENAI_API_KEY':'fake'}):
            code="import sys,os,time;time.sleep(.5);assert not os.getenv('ANTHROPIC_API_KEY') and not os.getenv('OPENAI_API_KEY');sys.stdout.buffer.write(sys.stdin.buffer.read())"
            text='Olá | " $(inofensivo)'
            out,_=d.run([sys.executable,'-c',code],self.folder,threading.Event(),text)
            self.assertEqual(out,text)

    def test_resume_after_restart(self):
        self.talk.command(self.start)
        for _ in range(100):
            if self.talk.count==1:
                break
            threading.Event().wait(.01)
        self.assertEqual(self.talk.count,1)
        self.talk.command({'action':'parar'})
        self.talk.thread.join(1)
        b=p.Scoreboard(self.folder,False)
        b.dialogue=d.Dialogue(b,[],self.talk.respond)
        b.track(self.folder)
        self.addCleanup(b.log.db.close)
        saved=b.snapshot('juiz')['dialogue']['saved']
        self.assertEqual(saved['limit'],2)
        self.assertEqual(saved['history'][0]['autor'],'guilherme')
        with self.assertRaises(ValueError):
            b.dialogue.command(dict(action='retomar',owner='0123456789abcdef',id=saved['id'],count=0))
        b.dialogue.command(dict(action='retomar',owner='0123456789abcdef',id=saved['id'],count=1))
        b.dialogue.thread.join(1)
        self.assertEqual([x[0] for x in self.calls],['guilherme','ronan'])
        self.assertIn('guilherme resposta',self.calls[1][1])
        self.assertIsNone(b.log.checkpoint())
        self.assertEqual(len(b.log.chat(0)),1)
        self.assertEqual(b.log.chat(0)[0]['actor'],'ronan')
