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
  "private": ["active_schemes"]
}
```

## Regras

- Campo ilegível → `null` (nunca `0` pra "não sei").
- `sequence` incrementa a cada atualização. Codificação UTF-8.
- `renown_earned` = soma dos deltas POSITIVOS de `renown_total` ao longo da
  partida (conta até o que foi gasto); `renown_spent` = soma dos deltas
  negativos. É estimativa — precisão ligada à frequência de amostragem.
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
