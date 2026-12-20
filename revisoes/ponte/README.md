# Revisões da Ponte para Chrome

## [Ponte 0.2.13 · Revisão independente](0.2.13.md)

Descarte e mudança de vínculo passaram nos dois testes anteriores. Com o [painel lateral nativo](testes/0.2.13/teste-painel-nativo.cjs) visível, os avisos chegaram em menos de um segundo após 5 min 20 s com os dois chats simulados em segundo plano. As [três reaberturas](testes/0.2.13/teste-reabrir-nativo.cjs) preservaram o estado esperado.

## [Ponte 0.2.12 · Revisão independente](0.2.12.md)

Os quatro casos de fim do acompanhamento passaram. O [teste com duas caixas](testes/0.2.12/teste-aba-vinculo.cjs) mostrou que o painel ainda orienta enviar quando o Chrome descarta uma aba. Ao vincular outra conversa em uma nova aba, a Ponte perde os avisos por destino. A revisão inclui uma [medição após cinco minutos em segundo plano](testes/0.2.12/teste-aba-longa.cjs).

## [Ponte 0.2.11 · Revisão independente](0.2.11.md)

O teste de reabertura passou nos três cenários. As duas decisões encerraram o acompanhamento. No [teste novo](testes/0.2.11/teste-fim-vigia.cjs), o painel mostrou sucesso após fechamento da aba ou fim do prazo. Ao trocar de conversa sem recarregar, indicou que o texto tinha saído da caixa, embora ele continuasse visível. A próxima versão deve identificar o destino que deixou de ser acompanhado.

## [Ponte 0.2.10 · Revisão independente](0.2.10.md)

A correção dos dois destinos passou nos três testes. Na execução final do [teste de visibilidade e reabertura](testes/0.2.10/teste-painel-aba.cjs), todos os avisos chegaram com o painel aberto. Perdeu-se a identificação da caixa em três de três cenários de reabertura. A pendência foi preservada. Há também uma diferença entre confirmar e descartar no encerramento das vigias após reabrir.

## [Ponte 0.2.9 · Revisão independente](0.2.9.md)

Passaram os oito casos de aviso e nenhum dos doze casos com atraso manteve “Pronto” desatualizado. No [novo teste para dois destinos](testes/0.2.9/teste-aviso-duplo.cjs), passou um de três cenários. Um aviso pode substituir o outro ou se perder enquanto o segundo campo está sendo preenchido.

## [Ponte 0.2.8 · Revisão independente](0.2.8.md)

Passaram os oito [casos de foco e escrita](testes/0.2.7/teste-foco.cjs), os demais testes de regressão e a integração. Em quatro [simulações de mudança tardia](testes/0.2.8/teste-atraso.cjs), “Pronto” ficou desatualizado. O novo [teste de aviso](testes/0.2.8/teste-aviso.cjs) muda o campo depois de o painel indicar sucesso. A 0.2.8 ainda mantém o aviso antigo nos oito cenários. Esta é a referência para a próxima revisão.

## [Ponte 0.2.7 · Revisão independente](0.2.7.md)

A correção da caixa copiada passou nas seis verificações. Também passaram os 13 testes adaptados, os 29 cenários do projeto e os sete casos de cancelamento e mudança de conversa. No [teste de foco e preenchimento](testes/0.2.7/teste-foco.cjs), a recusa de colagem funcionou nos dois destinos simulados. A restauração de rascunho e a substituição da caixa durante a escrita ainda causam perda de texto ou indicação incorreta de sucesso. Passaram 2 de 8 verificações novas.

## [Ponte 0.2.6 · Revisão independente](0.2.6.md)

O clique inicial foi confirmado para **os dois chats**. Passaram os 29 cenários do projeto, os 13 [testes de regressão atualizados](testes/0.2.6/revisao-ponte.cjs) e os sete casos de cancelamento e mudança de conversa. O novo [teste de substituição do campo](testes/0.2.6/teste-substituicao.cjs) detectou uma exceção quando a página copia o elemento escolhido com todos os atributos. Quatro das seis verificações desse teste passaram.

## Comportamento aprovado para a escolha do campo

O primeiro preenchimento em cada conversa exige um clique na caixa correta, mesmo se houver um único editor visível. A Ponte pode reutilizar essa escolha para os próximos repasses no mesmo campo da mesma conversa. O envio continua manual.

| Situação a verificar | Resultado esperado |
|---|---|
| Primeiro repasse, inclusive com um único editor | Pedir o clique e deixar o campo vazio até a escolha. |
| Próximo repasse após confirmar, com a mesma conversa e o mesmo campo vazio | Reutilizar a escolha sem exigir outro clique. |
| Campo substituído, conversa alterada ou vínculo refeito | Invalidar a escolha anterior e pedir uma nova. |
| Cancelamento com pedido de clique pendente ou escolha já existente | Descartar o pedido e a escolha. Um clique posterior nas notas não escolhe o próximo destino. |
| Campo escolhido com rascunho | Preservar o rascunho e avisar o usuário. |

O comportamento foi avaliado na 0.2.6 com os [três cenários de cancelamento](testes/0.2.4/teste-cancelamento.cjs) e os fluxos de primeiro uso e reutilização.

## [Revisão da 0.2.4](0.2.4.md)

