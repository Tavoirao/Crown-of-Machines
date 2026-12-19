# Leitor de telemetria CK3 → JSON (contrato v0.2)

Gera `<player>.json` (completo) e `<player>.public.json` (sem os campos
privados) no contrato v0.2, pro painel consumir. Mesmo programa nos dois PCs —
troca só o `--player`.

## Rodar

Simulado (funciona agora, sem o jogo — pra testar o pipeline e o painel):
```
python3 leitor_ck3.py --player ronan --mode sim --loop 30
```

Save real (jogo rodando com `-debug_mode`, autosave mensal):
```
python3 leitor_ck3.py --player ronan --mode save \
    --save-dir "~/Documents/Paradox Interactive/Crusader Kings III/save games" \
    --log     "~/Documents/Paradox Interactive/Crusader Kings III/logs/game.log" \
    --loop 30
```

`--loop 0` (default) roda uma vez e sai. Só Python 3, sem dependências.

## Opções
- `--player ronan|guilherme` (obrigatório)
- `--match-id` (default `irlanda_001`)
- `--mode sim|save` (default `sim`)
- `--save-dir` pasta de saves (modo save)
- `--log` caminho do `game.log` (eventos de morte/guerra)
- `--out` json de saída (default `<player>.json`)
- `--state` estado persistente (default `state/<match_id>/<mode>/<player>.json`)
- `--loop N` segundos entre leituras

## O que já funciona × o que falta
- **sim**: completo — estado evolutivo **por jogador** (Ronan em Munster,
  Guilherme em Connacht), renome ganho/gasto por deltas, `sequence`, split
  público/privado, UTF-8. O estado é separado por **partida/modo/jogador**
  (`state/<match>/<modo>/<player>.json`), então uma campanha de teste (sim)
  nunca contamina os acumulados da partida oficial (save).
- **save**: plumbing pronto (acha o save mais recente, abre zip/gamestate) e
  extrai a **data** com confiança. O resto (renome da dinastia, ouro/prestígio/
  piedade, condados, herdeiro, guerra, tramas) sai **null** até mapear os campos
  contra um save real. **Me manda um autosave de exemplo (.ck3) que eu fecho o
  parser.** `null` = "não sei", nunca 0.

## Os 3 pontos do Guilherme
1. **Morte sem identificação.** O marcador do mod é anônimo de propósito; o
   leitor trata morte como **candidato a game over** e avisa o juiz no console
   (`[JUIZ] ...`) pra correlacionar com o save. `game_over` fica sempre `false`
   no JSON — **só o Gustavo confirma**.
2. **Guerras comentadas.** O leitor já aceita os eventos de guerra; eles entram
   quando a gente validar os `on_action` no jogo.
3. **Versão 1.12.\***. Precisa conferir a versão do CK3 do Gustavo e ajustar o
   `supported_version` dos descriptors.

## Saída
- `<player>.json` — completo, inclui `active_schemes` (privado).
- `<player>.public.json` — sem os campos de `private`, pra mostrar ao adversário.
