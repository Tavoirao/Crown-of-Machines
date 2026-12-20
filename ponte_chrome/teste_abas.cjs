// Simula a interface da Ponte 0.2.4. Não abre o Chrome nem os chats.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const session={},local={},tabs={},events={addListener(){}}
let changed=()=>{},blocked=false,heard=async()=>{}
function bind(key,href,doc='doc'){
  const u=new URL(href)
  session[key]={windowId:1,id:key,path:u.pathname,origin:u.origin,doc:u.hash?doc:null}
  tabs[key]={windowId:1,url:href}
}
bind('gpt','https://chatgpt.com/c/1');bind('claude','https://claude.ai/chat/2')
let clip='',room=true,fits=()=>({ok:true,changed:true,how:'colar'})
const posts=[],writes=[],opened=[],aims=[]
const chrome={
  runtime:{onMessage:{addListener(listener){heard=listener}}},
  storage:{onChanged:{addListener(listener){changed=listener}},
    session:{get:async()=>session,clear:async()=>{for(const key in session) delete session[key]}},
    local:{get:async()=>structuredClone(local),set:async value=>{Object.assign(local,structuredClone(value))},remove:async key=>{delete local[key]}}},
  windows:{getCurrent:async()=>({id:1})},
  tabs:{onRemoved:events,onUpdated:events,get:async id=>tabs[id],update:async id=>{opened.push(id);return {active:true}}},
  scripting:{executeScript:async({target,func,args,world})=>{
    if(func.name==='localRoom'){posts.push(args[2]);return [{result:room?args[1]:null}]}
    if(func.name==='chatAim'){aims.push(target.tabId);return [{result:'armada'}]}
    assert.equal(func.name,'chatWrite')
    assert.equal(args[1],target.tabId)
    writes.push({tab:target.tabId,world,text:args[0]})
    return [{result:fits(world,target.tabId)}]}}}
