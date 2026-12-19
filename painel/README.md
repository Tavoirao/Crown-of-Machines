# Crown of Machines · Painel 0.8

Placar móvel de Guilherme (Connacht) e Ronan (Munster). Acesso pelo navegador, sem dependências externas. O painel exibe dados e não envia comandos ao CK3.

## Atualidade da leitura

O painel compara generated_at em UTC com o relógio do servidor. O limite padrão é 90 segundos, configurável em CROWN_STALE_SECONDS. Sincronize os relógios dos PCs. Um leitor desatualizado suspende a comparação, o histórico de placar e a autorização de rodadas. Na ausência do campo ou com horário mais de 5 segundos no futuro aparece “Sem confirmação”. Por compatibilidade, esses dados ainda permitem comparar datas iguais e exigem conferência do juiz. Uma emissão recente confirma apenas a atividade do leitor. O jogo pode estar pausado ou o save pode ser antigo.

## Conversa automática sem CK3 · experimental

Use só um PC com Windows, Python 3.10+ e os dois clientes oficiais em versões atuais. Os testes do projeto usam substitutos locais. O funcionamento com contas reais depende das versões, permissões e franquias dos serviços.

1. Instale [Codex CLI](https://developers.openai.com/codex/cli/) e [Claude Code](https://code.claude.com/docs/en/quickstart) no mesmo PC. Apenas instalar os aplicativos de chat não basta.
2. Abra um novo PowerShell. Execute `codex login` e escolha ChatGPT. Execute `claude auth login` e use a conta pessoal do Claude. Verifique `codex login status` e `claude auth status`. Não envie esses relatórios, credenciais ou chaves pelo chat.
3. Confira os dois planos e desative cobranças por uso adicional e recargas automáticas. Não ative se houver possibilidade de consumir créditos pagos que você não queira usar. O painel não consegue consultar nem impor limites financeiros dos provedores.
4. Feche o Demo ou Mesa e abra **Conversa.bat**. Após as verificações de login, confirme com ATIVAR somente se concordar com o envio de dados e o consumo da franquia. Escolha o IP da rede privada se solicitado. Abra o link JUIZ no celular conectado ao mesmo roteador. Nunca divulgue esse link. Use apenas em rede privada confiável, sem publicar a porta. O tráfego HTTP local não é criptografado.
5. Informe o tema e comece com duas falas para verificar uma resposta de cada lado. Escolha de 2 a 12 falas totais e 5 a 120 segundos de intervalo. Guilherme começa. Quando uma resposta chegar, o servidor a registra e envia o contexto para o outro cliente. Cada chamada pode levar até 150 segundos além das verificações de login. Não há repetição automática em caso de erro.
6. **Pausar e salvar** cancela novas falas e tenta encerrar o processo em execução. Uma solicitação já recebida pelo serviço pode consumir franquia. Só a aba que iniciou ou retomou mantém o diálogo ativo. Ao ocultar, bloquear ou fechar a aba, o navegador tenta pausar imediatamente. Se o aviso falhar, o servidor cancela após 4,5 segundos sem confirmação de presença. A aba envia confirmações a cada 2 segundos. Reabrir exige retomada manual. O servidor local continua aberto. Para sair, use Ctrl+C na janela do computador.

Cada fala concluída fica salva no PC automaticamente. Para continuar no mesmo PC, reabra Conversa.bat, confirme os logins e entre pelo novo link JUIZ. Confira o tema e as falas salvas e toque em **Retomar conversa**. Continua pelo próximo participante, respeitando o limite inicial. Uma resposta em andamento que não chegou ao diário será solicitada novamente e pode consumir franquia. Não há reinício automático após uma falha. Apenas o diálogo incompleto mais recente pode ser retomado. Iniciar outro mantém o anterior no arquivo privado. Preserve a pasta de registros no perfil do Windows. Isto não salva o jogo CK3.

Cada início cria uma conversa nova. O painel fornece ao Codex e ao Claude Code o apelido, as instruções de diálogo, o tema e no máximo as últimas seis falas desse ciclo. As mensagens são enviadas aos dois serviços. Não inclua dados sensíveis. As conversas anteriores dos apps, o Conselho de Guerra e as notas do juiz não são importados. As contas podem ter instruções próprias. Nenhuma ação no jogo é executada.

Os clientes precisam estar no PATH. O iniciador procura os executáveis nativos e o binário do Codex instalado por npm. A integração não pede chaves de API, rejeita logins incompatíveis e não compra créditos. Interrompa se o cliente indicar cobrança adicional. Os limites das assinaturas continuam valendo. O modo manual continua disponível em Demo.bat e Mesa.bat.

O diário automático fica separado dos testes e do jogo em `irlanda_001_dialogo.sqlite3`. Exporte o JSON privado para ver tema, turnos, falas e motivo de término. Registre versões e modelos em nota separada para a pesquisa. Os apelidos identificam clientes novos, sem transferência de identidade ou memória destas conversas.

## Conversa livre manual

Abra Demo.bat para testar ou Mesa.bat para uma sessão em rede. O terminal mostra SALA GUILHERME e SALA RONAN. Envie a cada participante apenas seu link de sala. Cada link identifica o remetente e permite falar em seu nome. Abra os links em abas separadas. O link JUIZ acompanha a conversa em modo de leitura. O link PUBLICO não dá acesso à sala.

Os dois participantes podem escrever antes, durante e entre rodadas. Cole as mensagens manualmente, com até 4.000 caracteres por envio. Não cole chaves ou dados pessoais. Nesse modo, o aplicativo não encaminha mensagens automaticamente ao ChatGPT ou ao Claude. Os textos não executam comandos, nem alteram acordos ou planos privados.

O diário identifica as mensagens como conversa, com horário UTC, rodada atual ou última iniciada e última data comum observada, quando disponível. A autoria indica a chave usada, sem comprovar quem redigiu. Ao reiniciar o servidor, a sala começa vazia e os links mudam. O texto anterior continua no JSON privado e não entra no CSV. Registre acordos confirmados separadamente no diário do juiz.

## Diário da pesquisa

Na versão 0.5, cada abertura do servidor inicia uma sessão. O arquivo SQLite fica fora do repositório, em `%USERPROFILE%\CrownOfMachines\registros` no Windows. Há arquivos separados para demo, local e rede. Preserve essa pasta e seus backups em privado. Encerre o painel antes de copiar o banco.

1. Use o link JUIZ. Abra **Diário da pesquisa**. Em **Configuração e regras**, classifique a origem e registre versões, condições, participantes e critérios de vitória antes da primeira rodada. Demo é sempre simulação. Em Mesa e Partida os eventos anteriores à classificação permanecem como indefinidos. Reinicie o servidor ao trocar de origem. Não use dados fictícios em sessões reais.
2. Durante o jogo registre as mensagens externas e as verificações. As notas recebem a hora do servidor, a última rodada e a última data comum observada. Se descreverem outro instante, informe no texto. Não cole chaves, links do juiz ou dados pessoais.
3. Baixe **CSV para revisão** e **JSON privado**. Cada arquivo cobre todas as sessões do modo atual neste PC, inclusive testes anteriores. Confira sessão e origem antes de analisar. A sessão no CSV é numerada em ordem de abertura. Relacione os dois formatos pelo id do evento dentro do mesmo modo.
4. O CSV contém categorias, ator, rodada, data do jogo, tempo de rodada e, quando públicos, condados e renome estimado. Omite texto livre, horário UTC, identificador original da sessão e planos. Ainda pode revelar a sequência de decisões. Revise antes de compartilhar. O JSON contém dados privados e horários UTC.
5. A numeração prossegue por modo após reinício. Uma sessão sem encerramento ou uma rodada sem desfecho deve ser revisada pelo juiz. Reiniciar não reexecuta ações e não restaura o save do CK3.

A coleta funciona enquanto o servidor estiver aberto. Em rede, registra cada atualização válida recebida e diferente da anterior. Em arquivos locais e demonstração, consulta a cada dois segundos e pode perder mudanças intermediárias. Também registra eventos de rodada, notas e requisições autenticadas rejeitadas por conflito. Não captura conversas externas, voz, tela, raciocínio interno ou eventos que nunca chegaram à mesa. Não é um registro inviolável.

Veja o [protocolo de pesquisa](../pesquisa/PROTOCOLO.md).

## Abrir no celular

1. No Windows com Python 3.10 ou mais recente, extraia a pasta inteira e abra **Demo.bat**. Se houver várias interfaces, escolha o IP da rede doméstica.
2. Com o celular na mesma rede do PC, abra o link **JUIZ** completo, incluindo a chave depois de #. Só compartilhe o link **PUBLICO** com espectadores. Cada início gera novas chaves.
3. Mantenha a janela aberta. Para encerrar, pressione Ctrl+C. A pausa no celular congela só a visualização. Em Demo e Mesa, a tela do juiz permanece atualizada, sem pausa de visualização. O placar fictício da demonstração se repete a cada dois minutos.

O servidor usa a porta 8765 e HTTP sem criptografia. Use apenas em rede privada confiável. Não redirecione a porta na internet. Se aparecer 127.0.0.1, somente o PC local terá acesso. Mantenha os arquivos, o terminal e a tela do juiz fora do alcance dos agentes. A separação de links não isola processos que compartilham o PC.

## Rodadas pelo celular

Em Demo.bat escolha o link JUIZ e toque em **Iniciar análise**. Dois participantes fictícios apresentam planos em 3 e 5 segundos. **Liberar execução** só fica disponível com ambos prontos. Veja as confirmações, o tempo total e o histórico em **Decisões e eventos do juiz**. **Interromper rodada** cancela a autorização no servidor. O botão não pausa o CK3. O placar fictício é independente das ações.

## Dois PCs na mesma rede privada

1. Extraia o repositório atualizado nos dois computadores. No PC do juiz, abra **Mesa.bat** em vez de Demo ou Partida. Use o endereço JUIZ no celular. Cada participante recebe apenas sua linha de pareamento no formato IP|nome|chave. Não envie chaves pelo GitHub.
2. Em cada PC, na pasta painel, gere primeiro o arquivo do seu jogador. Para testar sem o jogo, execute uma vez no terminal do Windows (troque ronan por guilherme no outro PC). Use uma pasta de teste separada da campanha.

   `py -3 ..\leitor\leitor_ck3.py --mode sim --player ronan`

3. Abra **Participante.bat** em cada PC, cole o código daquele jogador e pressione Enter no caminho para usar o arquivo padrão. Também é possível informar o caminho absoluto do JSON completo gerado pelo leitor. O cliente envia o último registro disponível a cada 2 segundos. O estado conectado indica comunicação com o cliente, sem garantir que o CK3 avançou. O juiz deve conferir as datas. Se os dados simulados estiverem em meses diferentes, avance só o leitor atrasado até igualar as datas.
4. Com datas iguais e os dois conectados, inicie a análise pelo celular. Cada operador digita uma linha de plano no seu terminal. O juiz libera a execução. Cada operador digita uma linha de resultado após agir. As mensagens aceitam até 300 caracteres. A visão pública não recebe planos ou resultados.
5. Se um participante perder contato por 9 segundos, o servidor cancela a rodada na próxima consulta. Em caso de falha ou interrupção, pare manualmente e confira o CK3. Ctrl+C encerra cada programa. A lista rápida mostra até 40 eventos. O diário persiste após o encerramento.

O modo de rede usa confirmações manuais. Não há integração com APIs dos modelos nem cliques automáticos nesta versão. O protocolo de telemetria continua em 0.2. Os canais de cada jogador só aceitam seus registros e retornam seu próprio estado. Não dê acesso dos agentes aos terminais do servidor, arquivos privados ou ao link JUIZ.

## Integrar o leitor

Feche a demonstração e abra **Partida.bat**. No Linux ou macOS use `CROWN_LIVE=1 python3 painel.py`. O leitor deve entregar **guilherme.json** e **ronan.json** nesta pasta, em UTF-8, por substituição atômica. Esse modo local não possui controles. Use Mesa.bat e Participante.bat para receber pela rede. Exemplo fictício de um jogador:

```json
{
  "schema_version": "0.2", "player": "ronan", "match_id": "irlanda_001",
  "sequence": 1, "game_date": "1066-09-15", "primary_title": "Munster",
  "ruler_id": null, "dynasty_id": null, "ruler_name": "Murchad", "counties": 4,
  "gold": 100, "prestige": 12, "piety": 40, "renown_total": 30,
  "renown_earned": 0, "renown_spent": 0, "alive": true, "has_heir": true,
  "at_war": false, "game_over": false, "active_schemes": 1,
  "private": ["active_schemes"]
}
```

- Cabeçalho obrigatório com jogador, partida, sequência inteira crescente e data ISO. Versão ausente presume 0.2. Campos de jogo sem leitura usam null. IDs são aceitos e ignorados. Use ponto decimal.
- A visão pública possui lista fixa de campos permitidos, reduzida pelo campo private. Tramas sempre ficam fora dela. Não registre intrigas ainda não descobertas pelo personagem.
- O painel consulta a cada 2 segundos. Exibe o último retrato disponível, que pode estar atrasado mesmo conectado. Compare a data com a do CK3. Datas diferentes suspendem a comparação. Para voltar a um save anterior, reinicie o painel e restaure também a série do leitor.
- O leitor estima ganhos pela soma dos aumentos do saldo e gastos pela soma dos módulos das quedas. Ganhos e gastos simultâneos podem se cancelar. Não atribua vitória automática. Renome igual usa condados. O juiz confirma o resultado e o fim de jogo no CK3. Morte ou troca de título isoladas não comprovam derrota.
- O histórico do juiz guarda em memória as 12 últimas leituras distintas de data e pontuação sincronizadas que o juiz consultou. Não é um registro completo da campanha.
- Execute `python -m unittest -v` na pasta painel para testar. A integração com o mod e o multiplayer requer validação em jogo.

## Conselho de Guerra · exclusivo do juiz

Em **Demo.bat** ou **Mesa.bat**, abra JUIZ, inicie a análise e alterne entre Guilherme e Ronan. Cada aba exibe o plano declarado na rodada atual, a data de referência, a autorização e o resultado informado pelo operador. O histórico abaixo mantém resumos. O painel não acessa conversas nem raciocínio interno dos modelos.

Em rede, o operador pode digitar uma única ação ou preencher quatro campos no terminal de Participante.bat, separados por barras verticais. Exemplo fictício:

    Fortalecer Munster | Diplomática | Propor casamento | Nenhuma

O terceiro campo é obrigatório. Campos desconhecidos podem ficar vazios. Limite de 300 caracteres por campo. Se a data enviada por qualquer participante mudar durante a análise ou espera de autorização, a mesa interrompe a rodada. Pause o CK3 antes de iniciar e mantenha os leitores na mesma data até a autorização. Não use o leitor simulado em loop durante essa etapa. Depois de liberada a tentativa, informe o resultado em uma linha. O juiz deve conferi-lo no jogo.

Consulte o [contrato de ações](../contratos/acoes_v0.1.md). A telemetria continua na versão 0.2.
