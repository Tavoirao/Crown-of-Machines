"""Teste local sem navegador, chaves reais, modelos ou acesso externo."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import threading

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent / 'painel'))
import painel as p

with tempfile.TemporaryDirectory() as tmp:
    p.board = p.Scoreboard(Path(tmp), False)
    p.board.track(Path(tmp))
    with p.ThreadingHTTPServer(('127.0.0.1', 0), p.View) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            subprocess.run(['node', 'teste.cjs'], cwd=ROOT, check=True, text=True,
                           input=json.dumps([server.server_port, p.CHAT, p.KEYS['juiz']]))
            assert [m['actor'] for m in p.board.log.chat(0)] == ['guilherme','ronan']
        finally:
            server.shutdown()
            p.board.log.db.close()
print('OK: duas mensagens no diário e verificações de acesso.')
