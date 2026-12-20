// Testa chatWrite em caixas de mensagem de verdade, num Chrome sem janela. NÃO abre os sites dos chats.
// Caixas aceitas: ProseMirror ou textarea com id prompt-textarea (ChatGPT) e Tiptap, que é um ProseMirror (Claude).
// Cada página tem também caixas de notas, que nunca podem ser preenchidas.
// Cada caso roda nos dois "mundos" em que a extensão pode rodar (ISOLATED e MAIN).
// Precisa, numa pasta à parte: npm i playwright esbuild @tiptap/core @tiptap/starter-kit @tiptap/pm prosemirror-schema-basic
// Uso: node teste_caixa.cjs <pasta com node_modules>   (CHROME=/caminho/do/chrome se não for o padrão)
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const deps=path.resolve(process.argv[2]||'.')
const need=name=>require(require.resolve(name,{paths:[deps,...(process.env.NODE_PATH||'').split(path.delimiter).filter(Boolean)]}))
const ctx=vm.createContext({URL})
vm.runInContext(fs.readFileSync(path.join(__dirname,'core.js'),'utf8'),ctx)
const source=ctx.chatWrite.toString()
const exact=s=>s.normalize('NFC').replace(/[\s\u200b\ufeff]+/g,'')
const soft=s=>exact(s.replace(/(\*\*|__|~~)(?=\S)(.+?)(?<=\S)\1/g,'$2').replace(/(\*|_|`)(?=\S)(.+?)(?<=\S)\1/g,'$2'))

const first='[Ponte · Guilherme (ChatGPT) para Ronan (Claude) · repassado pelo Gustavo]\n\n'+
  'Ronan, três pontos sobre a **pescaria** de hoje:\n\n## Lista\n\n- Pescar 300 peixes no lago.\n- Guardar 1.000 no banco.\n\n1. Cozinhar 30 de cada vez.\n2. Vender o resto.\n\n'+
  'O saldo ficou em -3,00 de ouro, com +5 de bônus e 2*3 de multiplicador.\n\n'+
  ('Um parágrafo comprido com acentuação: ação, coração, você, às vezes, não é? '.repeat(12)+'\n\n').repeat(3)+'Fecho aqui. — Guilherme'
// A segunda só muda um número: 300 vira 30.
const second=first.replace('Pescar 300','Pescar 30')
// Trocas pequenas que um editor defeituoso poderia fazer. Nenhuma pode ser aceita como texto correto.
const damage=[['-3,00','300'],['-3,00','3,00'],['-3,00','-300'],['1.000','1000'],['+5','5'],['Pescar 300','Pescar 30'],['2*3','23'],['saldo ficou','saldoficou'],['de ouro','de ou ro']]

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
    // A página monta a caixa pedida no endereço (#tipo) e sempre traz caixas de notas à vista, depois da caixa de mensagem.
    fs.writeFileSync(path.join(work,'pagina.html'),`<!doctype html><meta charset="utf-8"><body style="margin:20px">
      <div id="historico" style="height:120px">histórico da conversa</div>
      <textarea style="display:none">caixa escondida</textarea>
      <div contenteditable="true" style="width:80px;height:20px">busca</div>
      <div id="host" style="width:600px;min-height:40px;border:1px solid"></div>
      <div id="host2" style="width:600px;border:1px dashed"></div>
      <textarea id="notas" style="width:600px;height:60px"></textarea>
      <div id="bloco" contenteditable="true" style="width:600px;min-height:40px;border:1px dotted"></div>
      <script src="pacote.js"></script><script>
      const kind=location.hash.slice(1),host=document.getElementById('host'),host2=document.getElementById('host2')
      const add=(where,tag,css)=>{const e=document.createElement(tag);e.style.cssText=css;where.append(e);return e}
      window.inside=()=>''
      window.notes=()=>document.getElementById('notas').value+document.getElementById('bloco').innerText.trim()
      if(kind==='claude') window.inside=window.tiptap(host)
      if(kind==='gpt'){const box=add(host,'div','min-height:40px');box.id='prompt-textarea';window.inside=window.pm(box)}
      if(kind==='gpt-antigo'){const box=add(host,'textarea','width:600px;height:60px');box.id='prompt-textarea';window.inputs=0;box.addEventListener('input',()=>window.inputs++);window.inside=()=>box.value}
      if(kind==='duas'){const a=window.tiptap(host),b=window.tiptap(host2);window.inside=()=>a()+b();window.one=a;window.two=b}
      if(kind.startsWith('defeito')){
        // Editor de mentira que aceita a colagem mas troca um pedaço do texto.
        const [from,to]=JSON.parse(decodeURIComponent(kind.slice(8)))
        const box=add(host,'div','min-height:40px');box.className='ProseMirror';box.contentEditable='true'
        box.addEventListener('paste',event=>{event.preventDefault();box.innerText=event.clipboardData.getData('text/plain').replace(from,to)})
        window.inside=()=>box.innerText
      }
      </script>`)
    const {chromium}=need('playwright')
    const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'chrome'}),args:['--no-sandbox']})
    const open=async(hash,world)=>{
      const page=await browser.newPage()
      await page.goto('file://'+path.join(work,'pagina.html')+'#'+hash)
      const cdp=await page.context().newCDPSession(page)
      let contextId
      if(world==='ISOLATED'){
        const {frameTree}=await cdp.send('Page.getFrameTree')
        contextId=(await cdp.send('Page.createIsolatedWorld',{frameId:frameTree.frame.id,worldName:'ponte'})).executionContextId
      }
      const write=async(text,kind)=>{
        const expression='('+source+')('+JSON.stringify(text)+','+JSON.stringify(kind)+')'
        if(world==='MAIN') return page.evaluate(expression)
        const reply=await cdp.send('Runtime.evaluate',{contextId,expression,awaitPromise:true,returnByValue:true})
        assert.equal(reply.exceptionDetails,undefined,JSON.stringify(reply.exceptionDetails))
        return reply.result.value
      }
      const aim=async()=>{
        const expression='('+ctx.chatAim.toString()+')(location.origin,location.pathname)'
        if(world==='MAIN') return page.evaluate(expression)
        return (await cdp.send('Runtime.evaluate',{contextId,expression,returnByValue:true})).result.value
      }
      return {page,write,aim}
    }
    try{
      for(const world of ['ISOLATED','MAIN']){
        // 1. Caixas de mensagem aceitas: o texto entra inteiro, com números e sinais, e as notas ficam intactas.
        for(const [hash,kind] of [['gpt','gpt'],['gpt-antigo','gpt'],['claude','claude']]){
          const {page,write}=await open(hash,world)
          const one=await write(first,kind)
          assert.equal(one.ok,true,hash+' '+world+' 1: '+JSON.stringify(one))
          let inside=await page.evaluate('window.inside()')
          assert.ok(exact(inside)===exact(first)||soft(inside)===soft(first),hash+' '+world+': o texto dentro do editor não bate')
          for(const piece of ['-3,00','1.000','+5','2*3','300','30']) assert.ok(inside.includes(piece),hash+' '+world+': faltou '+piece)
          assert.ok(inside.split('\n').filter(Boolean).length>=8,hash+' '+world+': os parágrafos não ficaram separados')
          assert.equal(await page.evaluate('window.notes()'),'',hash+' '+world+': escreveu nas notas')
          assert.equal(await page.evaluate('!!document.getElementById("ponte-moldura")'),true)
          // 2. A caixa já tem a primeira mensagem, com 300. A segunda, com 30, não pode ser misturada nem trocar nada.
          const two=await write(second,kind)
          assert.deepEqual(two,{ok:false,changed:false,how:'ocupada'},hash+' '+world+' 2: '+JSON.stringify(two))
          assert.equal(await page.evaluate('window.inside()'),inside,hash+' '+world+': a caixa ocupada foi alterada')
          if(hash==='gpt-antigo') assert.equal(await page.evaluate('window.inputs'),1)
          console.log('ok',hash.padEnd(11),world.padEnd(9),'caminho:',one.how)
          await page.close()
        }
        // 3. Página sem a caixa de mensagem daquele site, só com notas, ou tipo desconhecido: não escreve.
        // (A caixa do ChatGPT também é um ProseMirror; quem separa os dois sites é o endereço da aba, em identify.)
        for(const [hash,kind] of [['claude','gpt'],['gpt','outro'],['so-notas','gpt'],['so-notas','claude']]){
          const {page,write}=await open(hash,world)
          assert.deepEqual(await write(first,kind),{ok:false,changed:false,how:'sem caixa'},hash+' como '+kind+' '+world)
          assert.equal(await page.evaluate('window.inside()+window.notes()'),'',hash+' como '+kind+' '+world+': escreveu onde não devia')
          await page.close()
        }
        console.log('ok sem a caixa certa   ',world.padEnd(9),'não escreve em notas nem na caixa do outro site')
        // 4. Duas caixas possíveis à vista: na dúvida, não escreve em nenhuma.
        {
          const {page,write}=await open('duas',world)
          assert.deepEqual(await write(first,'claude'),{ok:false,changed:false,how:'mais de uma caixa'})
          assert.equal(await page.evaluate('window.inside()+window.notes()'),'')
          await page.close()
        }
        console.log('ok duas caixas         ',world.padEnd(9),'não escreve')
        // 5. Editor que troca sinal, vírgula, ponto ou um dígito: a conferência não aceita como correto.
        for(const pair of damage){
          const {page,write}=await open('defeito:'+encodeURIComponent(JSON.stringify(pair)),world)
          const reply=await write(first,'claude')
          assert.deepEqual([reply.ok,reply.changed],[false,true],'defeito '+pair.join(' → ')+' '+world+': '+JSON.stringify(reply))
          await page.close()
        }
        console.log('ok texto alterado      ',world.padEnd(9),damage.map(pair=>pair.join('→')).join('  '))
        // 6. 0.2.4: quando a escolha automática recusa, o Gustavo aponta a caixa com um clique e só ela recebe o texto.
        {
          const {page,write,aim}=await open('duas',world)
          assert.deepEqual(await write(first,'claude'),{ok:false,changed:false,how:'mais de uma caixa'})
          assert.equal(await aim(),'armada')
          // Clique fabricado por script não marca a caixa. Clique de verdade fora de caixa de texto também não.
          await page.evaluate(()=>document.querySelector('#host .ProseMirror').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true})))
          await page.click('#historico')
          assert.equal(await page.evaluate('document.querySelectorAll("[data-ponte-caixa]").length'),0)
          await page.click('#host .ProseMirror')
          assert.equal(await page.evaluate('document.querySelector("#host .ProseMirror").hasAttribute("data-ponte-caixa")'),true)
          assert.equal(await page.evaluate('!!document.getElementById("ponte-moldura")'),true)
          const reply=await write(first,'claude')
          assert.equal(reply.ok,true,'caixa apontada '+world+': '+JSON.stringify(reply))
          const got=await page.evaluate('window.one()')
          assert.ok(exact(got)===exact(first)||soft(got)===soft(first),'caixa apontada '+world+': o texto não bate')
          assert.equal(await page.evaluate('window.two()+window.notes()'),'','caixa apontada '+world+': escreveu fora da caixa clicada')
          // Duas marcas na página, por qualquer motivo: a marca deixa de valer e a escolha automática volta a recusar.
          await page.evaluate(()=>document.querySelector('#host2 .ProseMirror').setAttribute('data-ponte-caixa','1'))
          assert.deepEqual(await write(second,'claude'),{ok:false,changed:false,how:'mais de uma caixa'})
          assert.equal(await page.evaluate('window.two()+window.notes()'),'')
          await page.close()
        }
        console.log('ok caixa apontada      ',world.padEnd(9),'só a caixa clicada recebe o texto')
      }
    }finally{await browser.close()}
  }finally{fs.rmSync(work,{recursive:true,force:true})}
  console.log('OK: chatWrite só escreve na caixa de mensagem certa, vazia, e só aceita o texto exato.')
}
main().catch(error=>{console.error(error);process.exitCode=1})
