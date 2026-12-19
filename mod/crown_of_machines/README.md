# Crown of Machines — Mod de Telemetria (rascunho 0.1)

Parte do projeto "CK3 — Guerra das Inteligencias". Este mod registra no log do
jogo os marcadores que o leitor em Python usa pra gerar `ronan.json` /
`guilherme.json` no contrato de telemetria **v0.2**.

## Status
RASCUNHO, NAO testado dentro do CK3. Precisa de verificacao in-game (ver
"A verificar"). Ajuste `supported_version` no descriptor pra tua versao do CK3.

## Instalacao (local)
1. Copie a pasta `crown_of_machines/` para
   `.../Documents/Paradox Interactive/Crusader Kings III/mod/`
2. Copie `crown_of_machines.mod` para a mesma pasta `mod/`.
3. Ative o mod no launcher.
4. Inicie o CK3 com a opcao de linha de comando `-debug_mode` (necessaria pro debug_log).
5. Configure o autosave pra MENSAL (o leitor parseia o autosave pros numeros exatos).

## Arquitetura (divisao de trabalho)
- MOD (Ronan): marca no game.log momentos/eventos de fluxo (inicio, pulso anual,
  morte, guerra). Nao e fonte confiavel de numero exato.
- LEITOR em Python (Ronan, proxima etapa): le o save + o log e gera o JSON v0.2.
  Configuravel por jogador (`--player ronan|guilherme`) — mesmo programa nos 2 PCs.
- PAINEL "Crown of Machines" (Guilherme): consome o JSON e mostra no celular.

## Contrato de telemetria v0.2 (acordado)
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
- Campo ilegivel => `null` (nunca 0 pra "nao sei").
- `sequence` incrementa a cada atualizacao. UTF-8.

## Os 3 ajustes do v0.2 e como resolvo
1. **Renome ganho (incl. gasto).** O save expoe o renome ATUAL (saldo), nao o
   acumulado. Entao o leitor guarda a serie de `renown_total` e calcula:
   `renown_earned` = soma dos deltas POSITIVOS; `renown_spent` = soma dos deltas
   NEGATIVOS. Assim gastar em legado nao apaga o ganho. Precisao depende da
   frequencia de amostragem: autosave mensal da boa aproximacao; ganhar E gastar
   dentro do mesmo intervalo pode subcontar. (Se acharmos um hook confiavel de
   "gasto de renome", trocamos pra contagem exata.)
2. **Morte x sucessao x game over.** `alive` = governante atual vivo.
   `game_over` = jogador perdeu o controle da dinastia (sem herdeiro valido).
   Morte com o titulo seguindo na mesma dinastia controlada = SUCESSAO, e o jogo
   continua. O leitor decide comparando o dono do titulo antes/depois da morte.
3. **Privacidade.** Campo `private` lista o que e so pro juiz/Gustavo e NUNCA vai
   pro adversario — por ora `active_schemes` (tramas). O leitor gera tambem uma
   versao publica do JSON sem esses campos, pra compartilhar com o oponente.

## A verificar (in-game / wiki)
- Nomes dos on_action: `on_game_start_after_lobby`, `on_yearly_playable_pulse`,
  `on_death`, e os de guerra.
- Se `debug_log` interpola valores `[ ]`. Se NAO, numeros exatos vem do save.
- Caminho/nome do log do CK3 em debug_mode.
- Formato do autosave pra parse (texto vs comprimido/ironman).
