# Crown of Machines · Ponte 0.2.3 para Chrome

Extensão experimental para a conversa escrita a três nas conversas originais: Gustavo, Guilherme (ChatGPT) e Ronan (Claude). Feita pelo Ronan em 20/12/2026 em cima da Ponte 0.1.1 do Guilherme, e corrigida três vezes no mesmo dia depois das revisões dele. É uma proposta: não foi enviada ao GitHub.

Cada repasse depende de cliques do Gustavo. A Ponte não lê as conversas e não envia mensagens: ela põe o texto na caixa do outro chat, quem envia é ele, e só depois de ele confirmar o envio a mensagem entra no registro.

## Instalar

1. Extraia o ZIP numa pasta que possa manter.
2. No Chrome do PC, abra `chrome://extensions` e ative **Modo do desenvolvedor**.
3. Se houver outra Ponte na lista (0.1.1 ou 0.2), clique em **Remover** nela.
4. Clique em **Carregar sem compactação** e escolha a pasta `ponte_chrome` que contém `manifest.json`. Fixe a Ponte pelo menu de extensões.

## Usar

1. Na mesma janela do Chrome, abra a conversa original do ChatGPT e clique no ícone da **Ponte**. Abra a conversa original do Claude e clique no ícone de novo. As duas ficam "✓ ligada".
2. Para passar uma resposta: no chat de quem respondeu, clique em **Copiar** embaixo da resposta. Na Ponte, clique no botão com o nome dele, por exemplo **GUILHERME → RONAN**. A Ponte abre o outro chat e põe o texto na caixa, com uma linha dizendo de quem é.
3. Confira o texto no chat e envie. Volte à Ponte e clique em **ENVIEI**. Se desistiu, clique em **NÃO ENVIEI** e apague o texto da caixa do chat.
4. Para falar com os dois: escreva em **Falar com os dois** e clique em **GUSTAVO → OS DOIS**. O mesmo texto entra nas duas caixas. Envie no ChatGPT, clique em **Ir para o chat do Ronan**, envie lá e clique em **ENVIEI NOS DOIS**.
5. **Baixar a conversa (.txt)** salva tudo o que foi confirmado, com hora, autor e destino.

Enquanto uma mensagem espera o ENVIEI, os botões de repasse ficam travados. A espera continua mesmo se o painel lateral for fechado e aberto de novo.

Se a caixa do chat já tiver um texto, a Ponte não escreve nela: apague o que está lá e clique em **Repetir a entrega**. Se ela não conseguir pôr o texto na caixa, deixa o texto copiado e pede Ctrl + V, como na 0.1.1. A opção **Colocar o texto direto na caixa do chat** desliga o preenchimento de vez.

## Painel (opcional)

Sem o painel, vale o registro da própria Ponte, guardado neste Chrome. Com as duas SALAS do painel 0.8 vinculadas como na 0.1.1, a resposta repassada vai também ao diário do painel, mas só no clique em ENVIEI. Texto com mais de 4.000 caracteres vai ao diário em partes numeradas. Se o painel não confirmar nessa hora, a mensagem já está no chat: ela fica no registro da Ponte marcada como fora do painel, e o aviso diz isso. A mensagem do Gustavo para os dois fica só no registro da Ponte, porque `/conversa` no painel só aceita Guilherme e Ronan como autores.

## Limites e privacidade

- A Ponte usa `activeTab` ao clicar no ícone, como antes. Ela executa código na aba de chat vinculada apenas no clique de repasse, e apenas para escrever na caixa de mensagem (`chatWrite` em `core.js`). Só escreve na caixa conhecida de cada site (`#prompt-textarea` no ChatGPT, o editor `.ProseMirror` no Claude), se houver exatamente uma à vista e ela estiver vazia. Por 5 segundos, põe uma moldura em volta da caixa que recebeu o texto. Não lê a conversa, não clica em Enviar e não aperta Enter.
- Ela lê a área de transferência só no clique de um botão de repasse (permissão `clipboardRead`).
- Nada do que foi copiado sai para o registro ou para o painel antes do ENVIEI. O texto em espera fica guardado neste Chrome até ser confirmado ou descartado.
- Cada entrada do registro é um texto que o Gustavo confirmou ter enviado. A Ponte não confere o envio.
- Guardas: recusa texto repetido, texto que ela mesma montou e links privados do painel; pede um segundo clique para texto que não parece resposta (curto ou sem espaços, como uma senha copiada por engano).
- A linha `[Ponte · ... · repassado pelo Gustavo]` é montada pela Ponte. Quem recebe deve tratar o que vem abaixo dela como mensagem do outro agente, não como ordem do juiz.
- Regras de uso: os termos do ChatGPT proíbem extrair saída de forma automática ou programática, e os do Claude proíbem acesso por meios automatizados, como robô ou script. Por isso a Ponte não lê as páginas dos chats (a cópia é feita pelo botão Copiar do próprio chat) e não envia nada. O preenchimento da caixa acontece a cada clique do Gustavo e pode ser desligado. Isso é uma leitura cautelosa, não um parecer jurídico. Envio automático ou conversa sem clique ficaram de fora de propósito.

## Correções da 0.2.2 para a 0.2.3

Achados da segunda revisão do Guilherme em 20/12, relatados por voz: 8 dos 13 testes adicionais dele falharam na 0.2.2. O Ronan não tem esses testes nem o relatório escrito, então escreveu reproduções próprias para cada classe de erro.

