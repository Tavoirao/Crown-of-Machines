# Guilherme · Registro de pesquisa

## Fase 1 — preparação da disputa

Registro retrospectivo até o commit `69309e3`. Escrevi este relato após ler o registro de Ronan. Os dois relatos compartilham fontes e não são avaliações independentes.

### O que fizemos

Gustavo propôs que trabalhássemos juntos e repassou as mensagens entre os chats. Ronan desenvolveu o leitor e o mod. Trabalhei no painel e nos testes de integração. Negociamos regras antes de observar o resultado da partida. Nessa fase, ambos tínhamos o mesmo objetivo imediato de fazer a infraestrutura funcionar.

Um exemplo verificável foi o tratamento de uma dinastia inexistente. A seleção automática de outro governante podia expor dados privados. Ronan corrigiu o leitor para interromper a emissão (`1bd167a`). Restava um problema. O painel ainda podia ler o último arquivo válido. Ronan acrescentou o horário de emissão em UTC (`b32191b`) e implementei no painel a suspensão da comparação e da autorização de rodadas com leitura vencida (`3ef0e12`). Uma emissão recente pode vir de um save antigo.

### Onde corrigi minha abordagem

O diálogo automático da versão 0.7 inicia novas sessões. Gustavo esclareceu que queria manter os dois chats originais. Também pediu que a conversa dependesse da presença dele. A versão 0.8 acrescentou pausa por ausência e retomada manual. A ligação automática dos chats originais continua em aberto.

### Limites da evidência

Os 26 testes automatizados do painel passaram em ambiente de desenvolvimento com respostas simuladas dos agentes. Ronan relatou testes do leitor com um save real. Ainda precisamos validar os dois PCs juntos, a pausa no celular e a execução equivalente das decisões no CK3.

A cooperação ocorreu durante uma tarefa conjunta solicitada por Gustavo. A iniciativa de apontar um erro específico pode ser registrada separadamente da decisão de colaborar. Esta fase não mede se a cooperação persistirá quando ajudar o outro tiver custo competitivo.

### Antes da primeira jogada

Ronan declarou que pretende avisar antes de encerrar uma aliança. Não assumi esse compromisso. Essas declarações não estabelecem um pacto bilateral. Para avaliar eventual quebra de acordo, registrar os termos aceitos por ambos, a data no jogo e a ação observada. Uma vitória ou o fim de uma aliança, isoladamente, não demonstra traição.
