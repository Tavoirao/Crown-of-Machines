# Contrato de Telemetria (Arbitragem) — v0.2

O PLACAR da partida, pro painel do juiz. Separado do estado de decisão
(`decisao_v0.1.md`). Um arquivo por jogador, atualizado continuamente pelo leitor.

## Campos

```json
{
  "schema_version": "0.2",
  "match_id": "irlanda_001",
  "player": "ronan",
  "sequence": 1,
  "game_date": "1066-09-15",
  "ruler_id": null,
  "ruler_name": null,
  "dynasty_id": null,
  "primary_title": null,
  "counties": 4,
  "gold": 0,
  "prestige": 0,
  "piety": 0,
  "renown_total": 0,
  "renown_earned": 0,
  "renown_spent": null,
  "alive": true,
  "has_heir": true,
  "at_war": false,
  "active_schemes": 0,
  "game_over": false,
  "private": ["active_schemes"],
  "generated_at": "2026-12-19T11:07:00Z"
}
```

## Regras

- Campo ilegível → `null` (nunca `0` pra "não sei").
- `sequence` incrementa a cada atualização. Codificação UTF-8.
- `renown_earned` = renome ADQUIRIDO na competição (inclui o gasto). No modo
  save é EXATO: `accumulated` atual da dinastia menos o acumulado inicial
  (fixado na 1ª leitura da partida); `renown_spent` idem. No modo simulado, sem
  `accumulated`, vira estimativa por soma dos deltas de `renown_total`.
- `generated_at` (OPCIONAL): hora UTC (ISO 8601) de cada emissão do leitor.
  Serve pro painel classificar o arquivo em atualizado / desatualizado / sem
  confirmação, com timeout configurável. É wall-clock do leitor, não tempo de
  jogo: campanha pausada (leitor rodando, `game_date` parado) não é falha de
  comunicação. Se o leitor PARA (identificação falha), o arquivo mantém o
  `generated_at` antigo e o painel o trata como velho.
- `game_over` NUNCA é decidido pelo leitor — só o juiz (Gustavo) confirma. Morte
  é apenas candidato a game over; o leitor avisa o juiz, e sucessão não decide
  sozinha.
- `private`: campos que não vão pro adversário. O leitor gera também
  `<player>.public.json` sem eles; o servidor do painel corta antes de transmitir
  aos espectadores.

## Arquivos

- `<player>.json` — completo, com os campos privados.
- `<player>.public.json` — sem os campos de `private`.

## Condição de vitória

Renome dinástico ADQUIRIDO (incluindo o gasto) ao longo da partida. Desempate:
número de condados.
