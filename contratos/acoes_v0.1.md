# Ações v0.1 · Conselho de Guerra

Uma proposta por participante por rodada. A proposta é independente da telemetria v0.2. O servidor não executa comandos no jogo.

O cliente envia por POST em /agente com sua chave X-Viewer o registro completo em telemetry e os campos abaixo no mesmo objeto. O exemplo mostra apenas os campos adicionais.

```json
{
  "number": 1,
  "action": "pronto",
  "text": "Propor casamento à casa de Leinster",
  "plan": {
    "objective": "Fortalecer Munster",
    "stance": "Diplomática",
    "scheme": "Nenhuma",
    "category": "Diplomacia",
    "target_id": null
  }
}
```

text é obrigatório e vira a ação proposta. plan é opcional e restrito às cinco chaves indicadas. Cada campo aceita texto de até 300 caracteres ou null. O servidor deriva player da chave e round_id da rodada ativa. A data inicial compartilhada é game_date. A autorização conjunta pelo juiz muda proposed para authorized. O jogador envia action igual a feito, com o resultado declarado em text e o mesmo number. O estado vira reported mesmo se a tentativa falhou. Uma interrupção cancela ações pendentes com cancelled e mantém resultados já relatados.

O juiz recebe em /placar o objeto round.council indexado por jogador. Exemplo de proposta aceita:

```json
{
  "schema_version": "0.1",
  "round_id": 1,
  "game_date": "1066-09-15",
  "player": "ronan",
  "priority": 1,
  "category": "Diplomacia",
  "action": "Propor casamento à casa de Leinster",
  "target_id": null,
  "objective": "Fortalecer Munster",
  "stance": "Diplomática",
  "scheme": "Nenhuma",
  "requires_confirmation": true,
  "status": "proposed",
  "result": null
}
```

O placar público omite round. Cada cliente recebe apenas seu número de rodada e estado. A próxima rodada limpa o conselho. Não há persistência em disco. Use somente em rede privada confiável, pois a conexão HTTP local não é criptografada.
