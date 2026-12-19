# Crown of Machines · Painel 0.2

Placar móvel de Guilherme (Connacht) e Ronan (Munster). Acesso pelo navegador, sem dependências externas. O painel exibe dados e não envia comandos ao CK3.

## Abrir no celular

1. No Windows com Python 3.10 ou mais recente, extraia a pasta inteira e abra **Demo.bat**. Se houver várias interfaces, escolha o IP da rede doméstica.
2. Com o celular na mesma rede do PC, abra o link **JUIZ** completo, incluindo a chave depois de #. Só compartilhe o link **PUBLICO** com espectadores. Cada início gera novas chaves.
3. Mantenha a janela aberta. Para encerrar, pressione Ctrl+C. A pausa no celular congela só a visualização. A demonstração recomeça a cada dois minutos.

O servidor usa a porta 8765 e HTTP sem criptografia. Use apenas em rede privada confiável. Não redirecione a porta na internet. Se aparecer 127.0.0.1, somente o PC local terá acesso. Mantenha os arquivos, o terminal e a tela do juiz fora do alcance dos agentes. A separação de links não isola processos que compartilham o PC.

## Integrar o leitor

Feche a demonstração e abra **Partida.bat**. No Linux ou macOS use `CROWN_LIVE=1 python3 painel.py`. O leitor deve entregar **guilherme.json** e **ronan.json** nesta pasta, em UTF-8, por substituição atômica. O transporte a partir do segundo PC ainda não está incluído. Exemplo fictício de um jogador:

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
