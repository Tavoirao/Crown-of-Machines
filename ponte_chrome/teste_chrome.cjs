// Carrega a Ponte num Chrome de teste e usa de ponta a ponta. NÃO abre os sites dos chats:
// páginas de mentira respondem em https://chatgpt.com/c/... e https://claude.ai/chat/... por interceptação. O conteúdo delas vem deste arquivo, não dos sites.
// Só neste teste a cópia da extensão ganha host_permissions, porque aqui ninguém clica no ícone para dar o activeTab.
// O que este teste NÃO cobre: o clique de verdade no ícone, o painel lateral e as páginas reais dos dois chats.
// Precisa, numa pasta à parte: npm i playwright esbuild @tiptap/core @tiptap/starter-kit @tiptap/pm prosemirror-schema-basic
// Uso: CHROME=/caminho/do/chrome-for-testing node teste_chrome.cjs <pasta com node_modules> [foto.png]
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const deps=path.resolve(process.argv[2]||'.'),shot=process.argv[3]
const need=name=>require(require.resolve(name,{paths:[deps,...(process.env.NODE_PATH||'').split(path.delimiter).filter(Boolean)]}))
const key=s=>s.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu,'')
const fromG='Ronan, minha sugestão para a pescaria:\n\n1. Pescar 300 peixes no lago.\n2. Cozinhar 30 de cada vez.\n\nO que você acha?'
const fromR='Guilherme, topo com um ajuste: cozinhar 30 e guardar 1.000 no banco. O saldo ficou em -3,00 de ouro.\n\nFechado assim?'
const fromJ='Pergunta igual para os dois: qual peixe rende mais ouro no leilão?'

