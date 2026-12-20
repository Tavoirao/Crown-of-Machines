// Testes de regressão independentes da Ponte 0.2.7. Apenas dados sintéticos.
// Uso: node revisao-ponte.cjs caminho/para/ponte_chrome
// Requer Node 20 ou superior. Os testes não abrem navegador nem usam a rede.
'use strict'
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm')
const assert=require('node:assert/strict'), test=require('node:test')
const root=path.resolve(process.argv[2]||'ponte_chrome')
const src=name=>fs.readFileSync(path.join(root,name),'utf8')
const core=src('core.js'), ui=src('ponte.js')
const phrase='O texto de exemplo foi preparado na primeira sessão.'
async function setup(){
  const s={},local={},tabs={},writes=[],posted=[],elements={},events={addListener(){}}
  const el=id=>elements[id]??={style:{},value:'',checked:id==='fill',textContent:'',classList:{toggle(){}},select(){},replaceChildren(){}}
  const document={getElementById:el,createElement:()=>({append(){},click(){},style:{}}),createDocumentFragment:()=>({append(){}})}
  let changed=()=>{}
  function bind(key,id,href){
    const u=new URL(href)
    s[key]={windowId:1,id,origin:u.origin,path:u.pathname,doc:u.hash?'doc-'+id:null}
    tabs[id]={id,windowId:1,url:href}
  }
  function rooms(id){
    bind('guilherme',id,'http://localhost:8765/#sala/'+'a'.repeat(24)+id)
    bind('ronan',id+1,'http://localhost:8765/#sala/'+'b'.repeat(24)+id)
    changed({guilherme:{newValue:s.guilherme},ronan:{newValue:s.ronan}},'session')
  }
  bind('gpt',1,'https://chatgpt.com/c/a')
  bind('claude',2,'https://claude.ai/chat/b')
  const chrome={
    storage:{onChanged:{addListener(fn){changed=fn}},
      session:{get:async()=>structuredClone(s),clear:async()=>{for(const k in s)delete s[k]}},
      local:{get:async()=>structuredClone(local),set:async o=>{Object.assign(local,structuredClone(o))},remove:async k=>{delete local[k]}}},
    windows:{getCurrent:async()=>({id:1})},
    tabs:{onRemoved:events,onUpdated:events,get:async id=>structuredClone(tabs[id]),update:async id=>({...tabs[id],active:true})},
    scripting:{executeScript:async({target,func,args})=>{
      if(func.name==='localRoom'){
        if(args[2])posted.push({id:target.tabId,text:args[2]})
        return [{result:args[1]}]
      }
      if(func.name==='chatDisarm')return [{result:true}]
      assert.equal(func.name,'chatWrite')
      writes.push({url:tabs[target.tabId].url,text:args[0]})
      return [{result:{ok:true,changed:true,how:'textarea'}}]
    }}
  }
  const navigator={clipboard:{readText:async()=>phrase,writeText:async()=>{}}}
  const ctx=vm.createContext({chrome,document,navigator,URL,Blob,setTimeout,Date,structuredClone})
  vm.runInContext(core,ctx);vm.runInContext(ui,ctx)
  await ctx.check()
  return {el,ctx,navigator,chrome,local,tabs,posted,writes,bind,rooms,click:id=>el(id).onclick()}
}
// O teste de unidade representa o campo antes e depois da escolha. Os testes no Chrome
// verificam o clique e a resposta do painel de ponta a ponta.
async function field({id='prompt-textarea',value='',transform=s=>s,selected=true}={}){
  const location=new URL('https://chatgpt.com/c/a')
  const attrs=new Map()
  class TextArea{
    constructor(){this.id=id;this.raw=value;this.classList={contains:()=>false}}
    getBoundingClientRect(){return {width:470,height:65}}
    matches(s){return s==='textarea'}
    getAttribute(attr){return attrs.get(attr)??null}
    setAttribute(attr,text){attrs.set(attr,text)}
    removeAttribute(attr){attrs.delete(attr)}
    get isConnected(){return true}
    get ownerDocument(){return doc}
    get value(){return this.raw}
    set value(v){this.raw=transform(v)}
    focus(){}
    dispatchEvent(){}
  }
  const f=new TextArea()
  const doc={
    querySelectorAll:selector=>selector.split(',').some(s=>s.trim()==='#'+id||s.trim()==='textarea'||(s.trim()==='[data-ponte-caixa]'&&attrs.has('data-ponte-caixa')))?[f]:[],
    body:{append(){}},getElementById:()=>null,createElement:()=>({style:{},remove(){}})
  }
  const ctx=vm.createContext({document:doc,location,HTMLTextAreaElement:TextArea,Event,getComputedStyle:()=>({visibility:'visible'}),setTimeout:(fn,ms)=>ms===5000?undefined:setTimeout(fn,ms)})
  vm.runInContext(core,ctx)
  const write=()=>ctx.chatWrite('Total de pontos no exemplo: -3,00.','gpt',location.origin,location.pathname)
  const first=await write()
  assert.equal(first.how,'sem caixa','O primeiro repasse precisa da escolha do usuário')
  assert.equal(first.changed,false)
  assert.equal(f.value,value)
  if(!selected)return {result:first,value:f.value}
  // Simula o estado após o clique. A marca isolada não autoriza escrever.
  f.setAttribute('data-ponte-caixa',location.origin+location.pathname)
  const copied=await write()
  assert.equal(copied.how,'sem caixa')
  assert.equal(copied.changed,false)
  assert.equal(f.value,value)
  assert.equal(f.getAttribute('data-ponte-caixa'),null)
  ctx.__ponteCaixa={el:f,where:location.origin+location.pathname}
  const result=await write()
  return {result,value:f.value}
}
test('A. Antes de ENVIEI, a mensagem fica apenas pendente. NÃO ENVIEI descarta.',async()=>{
  const a=await setup();a.rooms(10);await a.click('g2r')
  assert.equal(a.local.pending.texto,phrase);assert.equal(a.posted.length,0);assert.ok(!a.local.log?.length)
  await a.click('no');assert.ok(!a.local.pending);assert.equal(a.posted.length,0);assert.ok(!a.local.log?.length)
})
test('B. ENVIEI registra exatamente uma vez se a sala permanece a mesma',async()=>{
  const a=await setup();a.rooms(10);await a.click('g2r');await a.click('yes');await a.click('yes')
  assert.deepEqual(a.posted,[{id:10,text:phrase}]);assert.equal(a.local.log.length,1)
})
test('C. O campo de colagem oculto não substitui a cópia nova',async()=>{
  const a=await setup();a.el('paste').value='Texto antigo que nunca deve ser escolhido.';a.el('paste').style.display='none'
  await a.click('g2r');assert.ok(a.writes[0].text.endsWith(phrase))
})
test('D. Um rascunho existente permanece intacto',async()=>{
  const a=await field({value:'Rascunho'})
  assert.equal(a.value,'Rascunho');assert.equal(a.result.ok,false);assert.equal(a.result.how,'ocupada')
})
test('E. Remover um algarismo impede a confirmação do texto',async()=>{
  const a=await field({transform:s=>s.replace('3,00','3,0')})
  assert.equal(a.value,'Total de pontos no exemplo: -3,0.');assert.equal(a.result.ok,false);assert.equal(a.result.changed,true)
})
test('F. A Ponte preserva um campo de notas quando não há caixa reconhecida',async()=>{
  const a=await field({id:'notas',selected:false});assert.equal(a.value,'');assert.equal(a.result.how,'sem caixa')
})
test('G. Remover o sinal e a vírgula impede a confirmação do texto',async()=>{
  const a=await field({transform:s=>s.replace('-3,00','300')});assert.equal(a.value,'Total de pontos no exemplo: 300.');assert.equal(a.result.ok,false);assert.equal(a.result.changed,true)
})
test('H. Uma pendência da primeira sala não pode ir a outra sala sem nova autorização',async()=>{
  const a=await setup();a.rooms(10);await a.click('g2r')
  await a.click('reset')
  a.bind('gpt',3,'https://chatgpt.com/c/nova');a.bind('claude',4,'https://claude.ai/chat/nova')
  a.rooms(20);await a.ctx.check();await a.click('yes')
  assert.equal(a.posted.filter(x=>x.id===20).length,0)
})
test('I. Na falha local após a gravação no painel, repetir ENVIEI não duplica a mensagem',async()=>{
  const a=await setup();a.rooms(10);await a.click('g2r')
  const put=a.chrome.storage.local.set
  a.chrome.storage.local.set=async entry=>{if(entry.log)throw Error('falha local simulada');return put(entry)}
  await a.click('yes');a.chrome.storage.local.set=put;await a.click('yes')
  assert.equal(a.posted.length,1);assert.equal(a.local.log.length,1)
})
test('J. Mudança de endereço na ativação exige nova validação antes da injeção',async()=>{
  const a=await setup(),activate=a.chrome.tabs.update
  a.chrome.tabs.update=async id=>{a.tabs[id].url='https://claude.ai/chat/outra';return activate(id)}
  await a.click('g2r');assert.equal(a.writes.length,0)
})
test('K. Se o primeiro destino sugerido fechou, avisar em vez de instruir a colar e enviar',async()=>{
  const a=await setup(),activate=a.chrome.tabs.update
  a.chrome.tabs.update=async id=>{if(id===1)throw Error('aba fechada');return activate(id)}
  a.el('mine').value=phrase;await a.click('both')
  assert.doesNotMatch(a.el('status').textContent,/Guilherme: cole com Ctrl \+ V e Enter/)
})
test('L. Partes de mensagem longa preservam os espaços do conteúdo',async()=>{
  const a=await setup(),text='A'.repeat(3900)+'  '+'B'.repeat(240)
  const full=a.ctx.slices(text).map(part=>part.replace(/^\[parte \d+ de \d+\]\n/,'')).join('')
  assert.equal(full.length,text.length);assert.equal(full,text)
})
test('M. Se a primeira persistência falhar, o usuário ainda consegue iniciar um novo repasse',async()=>{
  const a=await setup(),put=a.chrome.storage.local.set
  a.chrome.storage.local.set=async()=>{throw Error('sem espaço simulado')}
  await a.click('g2r');a.chrome.storage.local.set=put
  assert.ok(!a.el('g2r').disabled||a.el('no').style.display==='block')
})
