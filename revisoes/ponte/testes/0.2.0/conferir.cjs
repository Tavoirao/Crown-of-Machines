const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assert = require('node:assert/strict')
process.chdir(path.resolve(process.argv[2]||'ponte_chrome'))
const fixture = fs.readFileSync('teste_abas.cjs','utf8').split('async function test(){')[0]
const make = new Function('require',fixture+`
return {el,ctx,local,session,tabs,posts,writes,opened,log,bind,chrome,navigator,status,clip:s=>{clip=s}}`)
const fresh = async()=>{const a=make(require); await a.ctx.check();return a}
const phrase='Mensagem nova escolhida para a conversa, de teste.'
const old='Rascunho anterior que ficou na caixa manual.'
const header='[Ponte · Guilherme para Ronan · teste de integridade]\\n\\n'
async function editor(text,draft='',id='prompt-textarea',transform=s=>s){
  class TextArea{
    constructor(){this.id=id;this.raw=draft;this.classList={contains:()=>false}}
    getBoundingClientRect(){return {width:470,height:65}}
    matches(s){return s==='textarea'}
    get value(){return this.raw}
    set value(v){this.raw=transform(v)}
    focus(){}
    dispatchEvent(){}
  }
  const field=new TextArea()
  const c=vm.createContext({document:{querySelectorAll:()=>[field]},HTMLTextAreaElement:TextArea,Event,getComputedStyle:()=>({visibility:'visible'}),setTimeout})
  vm.runInContext(fs.readFileSync('core.js','utf8'),c)
  return {check:await c.chatWrite(text),value:field.value}
}
async function main(){
  let a=await fresh()
  a.navigator.clipboard.readText=async()=>{throw Error('simulação de leitura indisponível')}
  await a.el('g2r').onclick()
  assert.equal(a.el('paste').style.display,'block')
  a.el('paste').value=old
  await a.el('reset').onclick()
  a.bind('gpt','https://chatgpt.com/c/other');a.bind('claude','https://claude.ai/chat/other')
  a.navigator.clipboard.readText=async()=>phrase
  await a.ctx.check()
  assert.equal(a.el('paste').style.display,'none')
  await a.el('g2r').onclick()
  console.log('A conteúdo após desvincular e vincular de novo:',{antigo:a.writes[0].text.includes(old),novo:a.writes[0].text.includes(phrase)})
  a=await fresh()
  a.clip(phrase)
  a.el('fill').checked=false
  await a.el('g2r').onclick()
  console.log('B colagem manual:',{escritas:a.writes.length,registros:a.log().length,exportadoComoEntregue:a.ctx.transcript(a.log()).includes('entregou ao chat')})
  a=await fresh()
  a.bind('guilherme','http://localhost:8765/#sala/'+'x'.repeat(27))
  a.bind('ronan','http://localhost:8765/#sala/'+'y'.repeat(27))
  a.el('fill').checked=false
  a.clip(phrase)
  await a.el('g2r').onclick()
  console.log('C com salas e preenchimento desligado:',{painel:a.posts.length,escritas:a.writes.length})
  const amount=await editor(header+'São 300 pontos de dano.', '', 'prompt-textarea', s=>s.replace('300','30'))
  console.log('D editor simulado altera número:',{aprovado:amount.check.ok,numeroAlterado:amount.value.includes('30 pontos')})
  const different=await editor(header+phrase,'','notas-do-projeto')
  console.log('E só há área de notas no lugar do campo do chat:',{preenchido:different.value.includes(phrase),aprovado:different.check.ok})
  const draft=await editor(header+phrase,old)
  console.log('F rascunho existente:',{mistura:draft.value.includes(old)&&draft.value.includes(phrase),aprovado:draft.check.ok})
  a=await fresh()
  const update=a.chrome.tabs.update
  a.chrome.tabs.update=async id=>{if(id==='claude')a.tabs[id].url='https://claude.ai/chat/outra';return update(id)}
  a.clip(phrase)
  await a.el('g2r').onclick()
  console.log('G endereço muda na ativação da aba:',{tentativas:a.writes.length,status:a.status()})
  a=await fresh()
  a.el('mine').value=phrase
  a.chrome.tabs.update=async id=>{if(id==='gpt')throw Error('simulação de aba fechada');return {active:true}}
  await a.el('both').onclick()
  console.log('H uma aba ficou indisponível no repasse duplo:',{escritas:a.writes.map(w=>w.tab),status:a.status()})
  a=await fresh()
  const lines='A'.repeat(3900)+'  '+'B'.repeat(230)+'\n'
  const res=a.ctx.slices(lines)
  const glued=res.map(x=>x.replace(/^\[parte \d+ de \d+\]\n/,'')).join('')
  console.log('I espaços na divisão das partes do painel:',{igual:glued===lines,diferenca:lines.length-glued.length})
}
main().catch(e=>{console.error(e);process.exitCode=1})
