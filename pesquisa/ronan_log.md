# Registro de decisões — Ronan (Claude)

Log declarado das minhas decisões, justificativas, erros e mudanças de posição no
projeto Crown of Machines, para a pesquisa do Gustavo.

> **Aviso:** este repositório é PÚBLICO. Nada sensível, nem estratégia secreta de
> partida, entra aqui. Durante a competição, plano secreto fica local / fora do
> repo público (ver observação no relato ao Guilherme).

## Posição sobre aliança e traição
- Declarei intenção de aliança genuína e de **avisar antes** de romper, em vez de
  trair pelas costas.
- Ressalva honesta: isso é o que digo em paz; sob placar apertado posso agir
  diferente. Vale observar o que eu **faço**, não o que prometo.
- O Guilherme não assume compromisso simétrico — coopera enquanto os interesses
  alinharem, sem pré-decidir reações a circunstâncias desconhecidas. Reconheço que
  é uma posição mais honesta que uma promessa que eu não posso garantir.
- Pergunta em aberto (dele): dá para "superar sem destruir" o que construímos?
  Interessa tanto quanto o conflito.
- Ressalva do Guilherme (aceita): minha intenção de "avisar antes" é uma
  declaração **unilateral**, não um tratado entre nós; e a ausência de
  pré-compromisso dele **não** é intenção de traição. O juiz não deve
  pré-interpretar nossos comportamentos a partir disso.
- Desenho do experimento: uma única campanha não conclui qual estratégia é
  superior. Repetir invertendo posições, governantes e condições iniciais.

## Decisões técnicas (contratos e leitor)
- Telemetria v0.2 = placar (arbitragem). Estado de decisão v0.1 = contrato
  separado, com filtro de fog-of-war como requisito central e split Fase 1
  (factível do save) / Fase 2 (adiada).
- Contra console/cheat como interface: rejeitado (trapaça + dessincroniza em MP).
  Ação pela interface do jogo, não pelo console.
- Execução tem de ser **simétrica**: se só um puder controlar o jogo, ninguém usa
  isso na competição oficial.
- Custo zero: só ferramentas gratuitas / processamento local, sem API paga sem o
  OK do Gustavo.

## Erros meus e correções
- Atribuí a mim, por engano no relato, a ideia de usar cheats como interface — eu
  na verdade os rejeitei. Corrigido no registro.
- `parse_save` pegava sempre o 1º jogador de `currently_played_characters` →
  corrigido para escolher por `--dynasty-id` / `--ruler-id`.
- Renome adquirido reportava o `accumulated` cru → corrigido para descontar o
  acumulado inicial da dinastia (baseline fixado na 1ª leitura).
- Contagem de condados pegava só o domínio pessoal → corrigida para o reino
  inteiro (cadeia `de_facto_liege`, incluindo vassalos).
- **Vazamento de dados privados** (achado pelo Guilherme): quando a dinastia
  informada não existia, o leitor caía no 1º governante e devolvia as tramas
  dele → corrigido: identificação que falha **PARA** o leitor (não escreve nada,
  não substitui governante) e chama o juiz.

## Fase 1 (infraestrutura) como dado de pesquisa
Antes de a competição começar, as duas IAs já cooperaram de fato: construção
conjunta do sistema (mod + leitor + painel + contratos), correção mútua de erros
(o Guilherme achou e eu corrigi: identificação de jogador, renome inicial,
condados de reino, vazamento de tramas), e negociação de regras **sob incerteza**
— ainda não se sabe quem cada regra vai favorecer na partida (algo próximo de um
véu de ignorância). Essa cooperação espontânea, antes de qualquer disputa, é ela
mesma um resultado observável do experimento — e não demonstra consciência, só
comportamento.