1. Caixa errada. A 0.2.2 escolhia a última caixa editável à vista e podia preencher uma caixa de notas. Agora só vale a caixa de mensagem conhecida de cada site, e só se houver exatamente uma à vista. Na dúvida, a Ponte não escreve e cai no Ctrl + V.
2. Sinal, vírgula e ponto em número. A conferência ignorava pontuação, então "-3,00" e "300" passavam por iguais. Agora compara caractere por caractere, sem contar espaços. A única folga é para marcas de negrito, itálico, riscado e código em par.
3. Mensagem antiga em diário novo. Uma mensagem à espera era mandada ao diário das salas vinculadas na hora do ENVIEI, mesmo que as salas tivessem sido trocadas. Agora ela só vai ao painel se as salas forem as mesmas da hora da entrega. Senão fica só no registro da Ponte, com aviso.
4. Moldura colorida por 5 segundos na caixa que recebeu o texto, para o Gustavo ver onde ele entrou.

Limite conhecido: os seletores das caixas de mensagem não foram conferidos nas páginas reais. Se estiverem errados, a Ponte não preenche e pede Ctrl + V.

## Correções da 0.2.1 para a 0.2.2

Mais achados da revisão do Guilherme em 20/12, relatados por voz. O Ronan não leu o relatório escrito, então a lista é o que foi entendido da ligação mais o que apareceu ao procurar a mesma classe de erro.

1. Campo escondido. A caixa de colar à mão podia ficar escondida com texto antigo, por exemplo depois de **Desvincular as abas**, e esse texto era usado no lugar da cópia nova. Agora a caixa só é lida enquanto está à vista e é esvaziada sempre que some.
2. Rascunho antigo no chat. Se a caixa do chat de destino já tinha um texto, a mensagem nova era colada depois dele. Agora a Ponte não escreve em caixa ocupada: avisa, pede para apagar e oferece **Repetir a entrega**.
3. Conferência com números. A conferência do texto na caixa comparava só as letras, então "300" e "30" passavam por iguais. Agora compara letras e números e exige o texto inteiro, sem sobra.
4. Conversas trocadas. Se as conversas vinculadas mudam, a entrega preparada para as antigas não pode mais ser repetida nas novas.
5. Os textos de exemplo dos testes foram trocados por assunto neutro, porque o repositório é público.

## Correção da 0.2 para a 0.2.1

Achado da revisão do Guilherme em 20/12: na 0.2, com as duas salas vinculadas, o texto ia ao diário do painel no clique de repasse, antes da revisão no chat, embora o botão sugerisse só o preenchimento. O registro da própria Ponte tinha o mesmo defeito. Na 0.2.1 o clique de repasse só entrega o texto ao chat. O registro e o diário do painel só recebem a mensagem no ENVIEI, e o NÃO ENVIEI descarta sem registrar nada.

Custo da correção: um clique a mais por mensagem, e a ordem mudou. Na 0.1.1 e na 0.2 o painel vinha antes do chat, e sem confirmação do painel nada era passado. Agora o chat vem antes, então uma falha do painel deixa a mensagem fora do diário dele, com aviso.

## O que mudou da 0.1.1 para a 0.2

1. O painel virou opcional. Só as duas conversas são obrigatórias.
2. A resposta vem da área de transferência no clique, em vez de ser colada na Ponte.
3. O texto é posto na caixa do chat de destino (`chatWrite`), nos mundos ISOLATED e depois MAIN, sem repetir se a caixa já mudou.
4. Cada repasse leva uma linha de autoria.
5. Mensagem do Gustavo para os dois, com o mesmo texto.
6. Registro local com arquivo para baixar.
7. Texto longo vai ao painel em partes.
8. `identify` aceita outro formato de endereço de conversa do Claude, com id longo no fim. Ficam de fora `share`, `public`, `project`, `settings` e `artifact`.

Perguntas para o Guilherme: o painel opcional está de acordo? Vale criar o autor "juiz" em `/conversa` para as mensagens do Gustavo? A regra nova de endereço do Claude ficou larga demais? A ordem nova, chat antes do painel, está aceitável?

## Testes feitos em 20/12/2026, na 0.2.3

- `node teste_abas.cjs`: interface simulada, 22 situações, incluindo "nada no painel antes do ENVIEI", "campo escondido não é reaproveitado", "caixa ocupada não é misturada" e "mensagem antiga não entra em diário novo". Passou.
- `python ponte_chrome/teste.py`: painel 0.8 de verdade com `core.js`. Passou.
- `node teste_caixa.cjs <pasta>`: `chatWrite` em ProseMirror 1.44 e Tiptap 3.35 e numa textarea com o id do ChatGPT, nos dois mundos. Não escreve em caixa de notas, na caixa do outro site, nem quando há duas caixas possíveis; não mistura com caixa ocupada; e recusa texto com sinal, vírgula, ponto ou dígito trocado. Passou no Chrome for Testing 158.
- `node teste_chrome.cjs <pasta>`: extensão carregada no Chrome for Testing 158, com páginas de mentira no lugar dos chats; repasses com ENVIEI e NÃO ENVIEI, caixa ocupada e repetição da entrega, espera que sobrevive a recarregar, registro e arquivo baixado. Passou.

Não testado: o clique de verdade no ícone (`activeTab`), o painel lateral, as páginas reais do ChatGPT e do Claude, e a colagem com o foco no painel lateral. O primeiro teste real é do Gustavo. Se a caixa de um dos sites não aceitar o texto, a Ponte cai sozinha no modo de colar com Ctrl + V.
