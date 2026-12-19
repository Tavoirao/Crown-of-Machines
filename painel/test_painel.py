import json
import tempfile
import threading
import unittest
import urllib.request
from pathlib import Path

import painel as p


class PanelTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.board = p.Scoreboard(self.root, True)
        for name in p.PLAYERS:
            self.write(name)

    def write(self, name='ronan', tick=1, **changes):
        raw = p.sample(name, tick)
        raw.update(changes)
        (self.root / (name+'.json')).write_text(json.dumps(raw),encoding='utf-8')

    def test_privacy(self):
        self.write(private=['primary_title'], unknown_secret=123)
        public=self.board.snapshot('publico')
        self.assertNotIn('history',public)
        self.assertEqual(set(public['rows'][1]),p.PUBLIC-{'primary_title'})
        self.assertNotIn('active_schemes',public['rows'][0])
        self.assertEqual(self.board.snapshot('juiz')['rows'][1]['active_schemes'],2)

    def test_nulls_and_succession(self):
        self.write(renown_earned=None, alive=False, has_heir=True)
        row=self.board.snapshot('juiz')['rows'][1]
        self.assertIsNone(row['renown_earned'])
        self.assertFalse(row['game_over'])
        self.write(tick=2,ruler_name='Novo')
        self.assertEqual(self.board.snapshot('juiz')['rows'][1]['ruler_name'],'Novo')

    def test_sequence(self):
        self.board.snapshot('juiz')
        self.write(tick=0)
        self.assertIsNone(self.board.snapshot('juiz')['rows'][1])
        self.write(tick=2,player='guilherme')
        self.assertIsNone(self.board.snapshot('juiz')['rows'][1])
        self.write(tick=2,match_id='outra')
        self.assertIsNone(self.board.snapshot('juiz')['rows'][1])

    def test_history(self):
        self.board.snapshot('juiz')
        self.write(tick=3)
        self.assertEqual(len(self.board.snapshot('juiz')['history']),1)
        self.write('guilherme',tick=3)
        self.assertEqual(len(self.board.snapshot('juiz')['history']),2)

    def test_http(self):
        server=p.ThreadingHTTPServer(('127.0.0.1',0),p.View)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        url='http://127.0.0.1:%d/placar'%server.server_port
        with self.assertRaises(urllib.error.HTTPError) as exc:
            urllib.request.urlopen(url)
        self.assertEqual(exc.exception.code,403)
        for role,key in p.KEYS.items():
            req=urllib.request.Request(url,headers={'X-Viewer':key})
            with urllib.request.urlopen(req) as res:
                payload=json.load(res)
                self.assertEqual(payload['role'],role)
                self.assertEqual('history' in payload,role=='juiz')
