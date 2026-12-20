// Simula a interface da Ponte 0.2.13. Não abre o Chrome nem os chats.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const session={},local={},tabs={}
let updated=()=>{},removed=()=>{},replaced=()=>{}
let changed=()=>{},blocked=false,mute=false,heard=async()=>{}
function bind(key,href,doc='doc'){
  const u=new URL(href)
  session[key]={windowId:1,id:key,path:u.pathname,origin:u.origin,doc:u.hash?doc:null}
  tabs[key]={windowId:1,url:href}
}
bind('gpt','https://chatgpt.com/c/1');bind('claude','https://claude.ai/chat/2')
let clip='',room=true,fits=()=>({ok:true,changed:true,how:'colar'})
const posts=[],writes=[],opened=[],aims=[],disarms=[],probes=[]
// O que a página responde quando o painel reaberto pergunta pela vigia (chatSeen).
let sight=()=>({on:true})
let armed='armada'
const chrome={
  runtime:{onMessage:{addListener(listener){heard=listener}}},
  storage:{onChanged:{addListener(listener){changed=listener}},
    session:{get:async()=>session,clear:async()=>{for(const key in session) delete session[key]}},
    local:{get:async()=>structuredClone(local),set:async value=>{Object.assign(local,structuredClone(value))},remove:async keys=>{for(const key of [].concat(keys)) delete local[key]}}},
  windows:{getCurrent:async()=>({id:1})},
  tabs:{onRemoved:{addListener(listener){removed=listener}},onReplaced:{addListener(listener){replaced=listener}},onUpdated:{addListener(listener){updated=listener}},get:async id=>tabs[id],update:async id=>{opened.push(id);return {active:true}}},
  scripting:{executeScript:async({target,func,args,world})=>{
    // Tudo o que mexe na página do chat roda no contexto da extensão, nunca no da página.
    if(func.name!=='localRoom') assert.equal(world,'ISOLATED',func.name)
    if(func.name==='localRoom'){posts.push(args[2]);return [{result:room?args[1]:null}]}
    if(func.name==='chatAim'){aims.push({tab:target.tabId,token:args[2]});return [{result:armed}]}
    // Com "!" quando a chamada também apaga a caixa escolhida naquela aba.
    if(func.name==='chatDisarm'){disarms.push(target.tabId+(args[0]?'!':''));return [{result:true}]}
    if(func.name==='chatSeen'){probes.push({tab:target.tabId,vez:args[0]});return [{result:sight(target.tabId,args[0])}]}
    assert.equal(func.name,'chatWrite')
    assert.equal(args[1],target.tabId)
    writes.push({tab:target.tabId,world,text:args[0]})
    return [{result:fits(world,target.tabId)}]}}}
const navigator={clipboard:{readText:async()=>{if(blocked) throw Error('sem permissão');return clip},writeText:async text=>{if(mute) throw Error('sem permissão');clip=text}}}
const tick=()=>new Promise(done=>setTimeout(done,10))
// O prazo de 10 minutos do painel não corre de verdade no teste: fica guardado aqui para ser disparado à mão.
const deadlines=[],beats=[]
// A batida de 1 segundo do painel também não corre sozinha: cada uma fica guardada para o teste dar na hora que quiser.
// Os limites de espera de uma resposta (1,5 a 2 segundos) não são agendados: no teste as respostas são imediatas.
const timer=(run,ms,...rest)=>ms>=5000?(deadlines.push(run),{unref(){}}):ms===1000?(beats.push(run),{unref(){}}):ms>=900?{unref(){}}:setTimeout(run,ms,...rest)
// Abre a Ponte do zero, como quando o painel lateral é aberto.
async function boot(){
  const elements={}
  const el=id=>elements[id]??={style:{},value:'',checked:id==='fill',textContent:'',classList:{toggle(){}},select(){},replaceChildren(){}}
  const document={getElementById:el,createElement:()=>({append(){},click(){},style:{}}),createDocumentFragment:()=>({append(){}})}
  const ctx=vm.createContext({chrome,document,navigator,URL,Blob,setTimeout:timer,Date,structuredClone})
  for(const path of ['core.js','ponte.js']) vm.runInContext(fs.readFileSync(path,'utf8'),ctx)
  await tick();await ctx.check()
  return {el,ctx}
}
let el,ctx
const status=()=>el('status').textContent
const shown=id=>el(id).style.display==='block'
const log=()=>local.log||[]
// O que a Ponte guardou das caixas, sem o prazo de cada vigia (que é um horário).
const eye=()=>{const kept=structuredClone(local.olho);for(const item of Object.values(kept?.vigias||{})){assert.equal(typeof item.ate,'number');delete item.ate};return kept}

