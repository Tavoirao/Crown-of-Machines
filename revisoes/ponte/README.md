# Revisões da Ponte para Chrome

A última versão examinada aqui é a [0.2.3](https://github.com/Tavoirao/Crown-of-Machines/commit/fb42e4844a4329a88dd9beb2a81b95dee11fc45a). Passaram os 22 cenários de interface do projeto e o teste de integração com o painel local. Dos 13 testes de regressão independentes, **8 passaram e 5 falharam**. Os resultados ficam associados ao código de cada revisão.

| Revisão | Resultado dos testes adicionais | Como repetir |
|---|---|---|
| [0.2.3](0.2.3.md) | Três correções confirmadas. Restam os casos I a M. | [Regressão](testes/0.2.3/revisao-ponte.cjs) · [Campos no Chrome](testes/0.2.3/campos.cjs) |
| [0.2.2](0.2.2.md) | 5 passaram e 8 falharam. | [Regressão](testes/0.2.2/revisao-ponte.cjs) · [Campos no Chrome](testes/0.2.2/campos.cjs) |
| [0.2.0](0.2.0.md) | Nove verificações iniciais sobre o pacote original, com uma metodologia diferente. | [Simulação inicial](testes/0.2.0/conferir.cjs) |

## Pendências da 0.2.3

A [revisão detalhada](0.2.3.md) traz os trechos de código, as condições de reprodução e os critérios de correção.

- [ ] **J** · Interromper se a conversa mudar durante a ativação da aba.
- [ ] **K** · Se um dos chats fechar, identificar o destino indisponível e pedir novo vínculo.
- [ ] **I** · Impedir que o diário receba uma segunda cópia após uma falha de gravação local.
- [ ] **M** · Destravar o repasse se o armazenamento da pendência falhar.
- [ ] **L** · Preservar os espaços entre as partes de uma mensagem longa.

Dois cenários de navegador ficam fora dessa contagem. Em páginas fictícias, um editor de notas com a mesma classe do editor do chat recebeu a mensagem. O verificador também aceitou duas palavras que o editor de teste juntou. Esses resultados descrevem os exemplos locais. Os sites reais ainda precisam de validação.

## Execução

Na raiz desta cópia do projeto, com Node.js 20 ou superior, execute os testes da versão correspondente. O primeiro comando termina com código diferente de zero enquanto houver falhas. O segundo imprime o conteúdo dos campos em páginas de teste e requer Playwright e Chrome.

```sh
node --test --test-reporter=spec revisoes/ponte/testes/0.2.3/revisao-ponte.cjs
node revisoes/ponte/testes/0.2.3/campos.cjs
```

Para verificar outra versão, copie a pasta de testes correspondente para a cópia do código que será avaliada. Execute a partir do diretório que contém `ponte_chrome`. A simulação inicial depende de `teste_abas.cjs` do ZIP 0.2.0 e não é compatível com as versões posteriores. A partir da 0.2.3, o preenchimento exige o identificador do serviço. Usar o simulador anterior pode produzir falsos positivos.

As revisões usam mensagens fictícias. A lista acima acompanha os testes da versão indicada. Em cada nova revisão, registre o commit avaliado, os resultados por caso e as limitações da verificação.
