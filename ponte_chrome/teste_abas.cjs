// Simula a interface da Ponte. Não abre o Chrome nem os chats.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const elements={},el=id=>elements[id]??={style:{},value:'',select(){},replaceChildren(){}}
const document={getElementById:el,createElement:()=>({append(){}}),createDocumentFragment:()=>({append(){}})}
const links={},tabs={},events={addListener(){}}
for(const [key,href] of Object.entries({gpt:'https://chatgpt.com/c/1',claude:'https://claude.ai/chat/2',guilherme:'http://localhost:8765/#sala/'+'x'.repeat(27),ronan:'http://localhost:8765/#sala/'+'y'.repeat(27)})){
  const u=new URL(href)
  links[key]={windowId:1,id:key,path:u.pathname,origin:u.origin,doc:u.hash?'doc':null}
  tabs[key]={windowId:1,url:href}
}
let posts=0,opens=0
const chrome={storage:{session:{get:async()=>links},onChanged:events},windows:{getCurrent:async()=>({id:1})},
  tabs:{onRemoved:events,onUpdated:events,get:async id=>tabs[id],update:async id=>{assert.equal(id,'claude');opens++;return {active:true}}},
  scripting:{executeScript:async()=>{posts++;return [{result:'guilherme'}]}}}
const ctx=vm.createContext({chrome,document,navigator:{clipboard:{writeText:async()=>{throw Error()}}},URL,setTimeout})
for(const path of ['core.js','ponte.js']) vm.runInContext(fs.readFileSync(path,'utf8'),ctx)
async function test(){
  el('source').value='guilherme';el('message').value='Olá'
  await ctx.check()
  await el('send').onclick()
  assert.equal(posts,1);assert.equal(opens,1);assert.equal(el('manual').value,'Olá')
  await el('retry').onclick()
  assert.equal(opens,2);assert.equal(posts,1)
  tabs.claude.url='https://claude.ai/chat/3'
  await el('retry').onclick()
  assert.equal(opens,2);assert.equal(posts,1)
  console.log('OK: cópia negada, reabertura sem duplicar e destino alterado')
}
test().catch(e=>{console.error(e);process.exitCode=1})