async function test(){
  ({el,ctx}=await boot())
  // 1. O clique de repasse só entrega ao chat. Nada vai ao registro antes do ENVIEI.
  const first='Ronan, aqui vai a minha resposta com várias palavras.'
  clip=first
  await el('g2r').onclick()
  assert.deepEqual(writes.map(w=>w.tab),['claude'])
  assert.ok(writes[0].text.startsWith('[Ponte · Guilherme (ChatGPT) para Ronan (Claude) · repassado pelo Gustavo]\n\nRonan, aqui'))
  assert.deepEqual(opened,['claude'])
  assert.deepEqual(log(),[]);assert.equal(posts.length,0)
  assert.ok(shown('yes')&&shown('no'));assert.equal(el('g2r').disabled,true);assert.equal(local.pending.texto,first)
  assert.match(status(),/caixa do Ronan.*ENVIEI/)
  // 2. Enquanto uma mensagem espera confirmação, outro repasse é recusado.
  clip='Outra coisa copiada no meio do caminho, com várias palavras.'
  await el('r2g').onclick()
  assert.equal(writes.length,1);assert.match(status(),/Antes, diga/)
  // 3. ENVIEI registra na Ponte e libera os botões.
  await el('yes').onclick()
  assert.deepEqual(log().map(m=>[m.de,m.para,m.painel,m.texto]),[['guilherme','ronan',false,first]])
  assert.ok(!shown('yes')&&!shown('no'));assert.equal(local.pending,undefined);assert.equal(el('g2r').disabled,false)
  assert.match(status(),/Registrada na Ponte/)
  // 4. O mesmo texto de novo é recusado, nos dois sentidos.
  clip=first
  await el('g2r').onclick();await el('r2g').onclick()
  assert.equal(writes.length,1);assert.match(status(),/já foi passado/)
  // 5. NÃO ENVIEI descarta: nada no registro, e o mesmo texto pode ser passado de novo depois.
  clip='Texto que o Gustavo vai desistir de enviar agora.'
  await el('r2g').onclick()
  assert.equal(writes[1].tab,'gpt')
  await el('no').onclick()
  assert.equal(log().length,1);assert.match(status(),/Descartada/);assert.ok(!shown('yes'))
  await el('r2g').onclick();await el('yes').onclick()
  assert.equal(writes.length,3);assert.equal(log().length,2)
  // 6. Texto que não parece resposta (uma senha copiada, por exemplo) pede um segundo clique.
  clip='Abc123xyz'
  await el('g2r').onclick()
  assert.equal(writes.length,3);assert.match(status(),/não parece uma resposta/);assert.ok(!shown('yes'))
  await el('g2r').onclick();await el('yes').onclick()
  assert.equal(writes.length,4);assert.equal(log().length,3)
  // 7. A caixa não aceitou: uma tentativa só, no contexto da extensão. Depois copia o texto pronto e oferece repetir a entrega.
  fits=()=>({ok:false,changed:false,how:'colar'})
  clip='Segunda resposta do Ronan, também com várias palavras.'
  await el('r2g').onclick()
  assert.deepEqual(writes.slice(4).map(w=>w.world),['ISOLATED'])
  assert.ok(clip.startsWith('[Ponte · Ronan'));assert.match(status(),/Ctrl \+ V.*ENVIEI/);assert.ok(shown('again'));assert.equal(log().length,3)
  fits=()=>({ok:true,changed:true,how:'colar'})
  await el('again').onclick()
  assert.equal(writes.length,6);assert.ok(!shown('again'));assert.equal(log().length,3)
  await el('yes').onclick()
  assert.equal(log().length,4)
  // 8. Texto que a própria Ponte montou não volta como resposta.
  await el('g2r').onclick()
  assert.equal(writes.length,6);assert.match(status(),/já foi passado/)
  // 9. A caixa mudou mas o texto não foi conferido: avisa e não tenta de novo, para não duplicar.
  fits=()=>({ok:false,changed:true,how:'colar'})
  clip='Terceira resposta, agora do Guilherme, com várias palavras.'
  await el('g2r').onclick()
  assert.equal(writes.length,7);assert.match(status(),/não consegui conferir/);assert.ok(!shown('again'))
  await el('yes').onclick()
  fits=()=>({ok:true,changed:true,how:'colar'})
  // 10. Com as duas salas vinculadas, o diário do painel só recebe no ENVIEI. Texto longo vai em partes.
  bind('guilherme','http://localhost:8765/#sala/'+'x'.repeat(27));bind('ronan','http://localhost:8765/#sala/'+'y'.repeat(27))
  await ctx.check()
  const long=('Frase comprida para encher o diário do painel. '.repeat(40)+'\n').repeat(5).trim()
  assert.ok(long.length>8000)
  clip=long
  await el('r2g').onclick()
  assert.equal(writes.length,8);assert.equal(posts.length,0)
  await el('yes').onclick()
  assert.ok(posts.length>=3);assert.ok(posts.every(part=>part.length<=4000&&part.startsWith('[parte ')))
  assert.equal(posts.map(part=>part.replace(/^\[parte \d+ de \d+\]\n/,'')).join(' ').replace(/\s+/g,' '),long.replace(/\s+/g,' '))
  assert.equal(log().at(-1).painel,true);assert.equal(log().at(-1).texto,long);assert.match(status(),/diário do painel/)
  // 11. NÃO ENVIEI com as salas vinculadas: nada chega ao painel.
  let seen=posts.length,size=log().length
  clip='Mensagem que não vai ser enviada, com as salas ligadas.'
  await el('g2r').onclick();await el('no').onclick()
  assert.equal(posts.length,seen);assert.equal(log().length,size)
  // 12. Painel sem confirmação na hora do ENVIEI: a mensagem fica só na Ponte e o aviso diz isso.
  room=false
  clip='Quarta resposta, que o painel não vai confirmar agora.'
  await el('g2r').onclick();await el('yes').onclick()
  assert.equal(log().length,size+1);assert.equal(log().at(-1).painel,false);assert.match(status(),/painel não confirmou/)
  room=true
  // 13. Gustavo para os dois: registra só no ENVIEI NOS DOIS. NÃO ENVIEI devolve o texto à caixa dele.
  const mine='Oi, os dois. Mesma pergunta para cada um.'
  el('mine').value=mine
  opened.length=0;seen=writes.length;size=log().length
  await el('both').onclick()
  assert.deepEqual(writes.slice(seen).map(w=>w.tab),['claude','gpt'])
  assert.equal(writes[seen].text,writes[seen+1].text);assert.ok(writes[seen].text.startsWith('[Ponte · Gustavo para os dois'))
  assert.deepEqual(opened,['claude','gpt']);assert.equal(el('mine').value,'');assert.equal(log().length,size)
  assert.equal(el('yes').textContent,'ENVIEI NOS DOIS. Registrar')
  await el('other').onclick()
  assert.equal(opened.at(-1),'claude')
  await el('no').onclick()
  assert.equal(el('mine').value,mine);assert.equal(log().length,size)
  await el('both').onclick();await el('yes').onclick()
  assert.deepEqual([log().at(-1).de,log().at(-1).para,log().at(-1).painel],['gustavo','os dois',false])
  // 14. Opção desligada: não mexe na caixa, só copia o texto pronto.
  el('fill').checked=false
  seen=writes.length
  clip='Quinta resposta, com a opção de preencher desligada.'
  await el('r2g').onclick()
  assert.equal(writes.length,seen);assert.ok(clip.startsWith('[Ponte · Ronan'));assert.match(status(),/Está copiado.*ENVIEI/)
  await el('yes').onclick()
  el('fill').checked=true
  // 15. A espera sobrevive a fechar e abrir o painel lateral.
  clip='Sexta resposta, que fica esperando enquanto o painel lateral fecha.'
  size=log().length
  await el('g2r').onclick();
  ({el,ctx}=await boot())
  assert.ok(shown('yes'));assert.equal(el('g2r').disabled,true);assert.match(status(),/sem confirmar, de Guilherme/)
  await el('yes').onclick()
  assert.equal(log().length,size+1);assert.equal(log().at(-1).texto,clip)
  // 16. Campo de colar à mão: um texto antigo que ficou escondido não pode ser usado depois de vincular de novo.
  blocked=true
  clip='Texto novo copiado, com 30 de DPS no fim.'
  await el('g2r').onclick()
  assert.ok(shown('paste'));assert.match(status(),/Não consegui ler/)
  el('paste').value='Texto antigo colado à mão, com 300 de DPS no fim.'
  await el('reset').onclick()
  assert.equal(el('paste').value,'');assert.ok(!shown('paste'))
  bind('gpt','https://chatgpt.com/c/9');bind('claude','https://claude.ai/chat/9')
  await ctx.check()
  blocked=false
  seen=writes.length
  await el('g2r').onclick()
  assert.equal(writes.length,seen+1);assert.ok(writes.at(-1).text.endsWith(clip));assert.ok(!writes.at(-1).text.includes('300'))
  await el('yes').onclick()
  assert.equal(log().at(-1).texto,clip)
  // Mesmo sem desvincular: o campo escondido nunca é lido, e some limpo no ENVIEI.
  el('paste').value='Resto esquecido no campo escondido, com 300.'
  clip='Outra cópia nova, agora com 30 e nada mais.'
  await el('r2g').onclick()
  assert.ok(writes.at(-1).text.endsWith(clip))
  await el('yes').onclick()
  assert.equal(log().at(-1).texto,clip);assert.equal(el('paste').value,'')
  // 17. A caixa do destino já tem um texto: a Ponte não mistura, pede para apagar e deixa repetir a entrega.
  fits=()=>({ok:false,changed:false,how:'ocupada'})
  clip='Resposta nova que não pode ser misturada com um rascunho antigo.'
  seen=writes.length
  await el('g2r').onclick()
  assert.equal(writes.length,seen+1)
  assert.match(status(),/já tem um texto/);assert.doesNotMatch(status(),/Depois de enviar/);assert.ok(shown('again'))
  // 18. Se as conversas vinculadas mudarem, a entrega preparada para as antigas não pode ser repetida nas novas.
  changed({claude:{newValue:{}}},'session');await tick()
  assert.ok(!shown('again'));assert.match(status(),/conversas vinculadas mudaram/)
  fits=()=>({ok:true,changed:true,how:'colar'})
  seen=writes.length
  await el('again').onclick()
  assert.equal(writes.length,seen)
  await el('no').onclick()
  // 19. Salas do painel trocadas com uma mensagem à espera: a mensagem antiga não entra no diário novo.
  bind('guilherme','http://localhost:8765/#sala/'+'x'.repeat(27));bind('ronan','http://localhost:8765/#sala/'+'y'.repeat(27))
  await ctx.check()
  clip='Mensagem entregue com as salas antigas ainda vinculadas.'
  await el('g2r').onclick()
  bind('guilherme','http://localhost:8765/#sala/'+'v'.repeat(27),'doc2');bind('ronan','http://localhost:8765/#sala/'+'w'.repeat(27),'doc3')
  await ctx.check()
  changed({guilherme:{newValue:{}},ronan:{newValue:{}}},'session');await tick()
  assert.match(status(),/salas do painel mudaram/)
  seen=posts.length;size=log().length
  await el('yes').onclick()
  assert.equal(posts.length,seen);assert.equal(log().length,size+1);assert.equal(log().at(-1).painel,false)
  assert.match(status(),/salas do painel não são as mesmas/)
  assert.deepEqual(Object.keys(log().at(-1)).sort(),['de','painel','para','t','texto'])
  // 20. Painel ligado só depois da entrega: também não recebe a mensagem que já estava à espera.
  await el('reset').onclick()
  bind('gpt','https://chatgpt.com/c/9');bind('claude','https://claude.ai/chat/9')
  await ctx.check()
  clip='Mensagem entregue sem painel e confirmada depois de ligar o painel.'
  await el('r2g').onclick()
  bind('guilherme','http://localhost:8765/#sala/'+'x'.repeat(27),'doc4');bind('ronan','http://localhost:8765/#sala/'+'y'.repeat(27),'doc5')
  await ctx.check()
  seen=posts.length
  await el('yes').onclick()
  assert.equal(posts.length,seen);assert.equal(log().at(-1).painel,false)
  // Com as mesmas salas da entrega até o ENVIEI, o diário recebe normalmente.
  clip='Mensagem entregue e confirmada com as mesmas salas.'
  await el('g2r').onclick();await el('yes').onclick()
  assert.equal(posts.length,seen+1);assert.equal(log().at(-1).painel,true)
  // 21. Ainda não há caixa mostrada nesta conversa: a Ponte não escreve e pede o clique.
  // O clique só vale para o pedido que está esperando, daquela aba e daquela pendência.
  const tell=async(what,tab,token,why)=>{let answer;await heard({ponte:what,pedido:token,motivo:why},{tab:{id:tab}},value=>{answer=value});return answer?.ok===true}
  const none={ok:false,changed:false,how:'sem caixa'},fine={ok:true,changed:true,how:'colar'}
  fits=()=>none
  clip='Resposta que só entra depois de o Gustavo mostrar a caixa.'
  seen=writes.length;aims.length=0
  await el('g2r').onclick()
  assert.equal(writes.length,seen+1);assert.deepEqual(aims.map(a=>a.tab),['claude'])
  assert.match(status(),/clique uma vez dentro da caixa de mensagem do Ronan, em até 1 minuto.*Repetir a entrega/);assert.doesNotMatch(status(),/Depois de enviar/)
  assert.ok(shown('again'))
  let token=aims[0].token
  assert.equal(await tell('clique','gpt',token),false)
  assert.equal(await tell('clique','claude','outro-pedido'),false)
  assert.equal(await tell('clique','claude',token),true)
  fits=()=>fine
  await tell('caixa','claude',token)
  assert.equal(writes.length,seen+2);assert.match(status(),/caixa do Ronan.*ENVIEI/);assert.ok(!shown('again'))
  assert.equal(await tell('clique','claude',token),false)
  await el('yes').onclick()
  // 22. Casos da revisão da 0.2.4: depois de NÃO ENVIEI o pedido de clique é cancelado na página, e um clique atrasado não vale.
  fits=()=>none
  clip='Resposta que o Gustavo vai descartar antes de mostrar a caixa.'
  aims.length=0;disarms.length=0
  await el('g2r').onclick()
  token=aims[0].token
  await el('no').onclick()
  assert.deepEqual(disarms,['claude','claude!'])
  assert.equal(await tell('clique','claude',token),false)
  seen=writes.length
  await tell('caixa','claude',token)
  assert.equal(writes.length,seen)
  // ENVIEI também encerra o pedido que estava esperando.
  clip='Resposta que o Gustavo colou à mão e confirmou sem mostrar a caixa.'
  aims.length=0;disarms.length=0
  await el('g2r').onclick()
  token=aims[0].token
  await el('yes').onclick()
  assert.deepEqual(disarms,['claude']);assert.equal(await tell('clique','claude',token),false)
  // Desvincular também cancela o pedido que estava esperando.
  clip='Outra resposta, com o pedido de clique ainda esperando ao desvincular.'
  aims.length=0;disarms.length=0
  await el('g2r').onclick()
  token=aims[0].token
  await el('reset').onclick()
  assert.deepEqual(disarms,['claude']);assert.equal(await tell('clique','claude',token),false)
  await el('no').onclick()
  bind('gpt','https://chatgpt.com/c/9');bind('claude','https://claude.ai/chat/9')
  bind('guilherme','http://localhost:8765/#sala/'+'x'.repeat(27),'doc4');bind('ronan','http://localhost:8765/#sala/'+'y'.repeat(27),'doc5')
  await ctx.check()
  // 23. O pedido acaba sem clique. A página avisa, a Ponte troca o recado, e um clique atrasado não vale.
  clip='Resposta com o pedido de clique que venceu pelo tempo.'
  aims.length=0
  await el('g2r').onclick()
  token=aims[0].token
  await tell('fim','claude','outro-pedido','tempo')
  assert.match(status(),/clique uma vez dentro da caixa/)
  await tell('fim','claude',token,'tempo')
  assert.match(status(),/O tempo do clique passou. Clique em “Repetir a entrega ao Ronan”/);assert.ok(shown('again'))
  assert.equal(await tell('clique','claude',token),false)
  // Repetir a entrega faz um pedido novo, com outro código.
  aims.length=0
  await el('again').onclick()
  assert.equal(aims.length,1);assert.notEqual(aims[0].token,token)
  token=aims[0].token
  await tell('fim','claude',token,'conversa')
  assert.match(status(),/A aba do Ronan mudou ou fechou/)
  assert.equal(await tell('clique','claude',token),false)
  // Se a página não armar o pedido (a conversa já mudou), a Ponte não fica esperando clique nenhum.
  armed='perdida';aims.length=0
  await el('again').onclick()
  assert.match(status(),/A aba do Ronan mudou ou fechou/)
  assert.equal(await tell('clique','claude',aims[0].token),false)
  armed='armada'
  // A página que esperava o clique carrega de novo, ou a aba fecha: o pedido acaba e a Ponte troca o recado.
  aims.length=0
  await el('again').onclick()
  token=aims[0].token
  updated('gpt',{status:'loading'})
  assert.match(status(),/clique uma vez dentro da caixa/)
  updated('claude',{status:'loading'})
  await tick()
  assert.match(status(),/A página do Ronan carregou de novo. Clique em “Repetir a entrega ao Ronan”/)
  assert.equal(await tell('clique','claude',token),false)
  aims.length=0
  await el('again').onclick()
  token=aims[0].token
  removed('claude')
  await tick()
  assert.match(status(),/A aba do Ronan mudou ou fechou/)
  assert.equal(await tell('clique','claude',token),false)
  await el('no').onclick()
  // 24. Para os dois, com a caixa do Ronan ainda por apontar. O Guilherme recebe na hora.
  // A aba do Ronan não fica na frente, então o pedido de clique dela é cancelado e só recomeça em "Ir para o chat do Ronan".
  el('mine').value='Mensagem para os dois, com um chat ainda sem caixa apontada.'
  fits=(world,tab)=>tab==='claude'?{ok:false,changed:false,how:'sem caixa'}:fine
  seen=writes.length;aims.length=0;disarms.length=0
  await el('both').onclick()
  assert.deepEqual(writes.slice(seen).map(w=>w.tab),['claude','gpt']);assert.deepEqual(aims.map(a=>a.tab),['claude']);assert.deepEqual(disarms,['claude'])
  assert.match(status(),/Guilherme: já está na caixa.*Ronan: eu peço para você mostrar a caixa quando chegar lá.*Ir para o chat do Ronan/)
  assert.equal(await tell('clique','claude',aims[0].token),false)
  aims.length=0
  await el('other').onclick()
  assert.equal(opened.at(-1),'claude');assert.deepEqual(aims.map(a=>a.tab),['claude']);assert.ok(!shown('other'))
  assert.match(status(),/clique uma vez dentro da caixa de mensagem do Ronan, em até 1 minuto.*ENVIEI NOS DOIS/);assert.doesNotMatch(status(),/Repetir a entrega/)
  fits=()=>fine
  token=aims[0].token
  assert.equal(await tell('clique','claude',token),true)
  await tell('caixa','claude',token)
  assert.deepEqual(writes.slice(seen).map(w=>w.tab),['claude','gpt','claude','claude']);assert.match(status(),/Agora o texto está na caixa do Ronan/)
  await el('yes').onclick()
  assert.equal(log().at(-1).de,'gustavo')
  // 25. Para os dois, com a caixa do Guilherme por apontar: a aba dele fica na frente, então o pedido vale na hora.
  // Se o tempo passar, o texto aparece na caixa de baixo para copiar e colar à mão.
  const twice='Segunda mensagem para os dois, agora com a caixa do Guilherme por apontar.'
  el('mine').value=twice
  fits=(world,tab)=>tab==='gpt'?{ok:false,changed:false,how:'sem caixa'}:fine
  aims.length=0;disarms.length=0
  await el('both').onclick()
  assert.deepEqual(aims.map(a=>a.tab),['gpt']);assert.deepEqual(disarms,[])
  assert.match(status(),/Guilherme: clique uma vez dentro da caixa de mensagem dele, em até 1 minuto.*Ronan: já está na caixa/)
  token=aims[0].token
  el('manual').value='';el('manual').style.display='none'
  await tell('fim','gpt',token,'tempo')
  assert.match(status(),/O tempo do clique passou. Copie o texto de baixo.*Guilherme.*ENVIEI NOS DOIS/);assert.ok(shown('manual'));assert.ok(el('manual').value.endsWith(twice))
  assert.equal(await tell('clique','gpt',token),false)
  await el('yes').onclick()
  // 26. NÃO ENVIEI com a caixa já escolhida: a escolha do chat de destino é apagada, e só a dele. ENVIEI mantém a escolha.
  fits=()=>fine
  clip='Resposta entregue na caixa já escolhida, que o Gustavo vai descartar.'
  disarms.length=0
  await el('g2r').onclick()
  assert.match(status(),/caixa do Ronan.*ENVIEI/)
  await el('no').onclick()
  assert.deepEqual(disarms,['claude!'])
  clip='Resposta do Ronan entregue na caixa do Guilherme e descartada.'
  disarms.length=0
  await el('r2g').onclick()
  await el('no').onclick()
  assert.deepEqual(disarms,['gpt!'])
  el('mine').value='Mensagem para os dois que o Gustavo vai descartar.'
  disarms.length=0
  await el('both').onclick()
  await el('no').onclick()
  assert.deepEqual(disarms,['gpt!','claude!'])
  clip='Resposta entregue na caixa já escolhida e confirmada com ENVIEI.'
  disarms.length=0
  await el('g2r').onclick()
  await el('yes').onclick()
  assert.deepEqual(disarms,[])
  // 27. Conversa nova, ainda sem endereço próprio, não pode ser vinculada. O vínculo só existe no endereço definitivo.
  for(const address of ['https://claude.ai/new','https://claude.ai/','https://chatgpt.com/','https://chatgpt.com/?model=x','https://claude.ai/recents'])
    assert.equal(ctx.identify(address),undefined,address)
  assert.equal(ctx.identify('https://claude.ai/chat/0f6c1c0e-7f1b-4e0e-9a55-2f1a6b2f8c11'),'claude')
  assert.equal(ctx.identify('https://chatgpt.com/c/6b27e69f-1b30-83ac-8f6c-04f515c4e64f'),'gpt')
  // 28. Caso da revisão da 0.2.7: a página trocou a caixa durante a escrita. A Ponte não diz que deu certo,
  // não oferece repetir a entrega e deixa o texto copiado para o Gustavo conferir e colar à mão.
  const gone={ok:false,changed:true,how:'trocada'}
  fits=()=>gone
  clip='Resposta escrita numa caixa que a página trocou na mesma hora.'
  seen=writes.length;aims.length=0
  await el('g2r').onclick()
  assert.equal(writes.length,seen+1);assert.equal(aims.length,0)
  assert.match(status(),/A página trocou a caixa do Ronan.*Olhe a caixa dele.*Ctrl \+ V.*ENVIEI/);assert.doesNotMatch(status(),/Pronto|O texto está na caixa/)
  assert.ok(!shown('again'));assert.ok(!shown('manual'));assert.ok(clip.startsWith('[Ponte · Guilherme (ChatGPT) para Ronan'));assert.ok(shown('yes')&&shown('no'))
  await el('no').onclick()
  // Se nem copiar deu, o texto aparece na caixa de baixo.
  clip='Outra resposta, numa caixa trocada, com a cópia bloqueada.'
  mute=true
  await el('g2r').onclick()
  assert.match(status(),/A página trocou a caixa do Ronan.*copie o texto de baixo e cole lá/);assert.ok(shown('manual'));assert.ok(el('manual').value.endsWith('com a cópia bloqueada.'))
  mute=false
  await el('no').onclick()
  // Para os dois, com a caixa do Ronan trocada na escrita.
  el('mine').value='Mensagem para os dois, com a caixa de um deles trocada na escrita.'
  fits=(world,tab)=>tab==='claude'?gone:fine
  await el('both').onclick()
  assert.match(status(),/Guilherme: já está na caixa.*Ronan: a página trocou a caixa na hora da escrita.*cole com Ctrl \+ V/);assert.ok(clip.startsWith('[Ponte · Gustavo para os dois'))
  await el('no').onclick()
  fits=()=>fine
  // 29. Casos da revisão da 0.2.8: depois do "Pronto", a página avisa que a caixa mudou.
  // A Ponte troca o recado, não escreve de novo, não registra nada e deixa a decisão com o Gustavo.
  const told=(tab,vez,motivo,tocou)=>heard({ponte:'mudou',vez,motivo,tocou},{tab:{id:tab}},()=>{})
  fits=()=>({...fine,vez:'v1'})
  clip='Resposta conferida, numa caixa que vai mudar depois.'
  seen=writes.length
  await el('g2r').onclick()
  assert.match(status(),/Pronto\./)
  await told('gpt','v1','vazia',false)
  await told('claude','outra-vigia','vazia',false)
  assert.match(status(),/Pronto\./)
  await told('claude','v1','vazia',false)
  assert.match(status(),/Atenção: a caixa do Ronan ficou vazia depois que eu escrevi, sem toque registrado na página.*NÃO ENVIEI/);assert.doesNotMatch(status(),/Pronto\.|O texto está na caixa/)
  assert.equal(writes.length,seen+1);assert.equal(local.pending.texto,clip);assert.ok(shown('yes')&&shown('no'))
  // Um aviso só por vigia.
  el('status').textContent='recado de teste'
  await told('claude','v1','outro',false)
  assert.equal(status(),'recado de teste')
  await el('no').onclick()
  // Com um toque de verdade dele na página, o recado sai sem alarme e muda conforme o que foi visto.
  for(const [why,pattern] of [['vazia',/A caixa do Ronan ficou vazia depois que eu escrevi\. Se você enviou, clique em ENVIEI/],
    ['outro',/A caixa do Ronan ficou com um texto diferente do que eu pus depois que eu escrevi\. Se foi você que mudou/],['trocada',/A caixa do Ronan sumiu ou foi trocada depois que eu escrevi\. Olhe a caixa/]]){
    clip='Resposta conferida, e depois a caixa '+why+' com toque do Gustavo.'
    await el('g2r').onclick()
    await told('claude','v1',why,true)
    assert.match(status(),pattern);assert.doesNotMatch(status(),/Atenção|Pronto\.|O texto está na caixa/)
    await el('no').onclick()
  }
  // Depois de ENVIEI a página é avisada para parar de olhar, e um aviso atrasado não muda o recado.
  clip='Resposta conferida e confirmada antes de a caixa mudar.'
  disarms.length=0
  await el('g2r').onclick();await el('yes').onclick()
  assert.deepEqual(disarms,['claude'])
  const settled=status()
  await told('claude','v1','vazia',false)
  assert.equal(status(),settled)
  // A página carrega de novo com o texto conferido esperando.
  clip='Resposta conferida numa página que carregou de novo.'
  await el('g2r').onclick()
  // 0.2.12: o sinal de carregamento sozinho não diz o que houve. A Ponte tira o "Pronto", pergunta à página e só então diz.
  sight=()=>({on:false})
  updated('claude',{status:'loading'})
  assert.match(status(),/^A aba do Ronan está carregando\. Estou conferindo a caixa\./);assert.doesNotMatch(status(),/Pronto\.|O texto está na caixa/)
  await tick()
  assert.match(status(),/^A página do Ronan carregou de novo ou mudou de endereço depois que eu escrevi, e eu parei de acompanhar a caixa\. Se você já tinha enviado, clique em ENVIEI/)
  await el('no').onclick()
  sight=()=>({on:true})
  fits=()=>fine
  // 30. Casos da revisão da 0.2.9: avisos na mensagem para os dois e avisos que chegam com a Ponte ocupada.
  // a) A caixa do Ronan muda enquanto a Ponte ainda preenche a do Guilherme. O aviso fica guardado,
  // e o recado final não diz que o texto está na caixa do Ronan.
  el('mine').value='Mensagem para os dois, com a caixa do Ronan mudando no meio do repasse.'
  fits=(world,tab)=>{if(tab==='gpt') told('claude','vc','vazia',false);return {...fine,vez:tab==='claude'?'vc':'vg'}}
  await el('both').onclick()
  assert.match(status(),/^Atenção: a caixa do Ronan ficou vazia depois que eu escrevi, sem toque registrado na página\. Guilherme: já está na caixa, é só enviar\. Comece pelo Guilherme.*ENVIEI NOS DOIS\. Se em algum chat o texto sumiu sem você ter enviado, clique em NÃO ENVIEI e mande de novo\.$/)
  assert.doesNotMatch(status(),/Ronan: já está na caixa|Se você enviou|Pronto\./)
  // b) Depois muda a caixa do Guilherme. Os dois avisos ficam na tela, e nenhum dos dois chats aparece como pronto.
  await told('gpt','vg','outro',true)
  assert.match(status(),/^A caixa do Guilherme ficou com um texto diferente do que eu pus depois que eu escrevi\. Atenção: a caixa do Ronan ficou vazia depois que eu escrevi, sem toque registrado na página\. Comece pelo Guilherme/)
  assert.doesNotMatch(status(),/já está na caixa|Se foi você|Se você enviou/)
  // c) Outro recado qualquer não apaga os avisos.
  await el('g2r').onclick()
  assert.match(status(),/A caixa do Guilherme ficou com um texto diferente.*a caixa do Ronan ficou vazia.*Antes, diga se a mensagem anterior foi enviada/)
  await el('other').onclick()
  assert.match(status(),/A caixa do Guilherme ficou com um texto diferente.*a caixa do Ronan ficou vazia.*Agora é no chat do Ronan/)
  assert.equal(local.pending.de,'gustavo');assert.ok(shown('yes')&&shown('no'))
  // d) NÃO ENVIEI encerra a mensagem, e os avisos dela acabam junto. O repasse seguinte começa limpo.
  size=log().length
  await el('no').onclick()
  assert.equal(log().length,size);assert.doesNotMatch(status(),/ficou vazia|texto diferente/)
  fits=()=>({...fine,vez:'v2'})
  clip='Resposta nova, depois de uma mensagem para os dois que teve avisos.'
  await el('g2r').onclick()
  assert.match(status(),/^Pronto\. O texto está na caixa do Ronan\. Confira e envie\. Depois de enviar, clique em ENVIEI aqui na Ponte\.$/)
  await el('no').onclick()
  // e) Um chat espera o clique na caixa e o outro, já preenchido, muda. O pedido de clique continua na tela junto com o aviso.
  el('mine').value='Mensagem para os dois, com a caixa do Guilherme por apontar e a do Ronan mudando.'
  fits=(world,tab)=>tab==='gpt'?none:{...fine,vez:'v3'}
  aims.length=0
  await el('both').onclick()
  await told('claude','v3','trocada',false)
  assert.match(status(),/^Atenção: a caixa do Ronan sumiu ou foi trocada depois que eu escrevi, sem toque registrado na página\. Guilherme: clique uma vez dentro da caixa de mensagem dele, em até 1 minuto/)
  assert.doesNotMatch(status(),/Ronan: já está na caixa/)
  // O Gustavo mostra a caixa do Guilherme. O recado novo afirma só a caixa do Guilherme, e o aviso do Ronan continua.
  fits=()=>({...fine,vez:'v4'})
  await tell('caixa','gpt',aims[0].token)
  assert.match(status(),/a caixa do Ronan sumiu ou foi trocada.*Agora o texto está na caixa do Guilherme\. Confira e envie\./)
  // Se a caixa do Guilherme também mudar, o "agora o texto está na caixa" some.
  await told('gpt','v4','vazia',true)
  assert.match(status(),/^A caixa do Guilherme ficou vazia depois que eu escrevi\. Atenção: a caixa do Ronan sumiu ou foi trocada/);assert.doesNotMatch(status(),/Agora o texto está na caixa|já está na caixa/)
  await el('no').onclick()
  // f) O aviso chega antes de a Ponte receber o resultado da escrita. Vale do mesmo jeito: nada de "Pronto".
  fits=(world,tab)=>{told(tab,'v5','vazia',false);return {...fine,vez:'v5'}}
  clip='Resposta numa caixa que mudou antes de o resultado da escrita chegar.'
  await el('g2r').onclick()
  assert.match(status(),/^Atenção: a caixa do Ronan ficou vazia depois que eu escrevi, sem toque registrado na página\. Olhe a caixa antes de enviar/);assert.doesNotMatch(status(),/Pronto\.|O texto está na caixa/)
  assert.ok(shown('yes')&&shown('no'))
  await el('no').onclick()
  // Um aviso de outra vigia, chegado no meio da escrita, não vale para a escrita nova.
  fits=(world,tab)=>{told(tab,'velho','vazia',false);return {...fine,vez:'v6'}}
  clip='Resposta numa caixa que recebeu um aviso de outra vigia.'
  await el('g2r').onclick()
  assert.match(status(),/^Pronto\. O texto está na caixa do Ronan/)
  await told('claude','v6','vazia',true)
  assert.match(status(),/^A caixa do Ronan ficou vazia depois que eu escrevi\. Se você enviou, clique em ENVIEI\. Se não enviou, clique em NÃO ENVIEI\.$/)
  await el('no').onclick()
  fits=()=>fine
  // 31. Casos da revisão da 0.2.10: o painel é fechado e reaberto com uma mensagem à espera.
  // a) O aviso que já tinha chegado volta para a tela. A Ponte não pergunta nada à página daquela caixa.
  fits=()=>({...fine,vez:'r1'})
  clip='Resposta conferida, com aviso, antes de o painel ser fechado.'
  await el('g2r').onclick()
  assert.deepEqual(eye(),{avisos:{},vigias:{claude:{tab:'claude',vez:'r1'}}})
  await told('claude','r1','vazia',false)
  assert.deepEqual(eye(),{avisos:{claude:{why:'vazia',touched:false}},vigias:{}})
  probes.length=0
  ;({el,ctx}=await boot())
  assert.match(status(),/^Atenção: a caixa do Ronan ficou vazia depois que eu escrevi, sem toque registrado na página\..*Ficou uma mensagem sem confirmar, de Guilherme/);assert.doesNotMatch(status(),/Pronto\.|O texto está na caixa/)
  assert.deepEqual(probes,[]);assert.ok(shown('yes')&&shown('no'));assert.equal(el('yes').disabled,false)
  // Outro recado depois de reaberto também não apaga o aviso.
  await el('r2g').onclick()
  assert.match(status(),/^Atenção: a caixa do Ronan ficou vazia.*Antes, diga se a mensagem anterior foi enviada/)
  await el('no').onclick()
  assert.equal(local.pending,undefined);assert.equal(local.olho,undefined)
  // b) Mensagem para os dois, com as duas caixas ainda sendo olhadas. Ao reabrir, a Ponte pergunta às duas páginas.
  // A do Guilherme continua olhando. A do Ronan viu a caixa esvaziar com o painel fechado.
  el('mine').value='Mensagem para os dois, com o painel fechado no meio da espera.'
  fits=(world,tab)=>({...fine,vez:tab==='gpt'?'g2':'c2'})
  await el('both').onclick()
  assert.deepEqual(eye(),{avisos:{},vigias:{claude:{tab:'claude',vez:'c2'},gpt:{tab:'gpt',vez:'g2'}}})
  sight=tab=>tab==='claude'?{on:false,why:'vazia',touched:false}:{on:true}
  probes.length=0
  ;({el,ctx}=await boot())
  assert.deepEqual(probes,[{tab:'gpt',vez:'g2'},{tab:'claude',vez:'c2'}])
  assert.match(status(),/^Atenção: a caixa do Ronan ficou vazia depois que eu escrevi, sem toque registrado na página\. Ficou uma mensagem sem confirmar, de Gustavo.*Se em algum chat o texto sumiu/)
  assert.doesNotMatch(status(),/caixa do Guilherme|já está na caixa/);assert.equal(el('yes').disabled,false)
  // A vigia do Guilherme voltou a valer: um aviso dela, depois de reaberto, entra junto com o do Ronan.
  await told('gpt','g2','outro',true)
  assert.match(status(),/^A caixa do Guilherme ficou com um texto diferente do que eu pus depois que eu escrevi\. Atenção: a caixa do Ronan ficou vazia/)
  assert.deepEqual(eye(),{avisos:{claude:{why:'vazia',touched:false},gpt:{why:'outro',touched:true}},vigias:{}})
  await el('no').onclick()
  // c) A vigia não está mais na página (ela carregou de novo com o painel fechado), ou a aba nem responde.
  // A Ponte não afirma nada sobre a caixa: diz que parou de acompanhar.
  for(const gone of ['sem vigia','sem resposta']){
    fits=()=>({...fine,vez:'r3'})
    clip='Resposta conferida, e a página fica '+gone+' quando o painel reabre.'
    await el('g2r').onclick()
    sight=()=>{if(gone==='sem resposta') throw Error('aba fechada');return {on:false}}
    ;({el,ctx}=await boot())
    assert.match(status(),/^Não estou mais acompanhando a caixa do Ronan\. Olhe a caixa antes de decidir\. Ficou uma mensagem sem confirmar, de Guilherme/,gone)
    assert.deepEqual(eye(),{avisos:{claude:{why:'cego'}},vigias:{}},gone)
    // Reaberto de novo, o recado é o mesmo, sem nova pergunta à página.
    probes.length=0
    ;({el,ctx}=await boot())
    assert.match(status(),/^Não estou mais acompanhando a caixa do Ronan/,gone);assert.deepEqual(probes,[],gone)
    await el('no').onclick()
  }
  // d) O aviso chega bem na hora em que a Ponte está perguntando. Vale o aviso.
  fits=()=>({...fine,vez:'r4'})
  clip='Resposta conferida, com o aviso chegando durante a reabertura.'
  await el('g2r').onclick()
  sight=(tab,vez)=>{told(tab,vez,'outro',true);return {on:true}}
  ;({el,ctx}=await boot())
  assert.match(status(),/^A caixa do Ronan ficou com um texto diferente do que eu pus depois que eu escrevi\. Se foi você que mudou/)
  await el('no').onclick()
  // e) Sem aviso e com a vigia ainda olhando: ao reabrir, a tela não afirma nada sobre a caixa, e a observação continua.
  fits=()=>({...fine,vez:'r5'})
  clip='Resposta conferida, sem mudança nenhuma enquanto o painel esteve fechado.'
  await el('g2r').onclick()
  sight=()=>({on:true})
  ;({el,ctx}=await boot())
  assert.match(status(),/^Ficou uma mensagem sem confirmar, de Guilherme/)
  assert.deepEqual(eye(),{avisos:{},vigias:{claude:{tab:'claude',vez:'r5'}}})
  await told('claude','outra','vazia',true)
  assert.match(status(),/^Ficou uma mensagem sem confirmar, de Guilherme/)
  await told('claude','r5','vazia',true)
  assert.match(status(),/^A caixa do Ronan ficou vazia depois que eu escrevi\. Se você enviou, clique em ENVIEI/)
  // ENVIEI encerra tudo: nada fica guardado para a próxima abertura.
  await el('yes').onclick()
  assert.equal(local.pending,undefined);assert.equal(local.olho,undefined)
  ;({el,ctx}=await boot())
  assert.doesNotMatch(status(),/ficou vazia|acompanhando|sem confirmar/)
  // f) A aba vinculada àquele chat já é outra: a Ponte não pergunta à aba antiga.
  fits=()=>({...fine,vez:'r6'})
  clip='Resposta conferida, e o chat do Ronan passa para outra aba com o painel fechado.'
  await el('g2r').onclick()
  local.olho.vigias.claude.tab='aba-antiga'
  probes.length=0
  ;({el,ctx}=await boot())
  assert.deepEqual(probes,[]);assert.match(status(),/^Não estou mais acompanhando a caixa do Ronan/)
  await el('no').onclick()
  fits=()=>fine;sight=()=>({on:true})
  // 32. Decisão do Gustavo na 0.2.12: quando a Ponte para de olhar a caixa sem ter visto mudança, o "Pronto" vira aviso.
  // a) A aba que tinha o texto conferido é fechada.
  fits=()=>({...fine,vez:'p1'})
  clip='Resposta conferida, e depois a aba do chat é fechada.'
  await el('g2r').onclick()
  assert.match(status(),/^Pronto\./)
  removed('claude');await tick()
  assert.match(status(),/^A aba do Ronan fechou depois que eu escrevi, e eu parei de acompanhar a caixa\. Se você já tinha enviado, clique em ENVIEI\. Se não, clique em NÃO ENVIEI e repasse de novo\.$/)
  assert.deepEqual(eye(),{avisos:{claude:{why:'fechou',touched:false}},vigias:{}})
  await el('no').onclick()
  // b) A página avisa que parou: a aba saiu da conversa, passaram os 10 minutos, ou a conversa foi vinculada de novo pelo ícone.
  for(const [why,pattern] of [['conversa',/^A aba do Ronan saiu da conversa depois que eu escrevi, e eu parei de acompanhar a caixa\. Se você já tinha enviado, clique em ENVIEI/],
    ['prazo',/^Parei de acompanhar a caixa do Ronan depois de 10 minutos\. Confira a caixa antes de enviar\. Depois de enviar, clique em ENVIEI aqui na Ponte\.$/],
    ['parou',/^Parei de acompanhar a caixa do Ronan\. Confira a caixa antes de enviar\. Depois de enviar, clique em ENVIEI aqui na Ponte\.$/]]){
    clip='Resposta conferida, e depois a vigia para por '+why+'.'
    await el('g2r').onclick()
    assert.match(status(),/^Pronto\./,why)
    await told('claude','p1',why,false)
    assert.match(status(),pattern,why);assert.doesNotMatch(status(),/Pronto\.|O texto está na caixa|Atenção/,why)
    assert.ok(shown('yes')&&shown('no'),why)
    await el('no').onclick()
  }
  // c) A garantia do painel: nenhum aviso chegou em 10 minutos (página travada, aviso perdido). O próprio painel encerra a vigia.
  clip='Resposta conferida, e a página nunca mais dá notícia.'
  deadlines.length=0
  await el('g2r').onclick()
  assert.equal(deadlines.length,1);assert.match(status(),/^Pronto\./)
  deadlines[0]()
  assert.match(status(),/^Parei de acompanhar a caixa do Ronan depois de 10 minutos\./);assert.doesNotMatch(status(),/Pronto\./)
  // Um aviso atrasado da página, depois disso, não muda nada. E o prazo de uma mensagem já encerrada não faz nada.
  const after=status()
  await told('claude','p1','vazia',true)
  assert.equal(status(),after)
  await el('no').onclick()
  const closed=status()
  deadlines[0]()
  assert.equal(status(),closed)
  // d) Mensagem para os dois: a vigia de um chat para, e o outro continua como estava.
  el('mine').value='Mensagem para os dois, com a vigia de um deles parando.'
  fits=(world,tab)=>({...fine,vez:tab==='gpt'?'pg':'pc'})
  await el('both').onclick()
  await told('gpt','pg','prazo',false)
  assert.match(status(),/^Parei de acompanhar a caixa do Guilherme depois de 10 minutos\. Ronan: já está na caixa, é só enviar\./)
  assert.doesNotMatch(status(),/Guilherme: já está na caixa|Confira a caixa antes de enviar/)
  // Reaberto, o aviso de que a Ponte parou de olhar continua lá, e a página do outro chat responde que parou por prazo.
  sight=tab=>tab==='claude'?{on:false,why:'prazo',touched:false}:{on:true}
  probes.length=0
  ;({el,ctx}=await boot())
  assert.deepEqual(probes,[{tab:'claude',vez:'pc'}])
  assert.match(status(),/^Parei de acompanhar a caixa do Guilherme depois de 10 minutos\. Parei de acompanhar a caixa do Ronan depois de 10 minutos\. Ficou uma mensagem sem confirmar, de Gustavo/)
  await el('no').onclick()
  // e) Vigia retomada depois de reabrir: o prazo do painel continua valendo para ela.
  fits=()=>({...fine,vez:'p5'})
  clip='Resposta conferida, painel reaberto, e depois a página nunca mais dá notícia.'
  await el('g2r').onclick()
  sight=()=>({on:true})
  deadlines.length=0
  ;({el,ctx}=await boot())
  assert.equal(deadlines.length,1);assert.match(status(),/^Ficou uma mensagem sem confirmar, de Guilherme/)
  deadlines[0]()
  assert.match(status(),/^Parei de acompanhar a caixa do Ronan depois de 10 minutos\..*Ficou uma mensagem sem confirmar, de Guilherme/)
  await el('no').onclick()
  // f) Caso da revisão da 0.2.11: a aba troca de endereço sem recarregar, e o navegador avisa que ela está carregando.
  // A Ponte não diz que a página recarregou nem que o texto saiu: pergunta à página, e ela responde que saiu da conversa.
  fits=()=>({...fine,vez:'p6'})
  clip='Resposta conferida, e depois a aba troca de endereço sem recarregar.'
  await el('g2r').onclick()
  sight=()=>({on:false,why:'conversa',touched:false})
  probes.length=0
  updated('claude',{status:'loading'})
  assert.match(status(),/^A aba do Ronan está carregando\. Estou conferindo a caixa\./)
  await tick()
  assert.deepEqual(probes,[{tab:'claude',vez:'p6'}])
  assert.match(status(),/^A aba do Ronan saiu da conversa depois que eu escrevi, e eu parei de acompanhar a caixa\./);assert.doesNotMatch(status(),/carregou de novo|saiu da caixa|Pronto\./)
  await el('no').onclick()
  // O aviso da própria página chega enquanto a Ponte está perguntando: fica um aviso só.
  clip='Resposta conferida, com o aviso da página chegando junto com a pergunta.'
  await el('g2r').onclick()
  sight=(tab,vez)=>{told(tab,vez,'conversa',false);return {on:false,why:'conversa',touched:false}}
  updated('claude',{status:'loading'});await tick()
  assert.match(status(),/^A aba do Ronan saiu da conversa depois que eu escrevi, e eu parei de acompanhar a caixa\. Se você já tinha enviado/)
  assert.deepEqual(eye(),{avisos:{claude:{why:'conversa',touched:false}},vigias:{}})
  await el('no').onclick()
  // A aba avisou que está carregando, mas a vigia continua lá, olhando a mesma caixa: o "Pronto" volta, e um aviso posterior entra.
  clip='Resposta conferida, com um sinal de carregamento que não mudou nada.'
  await el('g2r').onclick()
  sight=()=>({on:true})
  updated('claude',{status:'loading'})
  assert.doesNotMatch(status(),/Pronto\./)
  await tick()
  assert.match(status(),/^Pronto\. O texto está na caixa do Ronan\. Confira e envie\./)
  assert.deepEqual(eye(),{avisos:{},vigias:{claude:{tab:'claude',vez:'p6'}}})
  await told('claude','p6','vazia',true)
  assert.match(status(),/^A caixa do Ronan ficou vazia depois que eu escrevi\. Se você enviou/)
  await el('no').onclick()
  // O painel fecha no meio dessa conferência. Reaberto, ele pergunta de novo à página, em vez de mostrar "está carregando" para sempre.
  clip='Resposta conferida, com o painel fechado no meio da conferência.'
  await el('g2r').onclick()
  local.olho.avisos.claude={why:'vendo'}
  probes.length=0
  ;({el,ctx}=await boot())
  assert.deepEqual(probes,[{tab:'claude',vez:'p6'}]);assert.match(status(),/^Ficou uma mensagem sem confirmar, de Guilherme/)
  await el('no').onclick()
  fits=()=>fine;sight=()=>({on:true})
  // 33. Casos da revisão da 0.2.12.
  // a) O navegador descarrega a aba de um texto conferido. O "Pronto" vira aviso na hora, nas duas formas em que o Chrome conta isso.
  for(const how of ['mesmo número','número trocado']){
    fits=()=>({...fine,vez:'d1'})
    clip='Resposta conferida, e depois o navegador descarrega a aba ('+how+').'
    await el('g2r').onclick()
    assert.match(status(),/^Pronto\./,how)
    if(how==='mesmo número') updated('claude',{discarded:true,status:'unloaded'})
    else replaced('aba-nova','claude')
    await tick()
    assert.match(status(),/^O navegador descarregou a aba do Ronan depois que eu escrevi, e eu parei de acompanhar a caixa\. Se você já tinha enviado, clique em ENVIEI/,how)
    assert.doesNotMatch(status(),/Pronto\.|O texto está na caixa/,how)
    assert.deepEqual(eye(),{avisos:{claude:{why:'suspensa',touched:false}},vigias:{}},how)
    ;({el,ctx}=await boot())
    assert.match(status(),/^O navegador descarregou a aba do Ronan.*Ficou uma mensagem sem confirmar, de Guilherme/,how)
    await el('no').onclick()
  }
  // b) Mensagem para os dois, e o chat do Ronan é vinculado a outra aba. Só a vigia do Ronan acaba, com aviso. A do Guilherme continua.
  el('mine').value='Mensagem para os dois, e depois o chat do Ronan é vinculado a outra aba.'
  fits=(world,tab)=>({...fine,vez:tab==='gpt'?'vg':'vc'})
  disarms.length=0
  await el('both').onclick()
  const before=session.claude
  session.claude={...before,id:'claude-2'};tabs['claude-2']=tabs.claude
  changed({claude:{oldValue:before,newValue:session.claude}},'session');await tick()
  assert.match(status(),/^A conversa do Ronan foi vinculada de novo depois que eu escrevi, e eu parei de acompanhar a caixa\. As conversas vinculadas mudaram/)
  assert.doesNotMatch(status(),/caixa do Guilherme|já está na caixa/)
  assert.deepEqual(disarms,['claude']);assert.deepEqual(eye(),{avisos:{claude:{why:'vinculo'}},vigias:{gpt:{tab:'gpt',vez:'vg'}}})
  // A vigia do Guilherme segue valendo: o aviso dela entra junto com o do Ronan.
  await told('gpt','vg','vazia',true)
  assert.match(status(),/^A caixa do Guilherme ficou vazia depois que eu escrevi\. A conversa do Ronan foi vinculada de novo/)
  // Reaberto, os dois destinos continuam identificados.
  probes.length=0
  ;({el,ctx}=await boot())
  assert.deepEqual(probes,[])
  assert.match(status(),/^A caixa do Guilherme ficou vazia depois que eu escrevi\. A conversa do Ronan foi vinculada de novo depois que eu escrevi, e eu parei de acompanhar a caixa\. Ficou uma mensagem sem confirmar, de Gustavo/)
  await el('no').onclick()
  session.claude=before;delete tabs['claude-2']
  changed({claude:{oldValue:{...before,id:'claude-2'},newValue:before}},'session');await tick()
  // c) Desvincular tudo com uma mensagem à espera: as duas vigias acabam, e os dois avisos ficam.
  el('mine').value='Mensagem para os dois, e depois as abas são desvinculadas.'
  await el('both').onclick()
  const links={gpt:session.gpt,claude:session.claude}
  await el('reset').onclick()
  assert.match(status(),/^A conversa do Guilherme foi vinculada de novo.*A conversa do Ronan foi vinculada de novo.*Abas desvinculadas/)
  assert.deepEqual(eye(),{avisos:{gpt:{why:'vinculo'},claude:{why:'vinculo'}},vigias:{}})
  Object.assign(session,links)
  changed({gpt:{newValue:links.gpt},claude:{newValue:links.claude}},'session');await tick()
  await el('no').onclick()
  // d) A batida do painel (medição longa da revisão da 0.2.12: aba escondida há mais de 5 minutos avisa com quase 1 minuto de atraso).
  // O painel pergunta à página a cada segundo, e a resposta vale como aviso, sem depender do temporizador da página.
  // (O painel é aberto de novo aqui para a batida começar do zero: nas situações anteriores as batidas ficaram guardadas sem ser dadas.)
  ;({el,ctx}=await boot())
  fits=()=>({...fine,vez:'b1'})
  clip='Resposta conferida numa aba que ficou escondida muito tempo.'
  beats.length=0
  await el('g2r').onclick()
  assert.equal(beats.length,1);assert.match(status(),/^Pronto\./)
  sight=()=>({on:true})
  probes.length=0
  await beats.shift()()
  assert.deepEqual(probes,[{tab:'claude',vez:'b1'}]);assert.match(status(),/^Pronto\./);assert.equal(beats.length,1)
  // A caixa esvaziou, e o aviso da página ainda não veio. Na batida seguinte o painel fica sabendo.
  sight=()=>({on:false,why:'vazia',touched:false})
  await beats.shift()()
  assert.match(status(),/^Atenção: a caixa do Ronan ficou vazia depois que eu escrevi, sem toque registrado na página\./);assert.doesNotMatch(status(),/Pronto\./)
  // Sem caixa sendo olhada, a batida para. O aviso atrasado da página não muda mais nada.
  assert.equal(beats.length,0)
  const late=status()
  await told('claude','b1','vazia',false)
  assert.equal(status(),late)
  await el('no').onclick()
  // e) A página para de responder. Dois silêncios não bastam; no terceiro seguido a Ponte diz que parou de acompanhar.
  clip='Resposta conferida numa aba que parou de responder.'
  await el('g2r').onclick()
  sight=()=>{throw Error('sem resposta')}
  await beats.shift()();await beats.shift()()
  assert.match(status(),/^Pronto\./)
  sight=()=>({on:true})
  await beats.shift()()
  sight=()=>{throw Error('sem resposta')}
  await beats.shift()();await beats.shift()()
  assert.match(status(),/^Pronto\./)
  await beats.shift()()
  assert.match(status(),/^Não estou mais acompanhando a caixa do Ronan\. Olhe a caixa antes de decidir\.$/)
  assert.equal(beats.length,0)
  await el('no').onclick()
  // f) A página responde que a vigia não está mais lá (carregou de novo sem o painel ter sido avisado).
  clip='Resposta conferida numa página que carregou de novo sem aviso.'
  await el('g2r').onclick()
  sight=()=>({on:false})
  await beats.shift()()
  assert.match(status(),/^A página do Ronan carregou de novo ou mudou de endereço depois que eu escrevi, e eu parei de acompanhar a caixa\./)
  await el('no').onclick()
  // g) Vigia retomada ao reabrir: a batida volta junto.
  clip='Resposta conferida, painel reaberto, e a batida continua.'
  await el('g2r').onclick()
  sight=()=>({on:true})
  beats.length=0
  ;({el,ctx}=await boot())
  assert.equal(beats.length,1)
  sight=()=>({on:false,why:'outro',touched:true})
  await beats.shift()()
  assert.match(status(),/^A caixa do Ronan ficou com um texto diferente do que eu pus depois que eu escrevi\..*Ficou uma mensagem sem confirmar/)
  await el('no').onclick()
  beats.length=0
  fits=()=>fine;sight=()=>({on:true})
  // 34. A conversa baixada traz hora, autor e destino de cada mensagem.
  const text=ctx.transcript(log())
  assert.match(text,/GUILHERME \(ChatGPT\) → RONAN \(Claude\)/);assert.match(text,/GUSTAVO → OS DOIS/);assert.match(text,/também no diário do painel/)
  // 35. Se a aba do destino mudar de conversa, a Ponte para e pede para vincular de novo.
  tabs.claude.url='https://claude.ai/chat/3'
  seen=writes.length
  clip='Sétima resposta, que não deve sair porque a aba mudou.'
  await el('g2r').onclick()
  assert.equal(writes.length,seen);assert.match(status(),/Falta vincular/);assert.ok(!shown('yes'))
  console.log('OK: 35 situações. '+log().length+' mensagens no registro, '+posts.length+' partes no painel, '+writes.length+' escritas em caixa.')
}
test().catch(error=>{console.error(error);process.exitCode=1})