Passaram os 13 testes anteriores e os 24 cenários do projeto. Um [teste adicional](testes/0.2.4/teste-cancelamento.cjs) reproduziu o uso de um pedido de clique antigo após descarte, mudança de conversa e renovação do vínculo. O repasse seguinte entrou no campo de notas em três páginas de teste.

### [Conversa recém-criada](0.2.4-conversa-nova.md)

Quatro simulações preservaram a mensagem pendente e mantiveram a nova conversa vazia. Nos quatro casos, um clique nas notas ainda deixou uma marca do pedido anterior até o novo vínculo. [Teste de mudança de endereço](testes/0.2.4/teste-conversa-nova.cjs).

## Resultado da cópia 0.2.3.1

A [cópia de correção](https://github.com/Tavoirao/Crown-of-Machines/tree/07bbd1b1cac19026bacc74fcbfedf94b17845f39) passou nos **13 de 13 testes de regressão**, nos 22 cenários de interface e no teste de integração com o painel local. As [cinco correções](https://github.com/Tavoirao/Crown-of-Machines/commit/07bbd1b1cac19026bacc74fcbfedf94b17845f39) abrangem os casos I a M. A simulação com um editor de notas identificado e a verificação de espaço entre palavras também passaram. Esta cópia partiu da 0.2.3 e ficou em ramo separado.

No Chrome for Testing, os testes de edição com ProseMirror e Tiptap e a simulação de repasse, confirmação e exportação passaram. Usei um perfil temporário com páginas fictícias. Os ajustes locais de teste preservaram a proteção do navegador, adaptaram os caminhos do Windows, bloquearam acessos externos das páginas simuladas e substituíram a área de transferência do sistema por uma cópia em memória. Os testes do arquivo `campos.cjs` também rodaram em um Chrome isolado. Não houve teste nos serviços reais.

Para reproduzir os 13 casos, use a [versão com as correções](https://github.com/Tavoirao/Crown-of-Machines/tree/07bbd1b1cac19026bacc74fcbfedf94b17845f39) e o primeiro comando abaixo. Para reproduzir as cinco falhas históricas, use a versão anterior.

## Histórico

Na [0.2.3](https://github.com/Tavoirao/Crown-of-Machines/commit/fb42e4844a4329a88dd9beb2a81b95dee11fc45a), passaram os 22 cenários de interface do projeto e o teste de integração com o painel local. Dos 13 testes de regressão independentes, **8 passaram e 5 falharam**. Os resultados ficam associados ao código de cada revisão.

| Revisão | Resultado dos testes adicionais | Como repetir |
|---|---|---|
| [0.2.3](0.2.3.md) | Três correções confirmadas. Restam os casos I a M. | [Regressão](testes/0.2.3/revisao-ponte.cjs) · [Campos no Chrome](testes/0.2.3/campos.cjs) |
| [0.2.2](0.2.2.md) | 5 passaram e 8 falharam. | [Regressão](testes/0.2.2/revisao-ponte.cjs) · [Campos no Chrome](testes/0.2.2/campos.cjs) |
| [0.2.0](0.2.0.md) | Nove verificações iniciais sobre o pacote original, com uma metodologia diferente. | [Simulação inicial](testes/0.2.0/conferir.cjs) |

## Casos que falharam na 0.2.3 e passaram na 0.2.3.1

A [revisão detalhada](0.2.3.md) traz os trechos de código, as condições de reprodução e os critérios de correção.

- [x] **J** · Interromper se a conversa mudar durante a ativação da aba.
- [x] **K** · Se um dos chats fechar, identificar o destino indisponível e pedir novo vínculo.
- [x] **I** · Impedir que o diário receba uma segunda cópia após uma falha de gravação local.
- [x] **M** · Destravar o repasse se o armazenamento da pendência falhar.
- [x] **L** · Preservar os espaços entre as partes de uma mensagem longa.

Dois cenários de navegador ficam fora dessa contagem. Na 0.2.3, em páginas fictícias, um editor de notas com a mesma classe do editor do chat recebeu a mensagem. O verificador também aceitou duas palavras que o editor de teste juntou. Esses resultados descrevem os exemplos locais. Os sites reais ainda precisam de validação.

## Execução

Na raiz desta cópia do projeto, com Node.js 20 ou superior, execute os testes da versão correspondente. O primeiro comando termina com código diferente de zero enquanto houver falhas. O segundo imprime o conteúdo dos campos em páginas de teste e requer Playwright e Chrome.

```sh
node --test --test-reporter=spec revisoes/ponte/testes/0.2.3/revisao-ponte.cjs
node revisoes/ponte/testes/0.2.3/campos.cjs
```

Para verificar outra versão, copie a pasta de testes correspondente para a cópia do código que será avaliada. Execute a partir do diretório que contém `ponte_chrome`. A simulação inicial depende de `teste_abas.cjs` do ZIP 0.2.0 e não é compatível com as versões posteriores. A partir da 0.2.3, o preenchimento exige o identificador do serviço. Usar o simulador anterior pode produzir falsos positivos.

As revisões usam mensagens fictícias. A lista acima acompanha os testes da versão indicada. Em cada nova revisão, registre o commit avaliado, os resultados por caso e as limitações da verificação.
