import datetime
import unittest

import painel as p


class FreshnessTest(unittest.TestCase):
    def test_reader(self):
        b=p.Scoreboard(None,True,True)
        b.timeout=90
        now=datetime.datetime.now(datetime.timezone.utc)
        def send(player,seq,age):
            stamp=(now-datetime.timedelta(seconds=age)).isoformat().replace('+00:00','Z')
            row=dict(p.sample(player,1),sequence=seq,generated_at=stamp)
            b.post(player,dict(telemetry=row))
        a,c=p.PLAYERS
        send(a,1,100)
        send(c,1,0)
        state=b.snapshot('juiz')
        self.assertEqual(state['freshness'],['Desatualizado','Atualizado'])
        self.assertFalse(state['history'])
        with self.assertRaises(ValueError):
            b.post('juiz',dict(action='iniciar',number=0))
        send(a,2,0)
        self.assertEqual(b.snapshot('juiz')['freshness'],['Atualizado']*2)
        b.post('juiz',dict(action='iniciar',number=0))
        send(a,3,-3600)
        self.assertEqual(b.snapshot('juiz')['freshness'][0],'Sem confirmação')
        self.assertEqual(p.freshness({},90),'Sem confirmação')
        with self.assertRaises(ValueError):
            p.validate(dict(p.sample(a,1),generated_at='inválido'),a)
