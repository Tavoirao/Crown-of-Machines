// Testa chatWrite em caixas de mensagem de verdade, num Chrome sem janela. NÃO abre os sites dos chats.
// Caixas: ProseMirror puro com id prompt-textarea, Tiptap, textarea e contenteditable simples.
// Cada uma nos dois "mundos" em que a extensão pode rodar (ISOLATED e MAIN).
// Precisa, numa pasta à parte: npm i playwright esbuild @tiptap/core @tiptap/starter-kit @tiptap/pm prosemirror-schema-basic
// Uso: node teste_caixa.cjs <pasta com node_modules>   (CHROME=/caminho/do/chrome se não for o padrão)
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),vm=require('node:vm'),assert=require('node:assert/strict')
const deps=path.resolve(process.argv[2]||'.')
const need=name=>require(require.resolve(name,{paths:[deps,...(process.env.NODE_PATH||'').split(path.delimiter).filter(Boolean)]}))
const ctx=vm.createContext({URL})
vm.runInContext(fs.readFileSync(path.join(__dirname,'core.js'),'utf8'),ctx)
const source=ctx.chatWrite.toString()
const key=s=>s.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu,'')

const first='[Ponte · Guilherme (ChatGPT) para Ronan (Claude) · repassado pelo Gustavo]\n\n'+
  'Ronan, três pontos sobre a **pescaria** de hoje:\n\n1. Pescar 300 peixes no lago.\n2. Cozinhar 30 de cada vez.\n\n'+
  ('Um parágrafo comprido com acentuação: ação, coração, você, às vezes, não é? '.repeat(12)+'\n\n').repeat(4)+'Fecho aqui. — Guilherme'
// A segunda só muda um número: 300 vira 30.
const second=first.replace('Pescar 300','Pescar 30')

async function main(){
  const work=fs.mkdtempSync(path.join(deps,'caixa-'))
  try{
    fs.writeFileSync(path.join(work,'entrada.js'),`
      import {Editor} from '@tiptap/core'
      import StarterKit from '@tiptap/starter-kit'
      import {EditorState} from '@tiptap/pm/state'
      import {EditorView} from '@tiptap/pm/view'
      import {schema} from 'prosemirror-schema-basic'
      window.tiptap=el=>{const e=new Editor({element:el,extensions:[StarterKit]});return ()=>e.getText({blockSeparator:'\\n'})}
      window.pm=el=>{const v=new EditorView({mount:el},{state:EditorState.create({schema})});return ()=>v.state.doc.textBetween(0,v.state.doc.content.size,'\\n')}`)
    need('esbuild').buildSync({entryPoints:[path.join(work,'entrada.js')],bundle:true,outfile:path.join(work,'pacote.js'),logLevel:'error'})
    fs.writeFileSync(path.join(work,'pagina.html'),`<!doctype html><meta charset="utf-8"><body style="margin:20px">
      <div style="height:200px">histórico da conversa</div>
      <textarea style="display:none">caixa escondida que não pode ser usada</textarea>
      <div contenteditable="true" style="width:80px;height:20px">busca</div>
      <div id="host" style="width:600px;min-height:40px;border:1px solid"></div>
      <script src="pacote.js"></script><script>
      const kind=location.hash.slice(1),host=document.getElementById('host'),add=(tag,css)=>{const e=document.createElement(tag);e.style.cssText=css;host.append(e);return e}
      if(kind==='tiptap') window.inside=window.tiptap(host)
      if(kind==='prosemirror'){const box=add('div','min-height:40px');box.id='prompt-textarea';window.inside=window.pm(box)}
      if(kind==='textarea'){const box=add('textarea','width:600px;height:60px');window.inputs=0;box.addEventListener('input',()=>window.inputs++);window.inside=()=>box.value}
      if(kind==='simples'){const box=add('div','width:600px;min-height:40px');box.contentEditable='true';window.inside=()=>box.innerText}
      </script>`)
    const {chromium}=need('playwright')
    const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'chrome'}),args:['--no-sandbox']})
    try{
      for(const kind of ['prosemirror','tiptap','textarea','simples']) for(const world of ['ISOLATED','MAIN']){
        const page=await browser.newPage()
        await page.goto('file://'+path.join(work,'pagina.html')+'#'+kind)
        const cdp=await page.context().newCDPSession(page)
        let contextId
        if(world==='ISOLATED'){
          const {frameTree}=await cdp.send('Page.getFrameTree')
          contextId=(await cdp.send('Page.createIsolatedWorld',{frameId:frameTree.frame.id,worldName:'ponte'})).executionContextId
        }
        const write=async text=>{
          const expression='('+source+')('+JSON.stringify(text)+')'
          if(world==='MAIN') return page.evaluate(expression)
          const reply=await cdp.send('Runtime.evaluate',{contextId,expression,awaitPromise:true,returnByValue:true})
          assert.equal(reply.exceptionDetails,undefined,JSON.stringify(reply.exceptionDetails))
          return reply.result.value
        }
        const one=await write(first)
        assert.equal(one.ok,true,kind+' '+world+' 1: '+JSON.stringify(one))
        let inside=await page.evaluate('window.inside()')
        assert.equal(key(inside),key(first),kind+' '+world+': o texto dentro do editor não bate')
        assert.ok(inside.split('\n').filter(Boolean).length>=8,kind+' '+world+': os parágrafos não ficaram separados')
        // A caixa já tem a primeira mensagem, com 300. A segunda, com 30, não pode ser misturada nem trocar nada.
        const two=await write(second)
        assert.deepEqual(two,{ok:false,changed:false,how:'ocupada'},kind+' '+world+' 2: '+JSON.stringify(two))
        inside=await page.evaluate('window.inside()')
        assert.equal(key(inside),key(first),kind+' '+world+': a caixa ocupada foi alterada')
        assert.ok(inside.includes('300'))
        if(kind==='textarea') assert.equal(await page.evaluate('window.inputs'),1)
        assert.equal(await page.evaluate('document.querySelector("textarea[style*=none]").value'),'caixa escondida que não pode ser usada')
        console.log('ok',kind.padEnd(12),world.padEnd(9),'caminho:',one.how)
        await page.close()
      }
      // Página sem caixa de mensagem: avisa em vez de escrever em qualquer lugar.
      const page=await browser.newPage()
      await page.setContent('<p>sem caixa</p><div contenteditable="true" style="width:80px;height:20px">busca</div>')
      assert.deepEqual(await page.evaluate('('+source+')("texto")'),{ok:false,changed:false,how:'sem caixa'})
      console.log('ok página sem caixa: não escreve')
    }finally{await browser.close()}
  }finally{fs.rmSync(work,{recursive:true,force:true})}
  console.log('OK: chatWrite em 4 caixas x 2 mundos. Caixa ocupada não é misturada, e 300 não passa por 30.')
}
main().catch(error=>{console.error(error);process.exitCode=1})