const navigator={clipboard:{readText:async()=>{if(blocked) throw Error('sem permissão');return clip},writeText:async text=>{clip=text}}}
const tick=()=>new Promise(done=>setTimeout(done,10))
// Abre a Ponte do zero, como quando o painel lateral é aberto.
async function boot(){
  const elements={}
  const el=id=>elements[id]??={style:{},value:'',checked:id==='fill',textContent:'',classList:{toggle(){}},select(){},replaceChildren(){}}
  const document={getElementById:el,createElement:()=>({append(){},click(){},style:{}}),createDocumentFragment:()=>({append(){}})}
  const ctx=vm.createContext({chrome,document,navigator,URL,Blob,setTimeout,Date,structuredClone})
  for(const path of ['core.js','ponte.js']) vm.runInContext(fs.readFileSync(path,'utf8'),ctx)
  await tick();await ctx.check()
  return {el,ctx}
}
let el,ctx
const status=()=>el('status').textContent
const shown=id=>el(id).style.display==='block'
const log=()=>local.log||[]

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
  // 7. A caixa não aceitou: tenta os dois mundos, copia o texto pronto e oferece repetir a entrega.
  fits=()=>({ok:false,changed:false,how:'colar'})
  clip='Segunda resposta do Ronan, também com várias palavras.'
  await el('r2g').onclick()
  assert.deepEqual(writes.slice(4).map(w=>w.world),['ISOLATED','MAIN'])
  assert.ok(clip.startsWith('[Ponte · Ronan'));assert.match(status(),/Ctrl \+ V.*ENVIEI/);assert.ok(shown('again'));assert.equal(log().length,3)
  fits=()=>({ok:true,changed:true,how:'colar'})
  await el('again').onclick()
  assert.equal(writes.length,7);assert.ok(!shown('again'));assert.equal(log().length,3)
  await el('yes').onclick()
  assert.equal(log().length,4)
  // 8. Texto que a própria Ponte montou não volta como resposta.
  await el('g2r').onclick()
  assert.equal(writes.length,7);assert.match(status(),/já foi passado/)
  // 9. A caixa mudou mas o texto não foi conferido: avisa e não tenta de novo, para não duplicar.
  fits=()=>({ok:false,changed:true,how:'colar'})
  clip='Terceira resposta, agora do Guilherme, com várias palavras.'
  await el('g2r').onclick()
  assert.equal(writes.length,8);assert.match(status(),/não consegui conferir/);assert.ok(!shown('again'))
  await el('yes').onclick()
  fits=()=>({ok:true,changed:true,how:'colar'})
  // 10. Com as duas salas vinculadas, o diário do painel só recebe no ENVIEI. Texto longo vai em partes.
  bind('guilherme','http://localhost:8765/#sala/'+'x'.repeat(27));bind('ronan','http://localhost:8765/#sala/'+'y'.repeat(27))
  await ctx.check()
  const long=('Frase comprida para encher o diário do painel. '.repeat(40)+'\n').repeat(5).trim()
  assert.ok(long.length>8000)
  clip=long
  await el('r2g').onclick()
  assert.equal(writes.length,9);assert.equal(posts.length,0)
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
  // 21. A escolha automática não achou uma caixa única: a Ponte não escreve, pede o clique na caixa e entrega sozinha depois dele.
  fits=()=>({ok:false,changed:false,how:'mais de uma caixa'})
  clip='Resposta que só entra depois de o Gustavo mostrar a caixa.'
  seen=writes.length;aims.length=0
  await el('g2r').onclick()
  assert.equal(writes.length,seen+1);assert.deepEqual(aims,['claude'])
  assert.match(status(),/clique uma vez dentro da caixa de mensagem do Ronan/);assert.doesNotMatch(status(),/Depois de enviar/)
  fits=()=>({ok:true,changed:true,how:'colar'})
  await heard({ponte:'caixa'},{tab:{id:'gpt'}})
  assert.equal(writes.length,seen+1)
  await heard({ponte:'caixa'},{tab:{id:'claude'}})
  assert.equal(writes.length,seen+2);assert.match(status(),/caixa do Ronan.*ENVIEI/);assert.ok(!shown('again'))
  await el('yes').onclick()
  // 22. Para os dois, com a caixa de um chat ainda por apontar: o outro recebe na hora, e o que faltou entra depois do clique.
  el('mine').value='Mensagem para os dois, com um chat ainda sem caixa apontada.'
  fits=(world,tab)=>tab==='claude'?{ok:false,changed:false,how:'sem caixa'}:{ok:true,changed:true,how:'colar'}
  seen=writes.length;aims.length=0
  await el('both').onclick()
  assert.deepEqual(writes.slice(seen).map(w=>w.tab),['claude','gpt']);assert.deepEqual(aims,['claude'])
  assert.match(status(),/Ronan: clique uma vez dentro da caixa de mensagem dele/)
  fits=()=>({ok:true,changed:true,how:'colar'})
  await heard({ponte:'caixa'},{tab:{id:'claude'}})
  assert.deepEqual(writes.slice(seen).map(w=>w.tab),['claude','gpt','claude']);assert.match(status(),/Agora o texto está na caixa do Ronan/)
  await el('yes').onclick()
  assert.equal(log().at(-1).de,'gustavo')
  // 23. A conversa baixada traz hora, autor e destino de cada mensagem.
  const text=ctx.transcript(log())
  assert.match(text,/GUILHERME \(ChatGPT\) → RONAN \(Claude\)/);assert.match(text,/GUSTAVO → OS DOIS/);assert.match(text,/também no diário do painel/)
  // 24. Se a aba do destino mudar de conversa, a Ponte para e pede para vincular de novo.
  tabs.claude.url='https://claude.ai/chat/3'
  seen=writes.length
  clip='Sétima resposta, que não deve sair porque a aba mudou.'
  await el('g2r').onclick()
  assert.equal(writes.length,seen);assert.match(status(),/Falta vincular/);assert.ok(!shown('yes'))
  console.log('OK: 24 situações. '+log().length+' mensagens no registro, '+posts.length+' partes no painel, '+writes.length+' escritas em caixa.')
}
test().catch(error=>{console.error(error);process.exitCode=1})