async function main(){
  const work=fs.mkdtempSync(path.join(deps,'chrome-')),ext=path.join(work,'ponte')
  let context
  try{
    fs.mkdirSync(ext)
    for(const file of ['manifest.json','worker.js','core.js','ponte.html','ponte.js']) fs.copyFileSync(path.join(__dirname,file),path.join(ext,file))
    const manifest=JSON.parse(fs.readFileSync(path.join(ext,'manifest.json'),'utf8'))
    manifest.host_permissions=['https://chatgpt.com/*','https://claude.ai/*']
    fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify(manifest))
    fs.writeFileSync(path.join(work,'entrada.js'),`
      import {Editor} from '@tiptap/core'
      import StarterKit from '@tiptap/starter-kit'
      import {EditorState} from '@tiptap/pm/state'
      import {EditorView} from '@tiptap/pm/view'
      import {schema} from 'prosemirror-schema-basic'
      window.tiptap=el=>{const e=new Editor({element:el,extensions:[StarterKit]});const read=()=>e.getText({blockSeparator:'\\n'});read.clear=()=>e.commands.clearContent();return read}
      window.pm=el=>{const v=new EditorView({mount:el},{state:EditorState.create({schema})});const read=()=>v.state.doc.textBetween(0,v.state.doc.content.size,'\\n');read.clear=()=>v.dispatch(v.state.tr.delete(0,v.state.doc.content.size));return read}`)
    need('esbuild').buildSync({entryPoints:[path.join(work,'entrada.js')],bundle:true,outfile:path.join(work,'pacote.js'),logLevel:'error'})
    const bundle=fs.readFileSync(path.join(work,'pacote.js'),'utf8').replace(/<\/script/g,'<\\/script')
    const fake=kind=>({contentType:'text/html; charset=utf-8',body:`<!doctype html><meta charset="utf-8"><title>${kind}</title><body style="margin:20px">
      <div style="height:200px">conversa de mentira</div><div id="host" style="width:600px;min-height:40px;border:1px solid"></div><textarea id="notas" style="width:600px;height:60px"></textarea><div id="host2" style="width:600px;min-height:40px;border:1px dashed"></div>
      <script>${bundle}</script><script>
      const host=document.getElementById('host')
      window.other=()=>''
      if('${kind}'==='claude'){window.inside=window.tiptap(host);window.other=window.tiptap(document.getElementById('host2'))}
      else{const box=document.createElement('div');box.id='prompt-textarea';box.style.minHeight='40px';host.append(box);window.inside=window.pm(box)}
      </script>`})
    const {chromium}=need('playwright')
    context=await chromium.launchPersistentContext(path.join(work,'perfil'),{executablePath:process.env.CHROME,headless:true,acceptDownloads:true,
      // O proxy morto garante que este Chrome não abre conexão com os sites de verdade, nem para adiantar uma conexão.
      args:['--no-sandbox','--proxy-server=http://127.0.0.1:9','--disable-extensions-except='+ext,'--load-extension='+ext]})
    await context.route('https://chatgpt.com/**',route=>route.fulfill(fake('gpt')))
    await context.route('https://claude.ai/**',route=>route.fulfill(fake('claude')))
    const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:15000})
    const id=worker.url().split('/')[2]
    // Conversa nova, ainda sem endereço próprio: a Ponte não vincula. Ganhar o primeiro endereço definitivo, sem recarregar a página,
    // também não vincula sozinho. O vínculo só existe depois do pedido feito no endereço definitivo (aqui, no lugar do clique no ícone).
    const gpt=await context.newPage();await gpt.goto('https://chatgpt.com/')
    const claude=await context.newPage();await claude.goto('https://claude.ai/new')
    const bind=page=>worker.evaluate(async url=>{const [tab]=await chrome.tabs.query({url});await bind(tab)},page.url())
    const linked=async()=>Object.keys(await worker.evaluate(()=>chrome.storage.session.get(null))).filter(key=>key!=='notice').sort()
    for(const page of [gpt,claude]) await bind(page)
    assert.deepEqual(await linked(),[])
    await gpt.evaluate(()=>history.replaceState({},'','/c/abc-123'))
    await claude.evaluate(()=>history.pushState({},'','/chat/def-456'))
    assert.deepEqual(await linked(),[])
    for(const page of [gpt,claude]) await bind(page)
    assert.deepEqual(await linked(),['claude','gpt'])
    console.log('ok conversa nova só é vinculada depois de ter endereço próprio')
    const panel=await context.newPage()
    const errors=[]
    panel.on('pageerror',error=>errors.push(String(error)))
    await panel.setViewportSize({width:400,height:900})
    await panel.goto('chrome-extension://'+id+'/ponte.html')
    await panel.waitForSelector('#g2r:not([disabled])',{timeout:8000})
    const status=()=>panel.textContent('#status')
    const press=async(button,pattern)=>{
      await panel.bringToFront()
      await panel.click(button)
      await panel.waitForFunction(source=>new RegExp(source).test(document.getElementById('status').textContent),pattern.source,{timeout:8000})
    }
    const until=pattern=>panel.waitForFunction(source=>new RegExp(source).test(document.getElementById('status').textContent),pattern.source,{timeout:8000})
    const copy=async text=>{await panel.bringToFront();await panel.evaluate(value=>navigator.clipboard.writeText(value),text)}

    const logged=async()=>((await panel.evaluate(()=>chrome.storage.local.get('log'))).log||[]).length
    const send=page=>page.evaluate('window.inside.clear()')   // faz de conta que Gustavo enviou: a caixa esvazia
    const toR='[Ponte · Guilherme (ChatGPT) para Ronan (Claude) · repassado pelo Gustavo]'
    const toG='[Ponte · Ronan (Claude) para Guilherme (ChatGPT) · repassado pelo Gustavo]'
    // Na página de mentira do Claude há dois editores do mesmo tipo: a caixa de mensagem e um campo de notas.
    // No primeiro repasse de cada conversa a Ponte pede o clique, e só a caixa clicada recebe o texto.
    const marked=()=>claude.evaluate('document.querySelectorAll("[data-ponte-caixa]").length')
    const late=async()=>{await claude.click('#host2 .ProseMirror');await claude.waitForTimeout(300);assert.equal(await marked(),0)}
    // Casos da revisão da 0.2.4. Em todos, um clique atrasado nas notas não pode marcar nada.
    // (a) O pedido de clique é descartado com NÃO ENVIEI.
    await copy(fromG)
    await press('#g2r',/clique uma vez dentro da caixa de mensagem do Ronan/)
    await press('#no',/Descartada/)
    await late()
    // (b) A Ponte é fechada e aberta de novo com o pedido esperando. Ela não conhece mais o pedido, e o clique é ignorado.
    await copy(fromG)
    await press('#g2r',/clique uma vez dentro da caixa de mensagem do Ronan/)
    await panel.reload()
    await panel.waitForSelector('#no',{state:'visible',timeout:8000})
    await late()
    await press('#no',/Descartada/)
    console.log('ok pedido descartado e Ponte reaberta: o clique atrasado não marcou nada')
    // (c) A página do chat é recarregada com o pedido esperando. A Ponte troca o recado.
    await copy(fromG)
    await press('#g2r',/clique uma vez dentro da caixa de mensagem do Ronan/)
    await claude.reload()
    await until(/A página do Ronan carregou de novo/)
    console.log('ok a página recarregou com o pedido esperando:',await status())
    await late()
    await press('#no',/Descartada/)
    // (d) A conversa muda com o pedido esperando. A página avisa, a Ponte troca o recado, e o clique na volta não marca nada.
    await copy(fromG)
    await press('#g2r',/clique uma vez dentro da caixa de mensagem do Ronan/)
    await claude.evaluate(()=>history.pushState({},'','/chat/outra-conversa'))
    await until(/A aba do Ronan mudou ou fechou/)
    console.log('ok a conversa mudou com o pedido esperando:',await status())
    await claude.evaluate(()=>history.back())
    await claude.waitForURL('https://claude.ai/chat/def-456')
    await late()
    // De volta à conversa certa, "Repetir a entrega" faz um pedido novo, e o clique na caixa de mensagem vale.
    await panel.waitForSelector('#again:not([disabled])',{timeout:8000})
    await press('#again',/clique uma vez dentro da caixa de mensagem do Ronan/)
    assert.equal(await claude.evaluate('window.inside()+window.other()'),'')
    await claude.click('#host .ProseMirror')
    await until(/caixa do Ronan.*ENVIEI/)
    assert.equal(await marked(),1)
    assert.equal(key(await claude.evaluate('window.inside()')),key(toR+fromG))
    assert.equal(await gpt.evaluate('window.inside()'),'')
    assert.equal(await claude.evaluate('document.visibilityState'),'visible')
    assert.equal(await logged(),0)
    assert.equal(await panel.isDisabled('#g2r'),true)
    assert.equal(await claude.evaluate('!!document.getElementById("ponte-moldura")'),true)
    if(shot){await panel.bringToFront();await panel.screenshot({path:shot.replace(/\.png$/,'-espera.png'),fullPage:true})}
    console.log('ok Guilherme → Ronan, ainda sem registro:',await status())
    // Caso da revisão da 0.2.8, de ponta a ponta: a caixa esvazia depois do "Pronto", sem toque nenhum na página.
    // O recado muda, a Ponte não escreve de novo e nada é registrado até o ENVIEI.
    await send(claude)
    await until(/Atenção: a caixa do Ronan ficou vazia depois que eu escrevi, sem toque registrado na página/)
    assert.equal(await claude.evaluate('window.inside()+window.other()'),'')
    assert.equal(await logged(),0)
    console.log('ok a caixa mudou depois do Pronto:',await status())
    // Caso da revisão da 0.2.10: o painel é fechado e reaberto com a mensagem à espera. O aviso volta para a tela.
    const open=()=>panel.goto('chrome-extension://'+id+'/ponte.html')
    await panel.goto('about:blank')
    await open()
    await until(/^Atenção: a caixa do Ronan ficou vazia depois que eu escrevi, sem toque registrado na página.*Ficou uma mensagem sem confirmar, de Guilherme/)
    assert.equal(await logged(),0)
    console.log('ok painel reaberto, o aviso voltou:',await status())
    await press('#yes',/Registrada na Ponte/)
    assert.equal(await logged(),1)
    console.log('ok ENVIEI:',await status())

    await press('#g2r',/já foi passado/)
    console.log('ok repetição recusada:',await status())

    // Primeiro repasse para o Guilherme. A caixa do ChatGPT também só recebe texto depois do clique, mesmo sendo a única caixa de mensagem à vista.
    const wrong='Texto errado, com 300 no meio, que o Gustavo vai desistir de enviar.'
    const gmarked=()=>gpt.evaluate('document.querySelectorAll("[data-ponte-caixa]").length')
    await copy(wrong)
    await press('#r2g',/clique uma vez dentro da caixa de mensagem do Guilherme/)
    assert.equal(await gpt.evaluate('window.inside()+document.getElementById("notas").value'),'')
    await gpt.click('#prompt-textarea')
    await until(/caixa do Guilherme.*ENVIEI/)
    assert.equal(key(await gpt.evaluate('window.inside()')),key(toG+wrong))
    // NÃO ENVIEI descarta a mensagem e também a caixa escolhida no chat de destino. A escolha do outro chat continua.
    await press('#no',/Descartada/)
    assert.equal(await logged(),1)
    assert.equal(await gmarked(),0)
    assert.equal(await marked(),1)
    console.log('ok NÃO ENVIEI descartou também a caixa escolhida no ChatGPT:',await status())

    // O repasse seguinte pede o clique de novo. O texto descartado ficou na caixa do ChatGPT, e a resposta nova não pode ser misturada com ele.
    await copy(fromR)
    await press('#r2g',/clique uma vez dentro da caixa de mensagem do Guilherme/)
    await gpt.click('#prompt-textarea')
    await until(/já tem um texto/)
    assert.equal(key(await gpt.evaluate('window.inside()')),key(toG+wrong))
    console.log('ok caixa ocupada, nada misturado:',await status())
    await send(gpt)
    await press('#again',/caixa do Guilherme.*ENVIEI/)
    assert.equal(key(await gpt.evaluate('window.inside()')),key(toG+fromR))
    await send(gpt)
    await press('#yes',/Registrada na Ponte/)
    assert.equal(await logged(),2)
    console.log('ok Ronan → Guilherme depois de esvaziar a caixa:',await status())

    // A caixa apontada continua valendo no repasse seguinte: desta vez a Ponte não pede clique.
    const more='Ronan, mais uma: quantos peixes cabem no banco da guilda?'
    await copy(more)
    await press('#g2r',/caixa do Ronan.*ENVIEI/)
    assert.equal(key(await claude.evaluate('window.inside()')),key(toR+more))
    assert.equal(await claude.evaluate('window.other()'),'')
    // Painel fechado e reaberto sem a caixa ter mudado: a tela não afirma nada sobre a caixa, e a vigia da página continua valendo.
    await panel.goto('about:blank')
    await open()
    await until(/^Ficou uma mensagem sem confirmar, de Guilherme/)
    await panel.waitForSelector('#yes:not([disabled])',{timeout:8000})
    assert.equal(key(await claude.evaluate('window.inside()')),key(toR+more))
    await send(claude)
    await until(/^Atenção: a caixa do Ronan ficou vazia depois que eu escrevi, sem toque registrado na página/)
    console.log('ok painel reaberto, a vigia continuou:',await status())
    await press('#yes',/Registrada na Ponte/)
    assert.equal(await logged(),3)
    console.log('ok a caixa apontada continuou valendo:',await status())
    // Caso da revisão da 0.2.6: a página troca a caixa escolhida por uma cópia com todos os atributos, sem mudar de endereço.
    // A cópia não é a caixa que o Gustavo mostrou: a Ponte não escreve nela e pede o clique de novo.
    await claude.evaluate(()=>{const el=document.querySelector('#host .ProseMirror');el.replaceWith(el.cloneNode(true))})
    assert.equal(await marked(),1)
    const third='Ronan, a terceira: o banco da guilda guarda 1.000 peixes?'
    await copy(third)
    await press('#g2r',/clique uma vez dentro da caixa de mensagem do Ronan/)
    assert.equal(await claude.evaluate('document.querySelector("#host .ProseMirror").innerText.trim()+window.other()'),'')
    assert.equal(await marked(),0)
    // A página monta um editor novo no lugar. Com o clique nele, o texto entra.
    await claude.evaluate(()=>{const host=document.getElementById('host');host.replaceChildren();window.inside=window.tiptap(host)})
    await claude.click('#host .ProseMirror')
    await until(/caixa do Ronan.*ENVIEI/)
    assert.equal(key(await claude.evaluate('window.inside()')),key(toR+third))
    assert.equal(await claude.evaluate('window.other()'),'')
    // A caixa esvazia com o painel fechado. Ao reabrir, a Ponte pergunta à página e mostra o que a vigia viu.
    await panel.goto('about:blank')
    await send(claude)
    await claude.waitForTimeout(1500)
    await open()
    await until(/^Atenção: a caixa do Ronan ficou vazia depois que eu escrevi, sem toque registrado na página.*Ficou uma mensagem sem confirmar, de Guilherme/)
    assert.equal(await logged(),3)
    console.log('ok a caixa mudou com o painel fechado:',await status())
    // A página carrega de novo com o painel fechado: a vigia some com ela, e a Ponte diz que parou de acompanhar.
    await press('#no',/Descartada/)
    await copy(third)
    await press('#g2r',/clique uma vez dentro da caixa de mensagem do Ronan/)
    await claude.click('#host .ProseMirror')
    await until(/caixa do Ronan.*ENVIEI/)
    await panel.goto('about:blank')
    const before=claude.url()
    await claude.reload()
    assert.equal(claude.url(),before)
    await open()
    await until(/^Não estou mais acompanhando a caixa do Ronan\. Olhe a caixa antes de decidir\. Ficou uma mensagem sem confirmar, de Guilherme/)
    console.log('ok página recarregada com o painel fechado:',await status())
    await press('#no',/Descartada/)
    // De volta ao fluxo: o mesmo texto, com clique na caixa da página recarregada, e ENVIEI.
    await worker.evaluate(async url=>{const [tab]=await chrome.tabs.query({url});await bind(tab)},claude.url())
    await copy(third)
    await press('#g2r',/clique uma vez dentro da caixa de mensagem do Ronan/)
    await claude.click('#host .ProseMirror')
    await until(/caixa do Ronan.*ENVIEI/)
    // Decisão do Gustavo na 0.2.12: quando a Ponte para de olhar a caixa, o "Pronto" vira aviso. Aqui a aba sai da conversa sem recarregar.
    const home=new URL(claude.url()).pathname
    await claude.evaluate(()=>history.pushState({},'','/chat/outra-conversa'))
    await until(/^A aba do Ronan saiu da conversa depois que eu escrevi, e eu parei de acompanhar a caixa/)
    assert.doesNotMatch(await status(),/Pronto\.|O texto está na caixa/)
    assert.equal(await logged(),3)
    // A Ponte não mexeu na caixa: o texto continua lá, como a página deixou.
    assert.equal(key(await claude.evaluate('window.inside()')),key(toR+third))
    console.log('ok a aba saiu da conversa:',await status())
    await claude.evaluate(path=>history.pushState({},'',path),home)
    await press('#no',/Descartada/)
    await claude.evaluate('window.inside.clear()')   // o Gustavo apaga o texto que ficou na caixa, como o recado do descarte pede
    await panel.waitForSelector('#g2r:not([disabled])',{timeout:8000})
    await copy(third)
    await press('#g2r',/clique uma vez dentro da caixa de mensagem do Ronan/)
    await claude.click('#host .ProseMirror')
    await until(/caixa do Ronan.*ENVIEI/)
    // A página carrega de novo com o painel aberto. A Ponte pergunta à página antes de dizer, e não afirma que o texto saiu da caixa.
    await claude.reload()
    await until(/^A página do Ronan carregou de novo ou mudou de endereço depois que eu escrevi, e eu parei de acompanhar a caixa/)
    assert.doesNotMatch(await status(),/Pronto\.|O texto está na caixa|saiu da caixa/)
    console.log('ok a página carregou de novo com o painel aberto:',await status())
    await press('#no',/Descartada/)
    await panel.waitForSelector('#g2r:not([disabled])',{timeout:8000})
    await copy(third)
    await press('#g2r',/clique uma vez dentro da caixa de mensagem do Ronan/)
    await claude.click('#host .ProseMirror')
    await until(/caixa do Ronan.*ENVIEI/)
    await send(claude)
    await press('#yes',/Registrada na Ponte/)
    assert.equal(await logged(),4)
    console.log('ok caixa trocada por uma cópia: a Ponte pediu o clique de novo')
    // Vincular de novo a conversa do Claude esquece a caixa apontada.
    assert.equal(await marked(),1)
    await worker.evaluate(async url=>{const [tab]=await chrome.tabs.query({url});await bind(tab)},claude.url())
    assert.equal(await marked(),0)
    // Para os dois, com a caixa do Ronan ainda por apontar: o Guilherme recebe na hora.
    // O pedido de clique no chat do Ronan só começa quando o Gustavo vai para lá. Antes disso, um clique nas notas dele não marca nada.
    await panel.bringToFront()
    await panel.fill('#mine',fromJ)
    await press('#both',/Ronan: eu peço para você mostrar a caixa quando chegar lá.*Comece pelo Guilherme/)
    const head='[Ponte · Gustavo para os dois · mesmo texto nos dois chats]'
    assert.equal(key(await gpt.evaluate('window.inside()')),key(head+fromJ))
    assert.equal(await gpt.evaluate('document.visibilityState'),'visible')
    await claude.click('#host2 .ProseMirror')
    await claude.waitForTimeout(250)
    assert.equal(await marked(),0)
    assert.equal(await claude.evaluate('window.inside()+window.other()'),'')
    console.log('ok Gustavo → os dois, Guilherme já recebeu:',await status())
    await press('#other',/Me mostre a caixa.*Ronan/)
    assert.equal(await claude.evaluate('document.visibilityState'),'visible')
    await claude.click('#host .ProseMirror')
    await until(/Agora o texto está na caixa do Ronan/)
    assert.equal(key(await claude.evaluate('window.inside()')),key(head+fromJ))
    assert.equal(await claude.evaluate('window.other()'),'')
    console.log('ok depois de ir para o chat do Ronan e mostrar a caixa:',await status())
    assert.equal(await logged(),4)
    // Fechar e abrir a Ponte no meio: a mensagem continua esperando o ENVIEI.
    await panel.reload()
    await panel.waitForSelector('#yes',{state:'visible',timeout:8000})
    assert.match(await status(),/sem confirmar, de Gustavo/)
    await press('#yes',/Registrada na Ponte/)
    assert.equal(await logged(),5)
    console.log('ok a espera sobreviveu a recarregar, ENVIEI NOS DOIS:',await status())

    // Caso da revisão da 0.2.7: a página remonta o editor assim que o conteúdo muda. A Ponte escreveu, mas não diz que deu certo:
    // avisa que a caixa foi trocada, não oferece repetir e deixa o texto copiado. Nada é registrado.
    await send(claude)   // a mensagem para os dois foi enviada: a caixa do Ronan está vazia de novo
    await claude.evaluate(()=>{
      const el=document.querySelector('#host .ProseMirror')
      new MutationObserver((list,observer)=>{
        observer.disconnect()
        const host=document.getElementById('host');host.replaceChildren();window.inside=window.tiptap(host)
      }).observe(el,{childList:true,subtree:true,characterData:true})
    })
    const fourth='Ronan, a quarta: quem cuida do banco da guilda no domingo?'
    await copy(fourth)
    await press('#g2r',/A página trocou a caixa do Ronan/)
    assert.doesNotMatch(await status(),/Pronto|O texto está na caixa/)
    assert.equal(await claude.evaluate('window.inside()+window.other()'),'')
    assert.equal(await panel.isVisible('#again'),false)
    assert.ok((await panel.evaluate(()=>navigator.clipboard.readText())).endsWith(fourth))
    console.log('ok editor remontado durante a escrita:',await status())
    await press('#no',/Descartada/)
    assert.equal(await logged(),5)

    // As caixas de notas das páginas de mentira ficam depois da caixa de mensagem e nunca podem ser preenchidas.
    for(const page of [gpt,claude]) assert.equal(await page.evaluate('document.getElementById("notas").value+window.other()'),'')
    const {log}=await panel.evaluate(()=>chrome.storage.local.get('log'))
    assert.deepEqual(log.map(m=>[m.de,m.para,m.painel]),[['guilherme','ronan',false],['ronan','guilherme',false],['guilherme','ronan',false],['guilherme','ronan',false],['gustavo','os dois',false]])
    assert.equal(log[0].texto,fromG)

    // Casos da revisão da 0.2.12, de ponta a ponta. Nenhum deles registra nada: os dois terminam em NÃO ENVIEI.
    // a) Mensagem para os dois, e o chat do Ronan é vinculado a outra aba. Só a vigia do Ronan acaba, com aviso. A do Guilherme continua.
    for(const page of [gpt,claude]) await page.evaluate('window.inside.clear()')
    await panel.bringToFront()
    await panel.fill('#mine','Pergunta para os dois, antes de o chat do Ronan mudar de aba.')
    await press('#both',/Guilherme: .*Ronan: /)
    if(/Guilherme: clique uma vez/.test(await status())){await gpt.click('#prompt-textarea');await until(/Agora o texto está na caixa do Guilherme/)}
    await press('#other',/clique uma vez dentro da caixa de mensagem do Ronan/)
    await claude.click('#host .ProseMirror')
    await until(/Agora o texto está na caixa do Ronan/)
    const extra=await context.newPage()
    await extra.goto('https://claude.ai/chat/outra-aba-999')
    await bind(extra)
    await until(/^A conversa do Ronan foi vinculada de novo depois que eu escrevi, e eu parei de acompanhar a caixa\..*As conversas vinculadas mudaram/)
    assert.doesNotMatch(await status(),/caixa do Guilherme|Pronto\.|está na caixa/)
    console.log('ok chat vinculado a outra aba no meio da mensagem para os dois:',await status())
    // A batida do painel: o temporizador da vigia do Guilherme é parado de propósito, como numa aba escondida há muito tempo.
    // Quem percebe que a caixa esvaziou é o painel, que pede uma conferência à página a cada segundo.
    await worker.evaluate(async url=>{const [tab]=await chrome.tabs.query({url});await chrome.scripting.executeScript({target:{tabId:tab.id},world:'ISOLATED',func:()=>{globalThis.setTimeout=()=>0}})},gpt.url())
    await gpt.waitForTimeout(300)
    await gpt.evaluate('window.inside.clear()')
    await until(/^Atenção: a caixa do Guilherme ficou vazia depois que eu escrevi.*A conversa do Ronan foi vinculada de novo/)
    await panel.goto('about:blank')
    await open()
    await until(/a caixa do Guilherme ficou vazia.*A conversa do Ronan foi vinculada de novo.*Ficou uma mensagem sem confirmar, de Gustavo/)
    console.log('ok a batida do painel viu a caixa esvaziar, e os dois destinos continuam identificados depois de reabrir:',await status())
    await press('#no',/Descartada/)
    await extra.close()
    await bind(claude)
    await panel.waitForSelector('#g2r:not([disabled])',{timeout:8000})
    assert.equal(await logged(),5)
    // b) O navegador descarrega a aba de um texto conferido. O "Pronto" vira aviso na hora.
    await claude.evaluate('window.inside.clear()')
    await copy('Ronan, a última: e se o navegador descarregar esta aba?')
    await press('#g2r',/clique uma vez dentro da caixa de mensagem do Ronan/)
    await claude.click('#host .ProseMirror')
    await until(/caixa do Ronan.*ENVIEI/)
    await panel.bringToFront()
    const dropped=await worker.evaluate(async url=>{const [tab]=await chrome.tabs.query({url});const after=await chrome.tabs.discard(tab.id);return {antes:tab.id,depois:after?.id,descartada:after?.discarded}},claude.url())
    assert.equal(dropped.descartada,true,'o Chrome de teste não descarregou a aba: '+JSON.stringify(dropped))
    await until(/^O navegador descarregou a aba do Ronan depois que eu escrevi, e eu parei de acompanhar a caixa/)
    assert.doesNotMatch(await status(),/Pronto\.|O texto está na caixa/)
    console.log('ok aba descarregada pelo navegador ('+(dropped.antes===dropped.depois?'mesmo número de aba':'número de aba trocado')+'):',await status())
    await press('#no',/Descartada/)
    assert.equal(await logged(),5)
    await panel.bringToFront()
    const [download]=await Promise.all([panel.waitForEvent('download',{timeout:8000}),panel.click('#save')])
    const saved=fs.readFileSync(await download.path(),'utf8')
    assert.match(download.suggestedFilename(),/^Crown-Ponte-conversa-\d{4}-\d\d-\d\d\.txt$/)
    for(const piece of ['GUILHERME (ChatGPT) → RONAN (Claude)','RONAN (Claude) → GUILHERME (ChatGPT)','GUSTAVO → OS DOIS',fromR]) assert.ok(saved.includes(piece),piece)
    console.log('ok registro e arquivo baixado:',download.suggestedFilename(),saved.length,'caracteres')
    assert.deepEqual(errors,[])
    if(shot) await panel.screenshot({path:shot,fullPage:true})
    console.log('OK: Ponte carregada no Chrome de teste, cinco repasses, pedido de clique cancelado de quatro jeitos, caixa trocada entre repasses e durante a escrita, caixa vigiada depois do Pronto, painel fechado e reaberto de quatro jeitos, aviso quando a Ponte para de olhar a caixa (conversa, recarga, vínculo novo e aba descarregada), registro e arquivo.')
  }finally{
    if(context) await context.close()
    fs.rmSync(work,{recursive:true,force:true})
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
