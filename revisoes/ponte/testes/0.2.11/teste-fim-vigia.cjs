// Na raiz do projeto, node teste-fim-vigia.cjs [pasta com Playwright]
// Usa um perfil temporário e respostas locais. Nenhum acesso aos chats ou à área de transferência do PC.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict')
const chromium=require(require.resolve('playwright',{paths:[process.argv.slice(2).find(v=>!v.startsWith('--'))||process.cwd(),...(process.env.NODE_PATH||'').split(path.delimiter).filter(Boolean)]})).chromium
const root=path.resolve('ponte_chrome')
const urls=['https://chatgpt.com/c/exemplo','https://claude.ai/chat/exemplo']
const html='<!doctype html><meta charset="utf-8"><style>textarea,div{display:block;width:500px;height:100px;border:1px solid black}</style>'+
  '<textarea id="chat"></textarea><textarea id="notas"></textarea>'
async function main(){
  const work=fs.mkdtempSync(path.join(os.tmpdir(),'crown-ponte-'))
  const ext=path.join(work,'copia')
  fs.mkdirSync(ext)
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'))
  // Só a cópia temporária recebe acesso aos dois endereços fictícios.
  manifest.host_permissions=['https://chatgpt.com/*','https://claude.ai/*']
  fs.writeFileSync(path.join(ext,'manifest.json'),JSON.stringify(manifest))
  for(const file of ['core.js','ponte.js','worker.js','ponte.html'])fs.copyFileSync(path.join(root,file),path.join(ext,file))
  // O Playwright simula foco constante em sua configuração normal. A conexão sem
  // essa opção permite medir se o navegador de teste considera a aba oculta.
  const perfil=path.join(work,'perfil')
  const session=require('node:child_process').spawn(process.env.CHROME||chromium.executablePath(),[
    '--user-data-dir='+perfil,'--remote-debugging-address=127.0.0.1','--remote-debugging-port=0',
    '--headless=new','--no-first-run','--no-default-browser-check','--disable-sync',
    '--disable-background-networking','--proxy-server=http://127.0.0.1:9',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','--disable-quic',
    '--dns-prefetch-disable','--disable-extensions-except='+ext,'--load-extension='+ext,'about:blank'
  ],{windowsHide:true,stdio:'ignore'})
  let conn
  const exited=new Promise(resolve=>session.once('exit',resolve))
  try{
    const portFile=path.join(perfil,'DevToolsActivePort')
    for(let i=0;i<120&&!fs.existsSync(portFile);i++)await new Promise(ok=>setTimeout(ok,100))
    const [port,ws]=fs.readFileSync(portFile,'utf8').trim().split(/\r?\n/)
    assert.match(port,/^\d+$/)
    assert.ok(ws.startsWith('/devtools/browser/'))
    conn=await chromium.connectOverCDP('ws://127.0.0.1:'+port+ws,{noDefaults:true})
    const browser=conn.contexts()[0]
    await browser.route(/^https?:/,r=>urls.includes(r.request().url())?r.fulfill({body:html,contentType:'text/html'}):r.abort())
    const chosen=w=>w.url().startsWith('chrome-extension://')&&w.url().endsWith('/worker.js')
    const sw=browser.serviceWorkers().find(chosen)||await browser.waitForEvent('serviceworker',{predicate:chosen,timeout:12000})
    await sw.evaluate(async name=>{
      for(let i=0;i<100&&typeof bind!=='function';i++)await new Promise(ok=>setTimeout(ok,50))
      if(chrome.runtime.getManifest().name!==name||typeof bind!=='function')throw Error('Extensão de teste não disponível')
    },manifest.name)
    let panel=await browser.newPage()
    const useClipboardMock=()=>panel.addInitScript(()=>{
      let sample=''
      Object.defineProperty(navigator,'clipboard',{value:{readText:async()=>sample,writeText:async text=>{sample=text}}})
    })
    await useClipboardMock()
    const link=async url=>sw.evaluate(async u=>{const [tab]=await chrome.tabs.query({url:u});await bind(tab)},url)
    const pages=[await browser.newPage(),await browser.newPage()]
    const panelUrl='chrome-extension://'+sw.url().split('/')[2]+'/ponte.html'
    const results=[]
    for(const i of [0,1]){await pages[i].goto(urls[i]);await link(urls[i])}
    await panel.goto(panelUrl)
    const status=()=>panel.locator('#status').innerText()
    const box=i=>pages[i].locator('#chat')
    const saved=()=>panel.evaluate(async()=>{const {pending,log=[]}=await chrome.storage.local.get(['pending','log']);return {pending,count:log.length}})
    const waitReady=()=>panel.waitForFunction(()=>!document.getElementById('no').disabled&&document.getElementById('no').style.display==='block',null,{timeout:10000,polling:80})
    const wait=ms=>new Promise(done=>setTimeout(done,ms))
    const reopen=async()=>{
      panel=await browser.newPage()
      await useClipboardMock()
      await panel.goto(panelUrl)
      await waitReady()
    }
    for(const mode of ['saiu da conversa','prazo simulado','fechou a aba','aba fechada com painel fechado']){
      if(pages[1].isClosed())pages[1]=await browser.newPage()
      await pages[1].goto(urls[1])
      await link(urls[1])
      const n=(await saved()).count
      const sample='Teste de encerramento '+mode
      await panel.bringToFront()
      await panel.waitForSelector('#g2r:not([disabled])',{timeout:5000})
      await panel.evaluate(s=>navigator.clipboard.writeText(s),sample)
      await panel.click('#g2r')
      await waitReady()
      await pages[1].bringToFront()
      await pages[1].click('#chat')
      await pages[1].waitForFunction(t=>document.querySelector('#chat').value.endsWith(t),sample,{timeout:4000})
      await panel.waitForFunction(()=>/texto está na caixa/.test(document.querySelector('#status').textContent),null,{timeout:5000,polling:80})
      await waitReady()
      const hidden=mode==='aba fechada com painel fechado'
      if(hidden)await panel.close()
      if(mode==='saiu da conversa'){
        await pages[1].evaluate(()=>history.pushState({},'','/chat/outra'))
      }else if(mode==='prazo simulado'){
        // Somente o relógio do contexto isolado da extensão nesta página fictícia é adiantado.
        // O relógio da página, do computador e do painel não muda. Uma navegação nova restaura o contexto.
        await panel.evaluate(async()=>{
          const {claude}=await chrome.storage.session.get('claude')
          await chrome.scripting.executeScript({target:{tabId:claude.id},world:'ISOLATED',func:()=>{
            const original=Date.now.bind(Date)
            Date.now=()=>original()+610000
          }})
        })
      }else await pages[1].close()
      await wait(1400)
      if(!hidden)console.log(mode,'com painel aberto',await status())
      const stillReady=hidden?null:/texto está na caixa/.test(await status())
      const warned=hidden?null:/acompanhando|parei|deixei de|conferir a caixa/i.test(await status())
      if(!pages[1].isClosed()){
        assert.ok((await box(1).inputValue()).endsWith(sample))
        assert.equal(await pages[1].locator('#notas').inputValue(),'')
        const live=await panel.evaluate(async()=>{
          const {claude}=await chrome.storage.session.get('claude')
          const [check]=await chrome.scripting.executeScript({target:{tabId:claude.id},world:'ISOLATED',func:()=>!!globalThis.__ponteVigia})
          return check.result
        })
        assert.equal(live,false)
      }
      if(!hidden)await panel.close()
      await reopen()
      await wait(250)
      const message=await status()
      console.log(mode,'ao reabrir',message)
      const resumed=/acompanhando|parei|deixei de|conferir a caixa/i.test(message)&&/Ronan/.test(message)
      assert.doesNotMatch(message,/texto está na caixa/)
      const stored=await saved()
      assert.equal(stored.count,n)
      assert.ok(stored.pending?.texto.endsWith(sample))
      results.push({mode,stillReady,warned,resumed})
      await panel.click('#no')
      await panel.waitForSelector('#mine:not([disabled])',{timeout:5000})
      assert.equal((await saved()).count,n)
    }
    console.table(results)
    // A opção extra exige que o aviso de fim de acompanhamento apareça também ao retomar a pendência.
    if(process.argv.includes('--exigir-aviso'))assert.ok(results.every(x=>x.stillReady!==true&&x.warned!==false&&x.resumed),'O fim do acompanhamento não foi indicado')
  }finally{
    if(conn){
      const control=await conn.newBrowserCDPSession().catch(()=>null)
      await control?.send('Browser.close').catch(()=>{})
      await conn.close().catch(()=>{})
      await Promise.race([exited,new Promise(ok=>setTimeout(ok,1500))])
    }
    if(session.exitCode===null&&session.signalCode===null){session.kill();await exited}
    // Remove somente o diretório criado por mkdtempSync nesta execução.
    if(path.dirname(work)===path.resolve(os.tmpdir())&&path.basename(work).startsWith('crown-ponte-'))
      fs.rmSync(work,{recursive:true,force:true,maxRetries:3})
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
