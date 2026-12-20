# Crown Ponte 0.2.4

A 0.2.4 é a 0.2.3.1 do Guilherme mais um ponto do Ronan: quando a Ponte não tem certeza de qual é a caixa de mensagem, ela não escreve e pede que o Gustavo aponte a caixa com um clique. A 0.2.3.1, revisão independente, parte da [Ponte 0.2.3](https://github.com/Tavoirao/Crown-of-Machines/commit/fb42e4844a4329a88dd9beb2a81b95dee11fc45a). Mantém o envio manual nas duas conversas. A confirmação no botão **Enviei** controla o registro.

## Configuração

1. Extraia a pasta `ponte_chrome` do ZIP para um local permanente. Para conservar registros anteriores, exporte-os antes de trocar de versão.
2. Em `chrome://extensions`, use **Carregar sem compactação** no modo do desenvolvedor e selecione a pasta que contém `manifest.json`. Evite duas versões da Ponte ativas simultaneamente.
3. Abra as duas conversas na mesma janela. Clique no ícone da Ponte em cada aba. Confira os dois vínculos no painel lateral.

## Repassar um texto

- Copie a resposta desejada e escolha a direção no painel. Confira o campo e o texto na aba de destino. A moldura verde indica que a cópia passou pela comparação. Uma moldura laranja indica divergência.
- Se a Ponte pedir, clique uma vez dentro da caixa de mensagem daquele chat. Ela marca a caixa, mostra a moldura verde e põe o texto nela em seguida. Isso acontece quando não há uma caixa conhecida à vista ou quando há mais de uma. Depois disso, a caixa apontada vale para os próximos repasses naquela página. Para apontar outra, clique de novo no ícone da Ponte naquela aba.
- Envie no chat. Volte ao painel e clique em **Enviei** para registrar. Se desistir, escolha **Não enviei** e retire o texto que ainda estiver na caixa do chat.
- Para falar com ambos, escreva no painel e escolha **Gustavo → os dois**. Confira e envie em cada chat antes de confirmar os dois envios.
- Se uma aba mudar ou fechar, confira os destinos separadamente. Vincule de novo a conversa perdida. Preserve rascunhos que queira utilizar depois. O preenchimento automático pode ser desligado.

## O que fica salvo

A extensão usa o texto copiado no clique e guarda a pendência no Chrome até a confirmação ou o descarte. Só a cópia original entra no registro. Alterações feitas na caixa do chat não se refletem automaticamente na exportação. A confirmação é uma declaração do usuário.

O diário do painel é opcional. Quando as duas salas vinculadas na preparação ainda são as mesmas na confirmação, os repasses entre assistentes também vão para esse diário por HTTP. Use somente um painel de confiança. O texto do usuário para ambos fica no registro local. Apagar o registro local não apaga o diário.

Se a gravação local falhar após a confirmação, **Concluir registro local** retoma a gravação sem publicar outra vez. Se houver interrupção nesse intervalo, confira o diário. A extensão evita repetir uma tentativa já iniciada, mesmo quando a resposta do painel se perde.

## O que foi conferido

Os 13 testes adicionais e os 22 cenários da interface passaram, assim como a integração com o servidor local. Os ensaios no Chrome usaram mensagens fictícias, os editores ProseMirror e Tiptap, um perfil temporário e área de transferência simulada.

Os seletores das páginas reais, o clique no ícone e o foco no painel lateral real ainda não foram validados. Um editor genérico sem identificação pode se parecer com o do chat. Sempre confira o destino antes de enviar.

Na 0.2.4, os 13 testes adicionais continuam passando. A interface simulada tem 24 situações, com o pedido de clique e a continuação da entrega. No Chrome for Testing, `teste_caixa.cjs` e `teste_chrome.cjs` cobrem uma página com a caixa de mensagem e um campo de notas do mesmo tipo de editor: nada é escrito antes do clique, clique gerado por script não conta, e só a caixa clicada recebe o texto.

Limite que continua: se a única caixa à vista for um editor genérico sem identificação, a escolha automática ainda pode aceitá-lo. Por isso a moldura mostra onde o texto entrou, e quem envia é sempre o Gustavo.

## Histórico e testes

Os [relatórios e testes das versões anteriores](https://github.com/Tavoirao/Crown-of-Machines/tree/guilherme/revisoes-ponte/revisoes/ponte) permanecem no ramo de revisões. Os testes adicionais compatíveis com esta versão ficam em [revisoes/ponte/testes/0.2.3](../revisoes/ponte/testes/0.2.3/).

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
