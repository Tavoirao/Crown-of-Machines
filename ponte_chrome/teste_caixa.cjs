// Testa chatWrite, chatAim e chatDisarm em caixas de mensagem de verdade, num Chrome sem janela. NÃO abre os sites dos chats.
// Editores usados: ProseMirror, Tiptap (que é um ProseMirror) e textarea.
// Regra: a Ponte só escreve na caixa que o Gustavo mostrou com um clique naquela conversa. Sem clique, não escreve em lugar nenhum.
// Desde a 0.2.7 a escolha é o próprio elemento clicado. Uma cópia dele, mesmo com todos os atributos, não vale.
// Cada página tem também caixas de notas. Cada caso roda nos dois "mundos" em que a extensão pode rodar (ISOLATED e MAIN).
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
const none={ok:false,changed:false,how:'sem caixa'}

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
      window.tiptap=el=>{const e=new Editor({element:el,extensions:[StarterKit]});const read=()=>e.getText({blockSeparator:'\\n'});read.clear=()=>e.commands.clearContent();read.put=t=>e.commands.setContent(t);return read}
      window.pm=el=>{const v=new EditorView({mount:el},{state:EditorState.create({schema})});const read=()=>v.state.doc.textBetween(0,v.state.doc.content.size,'\\n');read.clear=()=>v.dispatch(v.state.tr.delete(0,v.state.doc.content.size));return read}`)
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
      if(kind==='gpt-antigo'){const box=add(host,'textarea','width:600px;height:60px');box.id='prompt-textarea';window.inputs=0;box.addEventListener('input',()=>window.inputs++);window.inside=()=>box.value;window.inside.clear=()=>{box.value=''};window.inside.put=t=>{box.value=t}}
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
    // O proxy morto garante que este Chrome não abre conexão com site nenhum, nem para adiantar uma conexão. As páginas vêm deste arquivo.
    const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'chrome'}),args:['--no-sandbox','--proxy-server=http://127.0.0.1:9']})
    // Com "base", a mesma página é servida num endereço https de mentira, para o teste poder trocar de conversa com pushState.
    const open=async(hash,world,base)=>{
      const page=await browser.newPage()
      if(base) await page.route('https://ponte.test/**',route=>route.fulfill(route.request().url().endsWith('pacote.js')
        ?{contentType:'text/javascript',body:fs.readFileSync(path.join(work,'pacote.js'),'utf8')}
        :{contentType:'text/html; charset=utf-8',body:fs.readFileSync(path.join(work,'pagina.html'),'utf8')}))
      await page.goto((base||'file://'+path.join(work,'pagina.html'))+'#'+hash)
      const cdp=await page.context().newCDPSession(page)
      let contextId
      if(world==='ISOLATED'){
        const {frameTree}=await cdp.send('Page.getFrameTree')
        contextId=(await cdp.send('Page.createIsolatedWorld',{frameId:frameTree.frame.id,worldName:'ponte'})).executionContextId
      }
      // Roda uma expressão no mesmo mundo em que a extensão rodaria.
      const run=async expression=>{
        if(world==='MAIN') return page.evaluate(expression)
        const reply=await cdp.send('Runtime.evaluate',{contextId,expression,awaitPromise:true,returnByValue:true})
        assert.equal(reply.exceptionDetails,undefined,JSON.stringify(reply.exceptionDetails))
        return reply.result.value
      }
      const write=(text,kind,origin,where)=>run('('+source+')('+JSON.stringify(text)+','+JSON.stringify(kind)+(origin?','+JSON.stringify(origin)+','+JSON.stringify(where):'')+')')
      // Faz as vezes do painel da Ponte: guarda os avisos da página e responde ao clique dizendo se o pedido ainda está esperando (ack).
      // limit encurta o prazo do pedido. where arma o pedido para outra conversa que não a da página.
      // blind esconde do script o aviso de troca de conversa do navegador, para testar a conferência feita na hora do clique.
      const aim=({ack=true,limit,where,blind}={})=>run('globalThis.chrome=globalThis.chrome||{};globalThis.__avisos=[];'+(blind?'globalThis.navigation=undefined;':'')+
        'chrome.runtime={sendMessage:async m=>{globalThis.__avisos.push(m.ponte+(m.motivo?":"+m.motivo:"")+(m.ponte==="mudou"?(m.tocou?":tocou":":sozinha"):"@"+m.pedido));return {ok:'+ack+'}}};'+
        '('+ctx.chatAim.toString()+')(location.origin,'+(where?JSON.stringify(where):'location.pathname')+',"p1"'+(limit?','+limit:'')+')')
      const sent=()=>run('JSON.stringify(globalThis.__avisos||[])').then(JSON.parse)
      const disarm=clear=>run('('+ctx.chatDisarm.toString()+')('+!!clear+')')
      // A marca é posta depois da resposta do painel, então a contagem espera um instante.
      const marks=async()=>{await page.waitForTimeout(120);return page.evaluate('document.querySelectorAll("[data-ponte-caixa]").length')}
      // O que o Gustavo faz na primeira vez: a Ponte pede, ele clica dentro da caixa.
      const choose=async selector=>{assert.equal(await aim(),'armada');await page.click(selector);assert.equal(await marks(),1,'o clique em '+selector+' não marcou a caixa')}
      const empty=async label=>assert.equal(await page.evaluate('window.inside()+window.notes()'),'',label)
      // O que o painel reaberto pergunta à página: a vigia daquela escrita continua olhando? Se avisou, o que viu?
      const seen=vez=>run('('+ctx.chatSeen.toString()+')('+JSON.stringify(vez)+')')
      return {page,write,aim,disarm,marks,sent,run,choose,empty,seen}
    }
    try{
      for(const world of ['ISOLATED','MAIN']){
        // 1. Primeiro uso em cada tipo de caixa. Antes do clique, nada é escrito, mesmo com uma caixa só à vista.
        //    Depois do clique, o texto entra inteiro, com números e sinais, e as notas ficam intactas.
        for(const [hash,kind,box] of [['gpt','gpt','#prompt-textarea'],['gpt-antigo','gpt','#prompt-textarea'],['claude','claude','#host .ProseMirror']]){
          const {page,write,marks,choose,empty}=await open(hash,world)
          assert.deepEqual(await write(first,kind),none,hash+' '+world+': escreveu sem a caixa ter sido mostrada')
          await empty(hash+' '+world+': escreveu antes do clique')
          await choose(box)
          await empty(hash+' '+world+': o clique sozinho escreveu alguma coisa')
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
          // 3. Depois de enviada a primeira (a caixa esvazia), o repasse seguinte usa a mesma caixa sem pedir outro clique.
          await page.evaluate('window.inside.clear()')
          const three=await write(second,kind)
          assert.equal(three.ok,true,hash+' '+world+' 3: '+JSON.stringify(three))
          inside=await page.evaluate('window.inside()')
          assert.ok(exact(inside)===exact(second)||soft(inside)===soft(second),hash+' '+world+': o segundo texto não bate')
          assert.equal(await marks(),1)
          assert.equal(await page.evaluate('window.notes()'),'')
          console.log('ok',hash.padEnd(11),world.padEnd(9),'primeiro uso pede o clique, depois reutiliza a caixa. caminho:',one.how)
          await page.close()
        }
        // 4. Sem clique, a Ponte não escreve em lugar nenhum, seja qual for a página e o chat de destino.
        for(const [hash,kind] of [['gpt','gpt'],['claude','claude'],['claude','gpt'],['gpt','outro'],['so-notas','gpt'],['so-notas','claude'],['duas','claude']]){
          const {page,write,empty}=await open(hash,world)
          assert.deepEqual(await write(first,kind),none,hash+' como '+kind+' '+world)
          await empty(hash+' como '+kind+' '+world+': escreveu onde não devia')
          await page.close()
        }
        console.log('ok sem clique          ',world.padEnd(9),'não escreve em lugar nenhum')
        // 5. Editor que troca sinal, vírgula, ponto ou um dígito: a conferência não aceita como correto.
        for(const pair of damage){
          const {page,write,choose}=await open('defeito:'+encodeURIComponent(JSON.stringify(pair)),world)
          await choose('#host .ProseMirror')
          const reply=await write(first,'claude')
          assert.deepEqual([reply.ok,reply.changed],[false,true],'defeito '+pair.join(' → ')+' '+world+': '+JSON.stringify(reply))
          await page.close()
        }
        console.log('ok texto alterado      ',world.padEnd(9),damage.map(pair=>pair.join('→')).join('  '))
        // 6. O clique que mostra a caixa. Página com dois editores do mesmo tipo e caixas de notas.
        {
          const {page,write,aim,disarm,marks,sent}=await open('duas',world)
          assert.deepEqual(await write(first,'claude'),none)
          assert.equal(await aim(),'armada')
          // Clique fabricado por script não marca a caixa. Clique de verdade fora de caixa de texto também não.
          await page.evaluate(()=>document.querySelector('#host .ProseMirror').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,composed:true})))
          await page.click('#historico')
          assert.equal(await marks(),0)
          assert.deepEqual(await sent(),[])
          await page.click('#host .ProseMirror')
          assert.equal(await marks(),1)
          assert.equal(await page.evaluate('document.querySelector("#host .ProseMirror").hasAttribute("data-ponte-caixa")'),true)
          // A página perguntou ao painel antes de marcar e avisou depois. Tudo com o código do pedido.
          assert.deepEqual(await sent(),['clique@p1','caixa@p1'])
          // A moldura só aparece depois de o texto ser conferido, não no clique.
          assert.equal(await page.evaluate('!!document.getElementById("ponte-moldura")'),false)
          const reply=await write(first,'claude')
          assert.equal(reply.ok,true,'caixa mostrada '+world+': '+JSON.stringify(reply))
          assert.equal(await page.evaluate('!!document.getElementById("ponte-moldura")'),true)
          const got=await page.evaluate('window.one()')
          assert.ok(exact(got)===exact(first)||soft(got)===soft(first),'caixa mostrada '+world+': o texto não bate')
          assert.equal(await page.evaluate('window.two()+window.notes()'),'','caixa mostrada '+world+': escreveu fora da caixa clicada')
          // Um pedido vale para um clique só: depois dele, clicar nas notas não muda a caixa escolhida.
          await page.click('#host2 .ProseMirror')
          assert.equal(await marks(),1)
          assert.equal(await page.evaluate('document.querySelector("#host2 .ProseMirror").hasAttribute("data-ponte-caixa")'),false)
          // A marca copiada para outro campo não vale nada: o que vale é o elemento clicado.
          // A marca indevida é apagada, o texto não entra lá, e a caixa escolhida continua sendo a mesma (aqui, ainda ocupada).
          await page.evaluate(()=>document.querySelector('#host2 .ProseMirror').setAttribute('data-ponte-caixa',location.origin+location.pathname))
          assert.deepEqual(await write(second,'claude'),{ok:false,changed:false,how:'ocupada'})
          assert.equal(await marks(),1)
          assert.equal(await page.evaluate('document.querySelector("#host2 .ProseMirror").hasAttribute("data-ponte-caixa")'),false)
          assert.equal(await page.evaluate('window.two()+window.notes()'),'')
          // Quem escolhe é o Gustavo: se ele clicar no campo de notas com o pedido esperando, é lá que o texto entra.
          // Para trocar, ele vincula a conversa de novo (que apaga a escolha) ou descarta com NÃO ENVIEI.
          await disarm(true)
          assert.equal(await aim(),'armada')
          await page.click('#notas')
          assert.equal(await marks(),1)
          assert.equal((await write(second,'claude')).ok,true)
          assert.ok(exact(await page.evaluate('document.getElementById("notas").value'))===exact(second))
          await page.close()
        }
        console.log('ok caixa mostrada      ',world.padEnd(9),'só a caixa clicada recebe o texto')
        // Caso da revisão da 0.2.6: a página troca a caixa escolhida sem mudar de endereço.
        // Um elemento novo, ou uma cópia com todos os atributos, não é a caixa que o Gustavo mostrou: a Ponte não escreve e pede o clique de novo.
        for(const [hash,kind,box] of [['gpt-antigo','gpt','#prompt-textarea'],['claude','claude','#host .ProseMirror']]) for(const how of ['novo','copia']){
          const {page,write,marks,choose}=await open(hash,world)
          await choose(box)
          assert.equal((await write(first,kind)).ok,true)
          await page.evaluate('window.inside.clear()')
          await page.evaluate(([box,how])=>{
            const old=document.querySelector(box)
            const fresh=how==='copia'?old.cloneNode(true):document.createElement(old.tagName)
            if(how==='novo'){fresh.id=old.id;fresh.className=old.className;fresh.style.cssText=old.style.cssText||'min-height:40px';if(old.isContentEditable) fresh.contentEditable='true'}
            if('value' in fresh) fresh.value=''
            old.replaceWith(fresh)
            window.inside=()=>('value' in fresh?fresh.value:fresh.innerText).trim()
          },[box,how])
          // A cópia carrega a marca visível. Ela não vale, e some na primeira tentativa.
          assert.equal(await marks(),how==='copia'?1:0)
          assert.deepEqual(await write(second,kind),none,hash+' '+how+' '+world+': escreveu na caixa trocada sem clique')
          assert.equal(await page.evaluate('window.inside()+window.notes()'),'',hash+' '+how+' '+world)
          assert.equal(await marks(),0)
          // Com o clique na caixa que está na página agora, o texto entra nela.
          await choose(box)
          const reply=await write(second,kind)
          assert.equal(reply.changed,true,hash+' '+how+' '+world+': '+JSON.stringify(reply))
          assert.ok((await page.evaluate('window.inside()')).includes('Pescar 30 peixes'))
          assert.equal(await page.evaluate('window.notes()'),'')
          await page.close()
        }
        console.log('ok caixa trocada       ',world.padEnd(9),'elemento novo ou cópia com os mesmos atributos pede outro clique')
        // Casos da revisão da 0.2.7: a página reage ao foco ou à própria escrita, com a caixa já escolhida e vazia.
        for(const [hash,kind,box] of [['gpt-antigo','gpt','#prompt-textarea'],['claude','claude','#host .ProseMirror']]) for(const how of ['recusa','rascunho ao focar','troca ao focar','troca na escrita']) for(const late of [0,25]){
          // late: a página reage na hora (0) ou um instante depois, como faz um aplicativo que redesenha a tela.
          if(how==='recusa'&&hash!=='gpt-antigo') continue
          const {page,write,choose}=await open(hash,world)
          await choose(box)
          assert.equal((await write(first,kind)).ok,true)
          await page.evaluate('window.inside.clear()')
          await page.evaluate(([box,how,late])=>{
            const el=document.querySelector(box)
            const soon=act=>late?setTimeout(act,late):act()
            document.activeElement?.blur()
            window.focos=window.entradas=0
            // A página põe no lugar uma cópia vazia da caixa, com todos os atributos.
            const swap=()=>{
              const next=el.cloneNode(true)
              if('value' in next) next.value='';else next.replaceChildren()
              el.replaceWith(next)
              window.inside=()=>('value' in next?next.value:next.innerText).trim()
            }
            el.addEventListener('focus',()=>{
              window.focos++
              if(how==='rascunho ao focar') soon(()=>window.inside.put('Texto restaurado pela página'))
              if(how==='troca ao focar') soon(swap)
            },{once:true})
            el.addEventListener('input',()=>{window.entradas++;if(how==='recusa') soon(()=>{el.value=''})})
            // No textarea, a troca vem no evento de entrada. No editor rico, na primeira mudança do conteúdo.
            if(how==='troca na escrita'){
              if('value' in el) el.addEventListener('input',()=>soon(swap),{once:true})
              else new MutationObserver((list,observer)=>{observer.disconnect();soon(swap)}).observe(el,{childList:true,subtree:true,characterData:true})
            }
          },[box,how,late])
          const reply=await write(second,kind),label=hash+' '+how+(late?' (atrasada)':'')+' '+world+': '+JSON.stringify(reply)
          assert.equal(await page.evaluate('window.focos'),1,label+' (o foco não disparou)')
          const inside=await page.evaluate('window.inside()')
          if(how==='recusa'){
            // A página recusou a entrada e limpou a caixa: uma escrita só, e a Ponte não diz que deu certo.
            assert.deepEqual(reply,{ok:false,changed:false,how:'textarea'},label)
            assert.equal(await page.evaluate('window.entradas'),1,label);assert.equal(inside,'',label)
          }
          if(how==='rascunho ao focar'){
            // O rascunho que a página restaurou no foco fica como está, e nada é escrito.
            assert.deepEqual(reply,{ok:false,changed:false,how:'ocupada'},label)
            assert.equal(inside,'Texto restaurado pela página',label);assert.equal(await page.evaluate('window.entradas'),0,label)
          }
          if(how==='troca ao focar'){
            // A caixa foi trocada antes da escrita: nada é escrito, e a Ponte pede nova escolha.
            assert.deepEqual(reply,none,label)
            assert.equal(inside,'',label);assert.equal(await page.evaluate('window.entradas'),0,label)
          }
          if(how==='troca na escrita'){
            // A caixa foi trocada depois da escrita: não é sucesso, e a caixa que ficou na página está vazia.
            assert.deepEqual(reply,{ok:false,changed:true,how:'trocada'},label)
            assert.equal(inside,'',label)
            if(hash==='gpt-antigo') assert.equal(await page.evaluate('window.entradas'),1,label)
          }
          assert.equal(await page.evaluate('window.notes()'),'',label)
          await page.close()
        }
        console.log('ok reação da página    ',world.padEnd(9),'rascunho no foco fica intacto, e caixa trocada no foco ou na escrita não vira sucesso')
        // Casos da revisão da 0.2.8: a caixa muda depois de o texto ter sido conferido. A Ponte continua olhando a caixa escolhida,
        // avisa uma vez, não escreve de novo e não adivinha o motivo. Só diz se houve ou não um toque de verdade na página.
        for(const [hash,kind,box] of [['gpt-antigo','gpt','#prompt-textarea'],['claude','claude','#host .ProseMirror']]){
          const expected={'vazia':['mudou:vazia:sozinha'],'outro texto':['mudou:outro:sozinha'],'trocada':['mudou:trocada:sozinha'],'digitado':['mudou:outro:tocou'],'notas':[],'vigia parada':['mudou:parou:sozinha'],'outra conversa':['mudou:conversa:sozinha'],'prazo':['mudou:prazo:sozinha'],'olhada na hora':['mudou:vazia:sozinha']}
          for(const how of Object.keys(expected)){
            const site='https://ponte.test',label=hash+' '+how+' '+world
            const {page,write,choose,disarm,sent,seen,run}=await open(hash,world,how==='outra conversa'?site+'/chat/a':undefined)
            await choose(box)
            const reply=how==='outra conversa'?await write(first,kind,site,'/chat/a'):await write(first,kind)
            assert.equal(reply.ok,true,label);assert.ok(reply.vez,label+': a escrita conferida não devolveu o código da vigia')
            const told=async()=>(await sent()).filter(line=>line.startsWith('mudou'))
            await page.waitForTimeout(250)
            assert.deepEqual(await told(),[],label+': avisou sem a caixa ter mudado')
            // 0.2.11: a página responde ao painel reaberto. Com a vigia olhando, é só isso que ela diz. Código de outra escrita não vale.
            assert.deepEqual(await seen(reply.vez),{on:true},label+': a vigia não se apresentou')
            assert.deepEqual(await seen('codigo-de-outra-escrita'),{on:false},label+': respondeu por outra escrita')
            if(how==='vazia') await page.evaluate('window.inside.clear()')
            if(how==='outro texto') await page.evaluate('window.inside.clear();window.inside.put("Rascunho que a página pôs")')
            if(how==='trocada') await page.evaluate(box=>{const el=document.querySelector(box);el.replaceWith(el.cloneNode(true))},box)
            if(how==='digitado'){await page.click(box);await page.keyboard.type(' e mais isto')}
            if(how==='notas') await page.fill('#notas','Anotação à parte')
            if(how==='vigia parada'){await disarm(false);await page.evaluate('window.inside.clear()')}
            if(how==='outra conversa'){await page.evaluate(()=>history.pushState({},'','/chat/b'));await page.evaluate('window.inside.clear()')}
            // 0.2.12: a vigia não para calada. Mandada parar, fora da conversa ou passados os 10 minutos (aqui o relógio da página é adiantado), ela avisa que parou.
            if(how==='prazo') await run('Date.now=()=>'+(Date.now()+700000)+';0')
            // 0.2.11: o painel reaberto pergunta no mesmo instante em que a caixa esvazia, antes da olhada seguinte da vigia.
            // A resposta já traz a mudança, e o aviso sai uma vez só.
            if(how==='olhada na hora') assert.deepEqual(await run('document.querySelector('+JSON.stringify(box)+').'+(kind==='gpt'?'value':'innerHTML')+'="";('+ctx.chatSeen.toString()+')('+JSON.stringify(reply.vez)+')'),
              {on:false,why:'vazia',touched:false},label+': a resposta não trouxe a mudança que acabou de acontecer')
            await page.waitForTimeout(350)
            assert.deepEqual(await told(),expected[how],label)
            // O que a vigia viu fica guardado na página, igual ao aviso que ela mandou. Sem mudança, ela continua olhando.
            // Vigia que parou sem ver mudança: não está olhando, e o motivo de ter parado fica guardado do mesmo jeito.
            const [,why,touch]=(expected[how][0]||'').split(':')
            assert.deepEqual(await seen(reply.vez),why?{on:false,why,touched:touch==='tocou'}:{on:how==='notas'},label+': resposta ao painel reaberto')
            // A Ponte não escreveu de novo: a caixa está como a página ou o Gustavo deixou.
            if(how==='vazia') assert.equal(await page.evaluate('window.inside()'),'',label)
            if(how==='outro texto') assert.equal(await page.evaluate('window.inside()'),'Rascunho que a página pôs',label)
            // Um aviso só: outra mudança depois do primeiro não gera mais nada.
            if(how==='vazia'){
              await page.evaluate('window.inside.put("Outra mudança, depois do aviso")')
              await page.waitForTimeout(250)
              assert.deepEqual(await told(),expected[how],label+': avisou duas vezes')
            }
            await page.close()
          }
        }
        console.log('ok caixa vigiada       ',world.padEnd(9),'mudança depois do Pronto gera um aviso só, sem nova escrita')
        // 7. Casos da revisão da 0.2.4: pedido cancelado, painel sem pedido esperando e vínculo refeito. Clique atrasado nas notas não marca nada.
        {
          const {page,write,aim,disarm,marks,sent,empty}=await open('duas',world)
          assert.equal(await aim(),'armada')
          await disarm(false)
          await page.click('#host2 .ProseMirror')
          assert.equal(await marks(),0,'pedido cancelado '+world)
          assert.deepEqual(await sent(),[],'pedido cancelado '+world+': a página ainda falou com o painel')
          // O painel responde que não há pedido esperando: o clique não marca nada, e o pedido não vale para um segundo clique.
          assert.equal(await aim({ack:false}),'armada')
          await page.click('#host2 .ProseMirror')
          assert.equal(await marks(),0,'painel sem pedido '+world)
          await page.click('#host .ProseMirror')
          assert.deepEqual(await sent(),['clique@p1'])
          assert.deepEqual(await write(first,'claude'),none)
          await empty('pedido recusado '+world)
          // Um pedido novo substitui o antigo: um clique gera uma pergunta só.
          assert.equal(await aim(),'armada')
          assert.equal(await aim(),'armada')
          await page.click('#host .ProseMirror')
          assert.equal(await marks(),1)
          assert.deepEqual(await sent(),['clique@p1','caixa@p1'])
          // Vincular de novo ou descartar apaga também a caixa que já estava escolhida. O repasse seguinte volta a pedir o clique.
          await disarm(true)
          assert.equal(await marks(),0)
          assert.deepEqual(await write(first,'claude'),none)
          await empty('escolha apagada '+world)
          await page.close()
        }
        console.log('ok pedido cancelado    ',world.padEnd(9),'clique atrasado nas notas não marca nada')
        // 8. A conversa muda depois do pedido de clique. O pedido acaba na saída, e sair da conversa apaga a escolha.
        {
          const site='https://ponte.test'
          const {page,write,aim,marks,sent,empty}=await open('duas',world,site+'/chat/a')
          const go=to=>page.evaluate(to=>history.pushState({},'',to),to)
          // Sai e volta sem clicar. Na volta, o clique nas notas não marca nada.
          assert.equal(await aim(),'armada')
          await go('/chat/b');await go('/chat/a')
          await page.click('#host2 .ProseMirror')
          assert.equal(await marks(),0,'troca '+world+': o pedido antigo continuou valendo depois de ir e voltar')
          assert.deepEqual(await sent(),['fim:conversa@p1'])
          // Trocar o endereço no lugar (replaceState) também é trocar de conversa.
          assert.equal(await aim(),'armada')
          await page.evaluate(()=>history.replaceState({},'','/chat/c'))
          await page.click('#host2 .ProseMirror')
          assert.equal(await marks(),0,'troca '+world+': o pedido antigo valeu depois de o endereço ser trocado no lugar')
          assert.deepEqual(await sent(),['fim:conversa@p1'])
          await page.evaluate(()=>history.replaceState({},'','/chat/a'))
          // Mudar só o que vem depois de ? ou # não é trocar de conversa.
          assert.equal(await aim(),'armada')
          await go('/chat/a?x=1#y')
          assert.deepEqual(await sent(),[])
          // Sai e clica na outra conversa: nada é marcado, e a entrega para a conversa antiga é recusada.
          await go('/chat/b')
          await page.click('#host .ProseMirror')
          assert.equal(await marks(),0,'troca '+world+': marcou a caixa depois de a conversa mudar')
          assert.deepEqual(await write(first,'claude',site,'/chat/a'),{ok:false,changed:false,how:'perdida'})
          assert.equal(await aim({where:'/chat/a'}),'perdida')
          await empty('troca '+world)
          // Com um pedido novo na conversa certa, o clique vale.
          await go('/chat/a')
          assert.equal(await aim(),'armada')
          await page.click('#host .ProseMirror')
          assert.equal(await marks(),1)
          assert.equal((await write(first,'claude',site,'/chat/a')).ok,true)
          // Sair da conversa apaga a escolha. Na outra conversa a Ponte pede o clique de novo.
          await go('/chat/b')
          assert.equal(await marks(),0)
          assert.deepEqual(await write(second,'claude',site,'/chat/b'),none)
          assert.equal(await page.evaluate('window.two()+window.notes()'),'')
          await page.close()
        }
        // Numa página à parte, sem o aviso de troca de conversa do navegador: quem segura é a conferência do endereço na hora do clique.
        {
          const {page,aim,marks,sent}=await open('duas',world,'https://ponte.test/chat/a')
          assert.equal(await aim({blind:true}),'armada')
          await page.evaluate(()=>history.pushState({},'','/chat/b'))
          assert.deepEqual(await sent(),[])
          await page.click('#host .ProseMirror')
          assert.equal(await marks(),0,'troca '+world+': sem o aviso do navegador, marcou a caixa em outra conversa')
          assert.deepEqual(await sent(),['fim:conversa@p1'])
          await page.close()
        }
        console.log('ok troca de conversa   ',world.padEnd(9),'pedido antigo não marca nada, nem depois de ir e voltar')
        // 9. O prazo do pedido passa (aqui encurtado). A página avisa o painel, e um clique atrasado não marca nada.
        {
          const {page,aim,marks,sent}=await open('duas',world)
          assert.equal(await aim({limit:250}),'armada')
          await page.waitForTimeout(500)
          await page.click('#host2 .ProseMirror')
          assert.equal(await marks(),0,'prazo '+world)
          assert.deepEqual(await sent(),['fim:tempo@p1'])
          await page.close()
        }
        console.log('ok prazo do pedido     ',world.padEnd(9),'clique depois do prazo não marca nada')
      }
    }finally{await browser.close()}
  }finally{fs.rmSync(work,{recursive:true,force:true})}
  console.log('OK: a Ponte só escreve na caixa mostrada com um clique, vazia, e só aceita o texto exato.')
}
main().catch(error=>{console.error(error);process.exitCode=1})
