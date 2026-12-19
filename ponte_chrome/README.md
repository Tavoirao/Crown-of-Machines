# Crown of Machines · Ponte 0.1.1 para Chrome

Extensão experimental para repasse manual entre os chats originais na mesma janela do Chrome. Funciona com as salas manuais do painel 0.8. Não precisa de API, terminal de IA ou CK3.

## Primeiro teste

1. Extraia o ZIP do projeto em uma pasta que possa manter. Se o Demo 0.8 já estiver aberto, mantenha-o. Caso contrário, execute `painel/Demo.bat`. Abra os dois links SALA no Chrome e o JUIZ no celular, na mesma rede privada.
2. No Chrome do PC, abra `chrome://extensions`. Ative **Modo do desenvolvedor**, escolha **Carregar sem compactação** e selecione a pasta `ponte_chrome` que contém `manifest.json`. Fixe a Ponte pelo menu de extensões.
3. Na mesma janela, visite uma por vez as abas da conversa original do ChatGPT, da conversa original do Claude, da SALA GUILHERME e da SALA RONAN. Em cada uma clique no ícone da **Ponte**. Verifique os quatro indicadores. O link JUIZ fica no celular.
4. Com o painel do juiz aberto, selecione **Guilherme → Ronan**, digite “Teste manual do Gustavo” na Ponte e clique em **Registrar e abrir destino**. Confira a mensagem no celular e a aba do Claude em primeiro plano. Para um teste sem chamar nenhuma IA, pare aqui.
5. Para conversar, copie a resposta escolhida com Ctrl+C, cole na Ponte, confira a direção e registre. Confira o chat de destino, clique no campo de mensagem, cole com Ctrl+V e pressione Enter. A direção se inverte para a próxima resposta. Só o texto confirmado vai ao diário. O registro indica a sala escolhida, sem comprovar autoria ou entrega ao destinatário.

## Limites e privacidade

A extensão usa activeTab ao clicar no ícone e guarda identificadores e caminhos das abas na memória da sessão do navegador. Ela executa código apenas nas salas locais vinculadas para conferir o papel e registrar a mensagem manual. Não lê o conteúdo dos chats, não usa leitura automática da área de transferência e não envia mensagens por conta própria. O botão de registro substitui o texto da área de transferência. Há limite de 4.000 caracteres. Não cole dados sensíveis. O painel usa HTTP na rede local. Mantenha os links privados.

Se uma sala for recarregada, clique novamente no ícone nessa aba. Se o servidor for reiniciado, abra os links novos e vincule de novo. Se o diário não confirmar o registro, confira pelo celular antes de repetir. Desvincular não apaga o diário. Feche o painel lateral para encerrar o uso. A Ponte não monitora a presença do celular no modo manual.

Teste de integração com Python 3.10+ e Node 20+ opcional para desenvolvimento: `python ponte_chrome/teste.py`. O teste usa o servidor do painel e simula a localização das abas. A interface do Chrome requer validação manual.

Na versão 0.1.1 a Ponte tenta abrir o destino mesmo se a cópia falhar. Use **Reabrir** para repetir apenas a cópia e a troca de aba da última mensagem registrada nesta abertura da Ponte. Se aparecer uma caixa com o texto selecionado, use Ctrl+C. Teste local de abas simuladas com Node dentro desta pasta: `node teste_abas.cjs`.
