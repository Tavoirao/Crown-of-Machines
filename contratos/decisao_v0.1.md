# Contrato de Estado de Decisão — v0.1

Feed SEPARADO da telemetria de arbitragem (`telemetria_v0.2.md`). A telemetria é
o PLACAR (pro juiz); este é o que um agente precisa pra DECIDIR a jogada.

**Divisão de responsabilidades (acordada):** Ronan define os dados extraídos do
jogo e o filtro de informações visíveis ao jogador (fog-of-war). Guilherme
prepara o painel pra receber esses dados e organizar a tomada de decisão. O
contrato de AÇÕES (a resposta do agente) é separado e fica com o Guilherme
(`acoes_v0.1.md` + Conselho de Guerra no painel).

## Identificação da rodada (obrigatório em todo estado)

- `schema_version`: `"decisao-0.1"`
- `match_id`: ex. `"irlanda_001"`
- `round_id`: inteiro sequencial a partir de 1, GERADO pelo servidor do juiz; o
  participante usa o número recebido. Rodadas extraordinárias (guerra, sucessão,
  evento) recebem `round_id` próprio, mesmo caindo na mesma `game_date`.
- `player`: `"ronan"` | `"guilherme"`
- `game_date`: data-alvo CONGELADA da rodada (`YYYY-MM-DD`)

Isso impede usar informação de uma rodada anterior ou de outra campanha.

## Regras

1. **Desconhecido × secreto.**
   - Campo indisponível na leitura → `null`.
   - Informação que o personagem NÃO poderia ver no jogo (fog-of-war) → é
     EXCLUÍDA (removida) antes de chegar ao agente, não vem como `null`.
   - Na dúvida sobre visibilidade → OMITE. Justiça e segurança acima de completude.
2. **Estado congelado.** O estado de uma rodada é capturado uma vez, na data-alvo,
   e é imutável durante aquela rodada. Se um leitor passar da data-alvo sem
   registrar o estado correspondente, NÃO reconstruir com dados futuros: espera
   uma nova data comum ou chama o juiz.
3. **Rodadas.** Mensais, no dia 1 de cada mês (data-alvo); extraordinárias em
   guerra, sucessão ou evento importante. O juiz só libera a rodada N quando os
   DOIS leitores reportarem `game_date >= data-alvo` da rodada N. Ninguém decide
   com informação de um período adiante do adversário.

## Filtro de fog-of-war (requisito central)

O save do CK3 é ONISCIENTE. O construtor do estado tem que cortar tudo que aquele
jogador não veria dentro do jogo: tramas inimigas não detectadas, traços e
bastardos ocultos ainda não descobertos, o interno de outros reinos além do que a
tela de diplomacia mostra. Default = OMITIR quando houver dúvida.

Este filtro é a garantia de justiça do sistema — e a parte tecnicamente mais
difícil. Por isso a v0.1 expõe principalmente o PRÓPRIO reino do jogador (que ele
enxerga por inteiro, baixo risco de vazamento) e adia as categorias de maior risco
(ver Fase 2).

## Dados — Fase 1 (factível do save, v0.1)

Tudo abaixo é sobre o próprio reino/personagem do jogador. Campo não lido = `null`.

- `governante`: `{ id, nome, idade, atributos:{diplomacia,militar,administracao,intriga,aprendizado}, tracos:[], prestigio, piedade }`
- `dinastia`: `{ dynasty_id, renome }`
- `familia_sucessao`: `{ consorte_id, filhos:[ids], herdeiro_id, lei_sucessao }`
- `conselho`: `{ chanceler_id, mordomo_id, espiao_id, marechal_id, capelao_id }`
- `economia`: `{ ouro, renda_mensal, dominios:[{titulo,tipo,nivel}], construcoes }`
- `militar`: `{ levies_disponiveis, men_at_arms:[{tipo,regimentos}], cavaleiros, forcas_levantadas }`
- `diplomacia`: `{ suserano_id, aliancas:[ids], treguas:[{com_id,ate}], vassalos, opinioes_chave:[{id,valor}] }`
- `guerras_reivindicacoes`: `{ guerras:[{id,lado,casus_belli,warscore}], reivindicacoes:[{titulo,tipo}] }`
- `personagens_relevantes`: `[ {id,nome,relacao,opiniao} ]` — SÓ quem o jogador conhece

## Dados — Fase 2 (adiada: difícil ou fora do save)

Entram numa v0.2 quando houver fonte confiável + filtro:

- `decisoes_disponiveis` — CALCULADAS pela lógica do jogo contra o estado atual;
  não ficam listadas no save.
- `eventos_pendentes` — eventos aguardando resposta; transitórios, podem não
  persistir no save.
- `intrigas_conhecidas` — schemes que o personagem DETECTOU; exige filtro de
  fog-of-war rigoroso sobre o save onisciente.

## Arquivos

- `<player>_decisao.json` — estado completo, pro agente do próprio jogador.
- A resposta (ações) segue o `acoes_v0.1.md` (Guilherme).
