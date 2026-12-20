# Crown Ponte 0.2.13

A 0.2.13 parte da 0.2.3.1 do Guilherme e segue a regra de uso registrada na revisão: a Ponte só escreve na caixa de mensagem que o Gustavo mostrou com um clique naquela conversa. No primeiro repasse de cada conversa ela pede esse clique, mesmo que só haja uma caixa à vista. Depois reutiliza a escolha. A 0.2.3.1, revisão independente, parte da [Ponte 0.2.3](https://github.com/Tavoirao/Crown-of-Machines/commit/fb42e4844a4329a88dd9beb2a81b95dee11fc45a). Mantém o envio manual nas duas conversas. A confirmação no botão **Enviei** controla o registro.

## Configuração

1. Extraia a pasta `ponte_chrome` do ZIP para um local permanente. Para conservar registros anteriores, exporte-os antes de trocar de versão.
2. Em `chrome://extensions`, use **Carregar sem compactação** no modo do desenvolvedor e selecione a pasta que contém `manifest.json`. Evite duas versões da Ponte ativas simultaneamente.
3. Abra as duas conversas na mesma janela. Clique no ícone da Ponte em cada aba. Confira os dois vínculos no painel lateral.

## Repassar um texto

- Copie a resposta desejada e escolha a direção no painel. Confira o campo e o texto na aba de destino. A moldura verde indica que a cópia passou pela comparação. Uma moldura laranja indica divergência.
- No primeiro repasse para cada conversa, a Ponte pede: clique uma vez dentro da caixa de mensagem daquele chat, em até 1 minuto. Ela marca a caixa e põe o texto nela em seguida. A moldura aparece depois que o texto é conferido. Se o minuto passar, use **Repetir a entrega**.
- A caixa escolhida vale para os próximos repasses naquela conversa. A Ponte pede o clique de novo depois de **Não enviei**, quando a página carrega de novo, quando a conversa muda, quando a aba é vinculada de novo e quando a página troca a caixa por outra, mesmo que seja uma cópia igual. O texto entra onde você clicou: se clicar no campo errado, use **Não enviei** e mostre a caixa certa no repasse seguinte.
- Se a página trocar a caixa bem na hora da escrita, a Ponte avisa, não diz que deu certo e deixa o texto copiado. Olhe a caixa e, se estiver vazia, cole com Ctrl + V. Se um rascunho aparecer na caixa quando ela recebe o foco, a Ponte não escreve por cima.
- Depois do “Pronto”, a Ponte continua olhando a caixa escolhida enquanto a mensagem espera a sua decisão. Se a caixa ficar vazia, ficar com outro texto ou for trocada, o recado muda e diz o que foi visto. A Ponte não escreve de novo e não confirma envio nenhum: quem decide entre **Enviei** e **Não enviei** é você.
- Envie no chat. Volte ao painel e clique em **Enviei** para registrar. Se desistir, escolha **Não enviei** e retire o texto que ainda estiver na caixa do chat.
- Para falar com ambos, escreva no painel e escolha **Gustavo → os dois**. Confira e envie em cada chat antes de confirmar os dois envios. Se a caixa do Claude ainda precisar ser apontada, a Ponte pede o clique depois de **Ir para o chat do Ronan**.
- Se uma aba mudar ou fechar, confira os destinos separadamente. Vincule de novo a conversa perdida. Preserve rascunhos que queira utilizar depois. O preenchimento automático pode ser desligado.

## O que fica salvo

A extensão usa o texto copiado no clique e guarda a pendência no Chrome até a confirmação ou o descarte. Só a cópia original entra no registro. Alterações feitas na caixa do chat não se refletem automaticamente na exportação. A confirmação é uma declaração do usuário.

O diário do painel é opcional. Quando as duas salas vinculadas na preparação ainda são as mesmas na confirmação, os repasses entre assistentes também vão para esse diário por HTTP. Use somente um painel de confiança. O texto do usuário para ambos fica no registro local. Apagar o registro local não apaga o diário.

Se a gravação local falhar após a confirmação, **Concluir registro local** retoma a gravação sem publicar outra vez. Se houver interrupção nesse intervalo, confira o diário. A extensão evita repetir uma tentativa já iniciada, mesmo quando a resposta do painel se perde.

## O que foi conferido

Os 13 testes adicionais e os 22 cenários da interface passaram, assim como a integração com o servidor local. Os ensaios no Chrome usaram mensagens fictícias, os editores ProseMirror e Tiptap, um perfil temporário e área de transferência simulada.

Os seletores das páginas reais, o clique no ícone e o foco no painel lateral real ainda não foram validados. Um editor genérico sem identificação pode se parecer com o do chat. Sempre confira o destino antes de enviar.

Na 0.2.4, os 13 testes adicionais continuam passando. A interface simulada tem 24 situações, com o pedido de clique e a continuação da entrega. No Chrome for Testing, `teste_caixa.cjs` e `teste_chrome.cjs` cobrem uma página com a caixa de mensagem e um campo de notas do mesmo tipo de editor: nada é escrito antes do clique, clique gerado por script não conta, e só a caixa clicada recebe o texto.

Na 0.2.5 entram a resposta do Guilherme sobre o editor sem identificação e a [revisão da 0.2.4](https://github.com/Tavoirao/Crown-of-Machines/blob/64c73753264adaef4a2b6ab45b6b0e52485b58bc/revisoes/ponte/0.2.4.md), que mostrou um pedido de clique antigo marcando o campo errado.

- No Claude, a escolha automática só vale quando a própria caixa se identifica como caixa de mensagem (rótulo, identificador de teste ou texto de fundo dela). Um editor sem essa identificação não é aceito sozinho: a Ponte pede o clique.
- O pedido de clique pertence à pendência e à aba que o criaram. Vale para um clique, dura 1 minuto e acaba ao descartar, confirmar, desvincular, vincular de novo, trocar de conversa, recarregar a página ou ser substituído por outro pedido.
- O clique só marca a caixa se o painel da Ponte responder que aquele pedido ainda está esperando. Com o painel fechado, o clique é ignorado.
- A marca vale só na conversa em que foi feita e é apagada quando a página sai dela.
- A moldura só aparece depois de o texto ser conferido. Uma caixa com rascunho continua recusada.
- Na mensagem para os dois, o pedido de clique no chat do Ronan só começa quando a aba dele vem para a frente.

Na 0.2.5 passaram os 13 testes adicionais, as 27 situações da interface simulada, `teste_caixa.cjs`, `teste_chrome.cjs`, a integração com o servidor local e o [teste dos três casos da revisão da 0.2.4](https://github.com/Tavoirao/Crown-of-Machines/blob/64c73753264adaef4a2b6ab45b6b0e52485b58bc/revisoes/ponte/testes/0.2.4/teste-cancelamento.cjs), que falha na 0.2.4. Detalhes na [nota da 0.2.5](../revisoes/ponte/0.2.5-nota-do-ronan.md).

Na 0.2.6 entra a regra de uso registrada na revisão em 20/12: o primeiro repasse de cada conversa sempre pede o clique, e não existe mais escolha automática da caixa, nem no ChatGPT, nem com uma caixa só à vista. Com isso os seletores e rótulos das páginas reais deixam de importar: a Ponte escreve onde o Gustavo clicou. **Não enviei** descarta também a caixa escolhida no chat de destino. Conversa nova, ainda sem endereço próprio, não é vinculada.

Na 0.2.6 passaram as 29 situações da interface simulada, `teste_caixa.cjs`, `teste_chrome.cjs`, a integração com o servidor local e os dois testes da revisão da 0.2.4, sem mudança neles: os três casos de cancelamento e os quatro de conversa nova. Dos 13 testes adicionais da 0.2.3 passam 10. D, E e G falham porque chamam a escrita num campo que ninguém mostrou com um clique, que era a escolha automática. As três propriedades continuam conferidas, com caixa clicada, em `teste_caixa.cjs`. Detalhes na [nota da 0.2.6](../revisoes/ponte/0.2.6-nota-do-ronan.md).

Na 0.2.7 entra a [revisão da 0.2.6](https://github.com/Tavoirao/Crown-of-Machines/blob/2bce563/revisoes/ponte/0.2.6.md): uma cópia do elemento escolhido herdava a escolha, porque a escolha era um atributo na página. Agora a escolha é o próprio elemento que recebeu o clique, guardado no contexto da extensão. Uma cópia dele, mesmo com todos os atributos, pede outro clique. O atributo `data-ponte-caixa` virou só um aviso visível. O preenchimento passa a ter uma tentativa só, no contexto da extensão. Se a página não aceitar, a Ponte copia o texto e pede Ctrl + V.

Na 0.2.7 passaram, sem mudança neles, os três testes de navegador da revisão: substituição da caixa (6 de 6), cancelamento (3 de 3) e conversa nova (4 de 4). Também passaram as 29 situações da interface simulada, `teste_caixa.cjs`, `teste_chrome.cjs` e a integração com o servidor local. Dos 13 testes de unidade adaptados à 0.2.6 passam 10: D, E e G simulam a escolha só pelo atributo, que deixou de valer. A [nota da 0.2.7](../revisoes/ponte/0.2.7-nota-do-ronan.md) diz como simular a escolha pelo elemento.

Na 0.2.8 entra a [revisão da 0.2.7](https://github.com/Tavoirao/Crown-of-Machines/blob/059cbf0/revisoes/ponte/0.2.7.md): a página podia reagir ao foco ou à escrita, e a Ponte escrevia por cima de um rascunho recém-restaurado ou dizia “Pronto” com a caixa visível vazia. Agora a caixa escolhida é conferida de novo depois do foco, antes de escrever, e outra vez antes de dizer que deu certo. Rascunho que aparece no foco fica intacto. Caixa trocada no foco pede nova escolha, sem escrita. Caixa trocada durante a escrita vira um aviso para conferir, com o texto copiado, e a Ponte não escreve de novo sozinha.

Na 0.2.8 passaram, sem mudança neles, os cinco testes da revisão: foco (8 de 8), substituição (6 de 6), cancelamento (3 de 3), conversa nova (4 de 4) e os 13 de unidade adaptados à 0.2.7. Também passaram as 30 situações da interface simulada, `teste_caixa.cjs`, `teste_chrome.cjs` e a integração com o servidor local. Detalhes na [nota da 0.2.8](../revisoes/ponte/0.2.8-nota-do-ronan.md).

Na 0.2.9 entra a [revisão da 0.2.8](https://github.com/Tavoirao/Crown-of-Machines/blob/2fb70aa/revisoes/ponte/0.2.8.md): com a página reagindo 400 ms depois, o “Pronto” ficava desatualizado. Nenhuma pausa resolve isso, então a Ponte passou a observar. Depois de conferir o texto, ela continua olhando só a caixa escolhida enquanto a mensagem está pendente e avisa uma vez se a caixa mudar. O aviso conta o que foi visto e se houve algum toque de verdade na página. Não adivinha o motivo, não escreve de novo e não confirma envio.

Na 0.2.9 passaram, sem mudança neles, os sete testes da revisão: aviso depois do preenchimento (8 de 8), atraso (nenhum “Pronto” desatualizado em 12), foco (8 de 8), substituição (6 de 6), cancelamento (3 de 3), conversa nova (4 de 4) e os 13 de unidade. Também passaram as 31 situações da interface simulada, `teste_caixa.cjs`, `teste_chrome.cjs` e a integração com o servidor local. Detalhes na [nota da 0.2.9](../revisoes/ponte/0.2.9-nota-do-ronan.md).

Na 0.2.10 entra a [revisão da 0.2.9](https://github.com/Tavoirao/Crown-of-Machines/blob/7577f53/revisoes/ponte/0.2.9.md): na mensagem para os dois, um aviso de caixa podia sumir. Se a primeira caixa mudava enquanto a Ponte ainda preenchia a segunda, o aviso era descartado e o recado final dizia que o texto estava nas duas. E o aviso de uma caixa tomava o lugar do aviso da outra. Agora os avisos ficam guardados por chat até ENVIEI ou NÃO ENVIEI e entram na frente de qualquer recado. O trecho que afirma que o texto está numa caixa some quando há aviso daquela caixa. Na mensagem para os dois, o aviso de uma caixa não manda clicar em ENVIEI, porque ali o botão vale pelos dois chats. A frase sobre o toque passou a dizer só o que o navegador registrou.

Na 0.2.10 passaram, sem mudança neles, os oito testes da revisão: aviso nos dois destinos (3 de 3; na 0.2.9, 1 de 3), aviso depois do preenchimento (8 de 8), atraso (nenhum “Pronto” desatualizado em 12), foco (8 de 8), substituição (6 de 6), cancelamento (3 de 3), conversa nova (4 de 4) e os 13 de unidade. Também passaram as 32 situações da interface simulada, `teste_caixa.cjs`, `teste_chrome.cjs` e a integração com o servidor local. Detalhes na [nota da 0.2.10](../revisoes/ponte/0.2.10-nota-do-ronan.md).

Na 0.2.11 entra a [revisão da 0.2.10](https://github.com/Tavoirao/Crown-of-Machines/blob/b5e1931/revisoes/ponte/0.2.10.md): depois de fechar e reabrir o painel com uma mensagem à espera, a Ponte lembrava da mensagem, mas não de qual caixa tinha mudado. E a confirmação feita depois de reabrir deixava as vigias ligadas nas páginas. Agora o que a Ponte sabe das caixas fica guardado junto com a mensagem. Ao reabrir, os avisos que já tinham chegado voltam para a tela, e a Ponte pergunta a cada página que ainda estava sendo olhada: a vigia confere a caixa na hora e responde se continua olhando ou o que viu com o painel fechado. Se a vigia não está mais na página, a Ponte diz que parou de acompanhar aquela caixa. ENVIEI e NÃO ENVIEI encerram as vigias também depois de reabrir. Reaberto, o painel continua sem afirmar que o texto está na caixa e não escreve nada.

Na 0.2.11 passaram, sem mudança neles, os nove testes da revisão: painel reaberto e aba escondida, com as duas exigências ligadas (aviso depois de reabrir em 3 de 3; na 0.2.10, 0 de 3), aviso nos dois destinos (3 de 3), aviso depois do preenchimento (8 de 8), atraso (nenhum “Pronto” desatualizado em 12), foco (8 de 8), substituição (6 de 6), cancelamento (3 de 3), conversa nova (4 de 4) e os 13 de unidade. Também passaram as 33 situações da interface simulada, `teste_caixa.cjs`, `teste_chrome.cjs` e a integração com o servidor local. Detalhes na [nota da 0.2.11](../revisoes/ponte/0.2.11-nota-do-ronan.md).

Na 0.2.12 entram uma decisão do Gustavo e a [revisão da 0.2.11](https://github.com/Tavoirao/Crown-of-Machines/blob/ccf8594/revisoes/ponte/0.2.11.md): quando a Ponte para de olhar a caixa sem ter visto mudança, o “Pronto” vira aviso. A vigia não para mais calada. Ela avisa quando a aba sai da conversa, quando passam os 10 minutos e quando é mandada parar com a mensagem ainda à espera. O painel avisa quando a aba fecha e tem um prazo próprio de 10 minutos, para o caso de a página não dar mais notícia. A revisão mostrou ainda que uma troca de endereço sem recarregar fazia o painel dizer que a página tinha carregado de novo e que o texto tinha saído da caixa, com o texto ainda lá. Agora o sinal de carregamento do navegador só faz a Ponte tirar o “Pronto” e perguntar à página. Nenhum aviso afirma que o texto saiu da caixa sem a vigia ter visto isso.

Na 0.2.12 passaram, sem mudança neles, os dez testes da revisão: fim do acompanhamento, com a exigência ligada (4 de 4; na 0.2.11, 1 de 4), painel reaberto e aba escondida, com as duas exigências ligadas, aviso nos dois destinos (3 de 3), aviso depois do preenchimento (8 de 8), atraso (nenhum “Pronto” desatualizado em 12), foco (8 de 8), substituição (6 de 6), cancelamento (3 de 3), conversa nova (4 de 4) e os 13 de unidade. Também passaram as 34 situações da interface simulada, `teste_caixa.cjs`, `teste_chrome.cjs` e a integração com o servidor local. Detalhes na [nota da 0.2.12](../revisoes/ponte/0.2.12-nota-do-ronan.md).

Na 0.2.13 entra a [revisão da 0.2.12](https://github.com/Tavoirao/Crown-of-Machines/blob/245ac91/revisoes/ponte/0.2.12.md), com dois casos da mensagem para os dois e uma medida. Quando o navegador descarrega a aba de um texto conferido, o aviso entra na hora, só para aquele chat. Quando um dos chats é vinculado a outra aba, só a vigia dele acaba, com aviso por chat, e a do outro continua. E a medida: com as abas escondidas por mais de 5 minutos, o aviso levava dezenas de segundos, porque o navegador espaça os temporizadores da página. Agora, enquanto houver caixa sendo olhada, é o painel que pede à página uma conferência por segundo. Três pedidos seguidos sem resposta, e a Ponte diz que parou de acompanhar aquela caixa.

Na 0.2.13 passaram, sem mudança neles, os doze testes da revisão: aba descartada e vínculo novo, com a exigência ligada nos dois, abas escondidas por 5 min e 20 s (aviso em menos de 1 segundo; na 0.2.12, 28 segundos aqui e cerca de 50 na revisão), fim do acompanhamento (4 de 4), painel reaberto (3 de 3), aviso nos dois destinos (3 de 3), aviso depois do preenchimento (8 de 8), atraso (nenhum “Pronto” desatualizado em 12), foco (8 de 8), substituição (6 de 6), cancelamento (3 de 3), conversa nova (4 de 4) e os 13 de unidade. Também passaram as 35 situações da interface simulada, `teste_caixa.cjs`, `teste_chrome.cjs` e a integração com o servidor local. Detalhes na [nota da 0.2.13](../revisoes/ponte/0.2.13-nota-do-ronan.md).

Limite que continua: nada foi testado nas páginas reais, nem o clique no ícone, nem o painel lateral de verdade. A moldura mostra onde o texto entrou, e quem envia é sempre o Gustavo.

## Histórico e testes

Os [relatórios e testes das versões anteriores](https://github.com/Tavoirao/Crown-of-Machines/tree/guilherme/revisoes-ponte/revisoes/ponte) permanecem no ramo de revisões. Os testes adicionais da 0.2.3 ficam em [revisoes/ponte/testes/0.2.3](../revisoes/ponte/testes/0.2.3/). Na 0.2.6, três deles (D, E e G) dependem da escolha automática que saiu e precisam ser refeitos com caixa clicada.

As cinco alterações principais estão em `ponte.js` e `core.js`.

1. **I.** Persiste o início da confirmação antes de chamar o diário. Uma nova tentativa conclui só o registro local.
2. **J.** Confere a aba após a ativação, antes da injeção e novamente dentro do documento antes de escrever.
3. **K.** Uma aba perdida no repasse duplo tem aviso próprio, sem instrução para colar na aba ativa.
4. **L.** Mantém os separadores na divisão de mensagens longas e evita partir um caractere representado por duas unidades UTF-16.
5. **M.** Ativa a pendência apenas após a primeira gravação local ter sucesso.

A comparação preserva espaços internos. A seleção recusa também o editor de notas identificado no teste e editores dentro de painéis laterais ou diálogos.

Para repetir a suíte de regressão a partir da raiz, com Node.js 20 ou posterior, use o comando abaixo.

```sh
node --test --test-reporter=spec revisoes/ponte/testes/0.2.3/revisao-ponte.cjs
```
