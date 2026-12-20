// Na raiz do projeto, node teste-aba-longa.cjs [pasta com Playwright]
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
    const ask=async text=>{
      await panel.bringToFront()
      await panel.fill('#mine',text)
      await panel.click('#both')
      await waitReady().catch(async err=>{console.log('Painel no teste',await status());throw err})
    }
    const choose=async(i,text)=>{
      await pages[i].click('#chat')
      await pages[i].waitForFunction(t=>document.getElementById('chat').value.endsWith(t),text,{timeout:4500})
      await waitReady()
    }
    const reopen=async()=>{
      panel=await browser.newPage()
      await useClipboardMock()
      await panel.goto(panelUrl)
      await waitReady()
    }
    const end=async id=>{
      await panel.bringToFront()
      await panel.click('#'+id)
      await panel.waitForSelector('#mine:not([disabled])',{timeout:5000})
      for(const i of [0,1]) await box(i).evaluate(e=>e.value='')
    }
    const first='Vínculo dos campos de exemplo'
    await ask(first)
    await pages[0].bringToFront()
    await choose(0,first)
    await panel.bringToFront()
    await panel.click('#other')
    await waitReady()
    await pages[1].bringToFront()
    await choose(1,first)
    await end('yes')
    const start=async msg=>{
      await ask(msg)
      for(const i of [0,1]) assert.ok((await box(i).inputValue()).endsWith(msg))
      return (await saved()).count
    }
    const check=async(msg,count)=>{
      const state=await saved()
      assert.equal(state.count,count)
      assert.equal(state.pending?.texto,msg)
      for(const i of [0,1]) assert.equal(await pages[i].locator('#notas').inputValue(),'')
    }
    // Teste de longa duração. As duas abas permanecem atrás do painel por 5 min e 20 s reais.
    // Uma alteração silenciosa por aba, sem emitir eventos DOM, sem forçar o relógio do navegador.
    const text='Duas caixas fictícias em segundo plano'
    const count=await start(text)
    await panel.bringToFront()
    await panel.waitForTimeout(500)
    for(const p of pages) await p.evaluate(()=>{
      window.cameBack=false
      document.addEventListener('visibilitychange',()=>{if(!document.hidden)window.cameBack=true})
      window.startedHidden=Date.now()
      if(!document.hidden)throw Error('A aba não ficou oculta')
    })
    console.log('Início da espera real em duas abas ocultas',browser.browser()?.version())
    await new Promise(done=>setTimeout(done,320000))
    await panel.evaluate(()=>{
      const e=document.getElementById('status')
      window.times=[null,null]
      const obs=new MutationObserver(()=>{
        for(const [i,name] of ['Guilherme','Ronan'].entries()){
          if(!window.times[i]&&e.textContent.includes('caixa do '+name+' ficou vazia'))window.times[i]=Date.now()
        }
        if(window.times.every(Boolean))obs.disconnect()
      })
      obs.observe(e,{childList:true,subtree:true,characterData:true})
    })
    const when=await Promise.all(pages.map(p=>p.evaluate(()=>{
      document.querySelector('#chat').value=''
      return {hidden:document.hidden,returned:window.cameBack,start:window.startedHidden,at:Date.now()}
    })))
    const limit=Date.now()+75000
    let times
    do{
      await new Promise(done=>setTimeout(done,250))
      times=await panel.evaluate(()=>window.times)
    }while(!times.every(Boolean)&&Date.now()<limit)
    for(const [i,info] of when.entries()){
      results.push({site:i?'Claude':'ChatGPT',hidden:info.hidden,visibleAgain:info.returned,hiddenMs:info.at-info.start,delayMs:times[i]?times[i]-info.at:null})
      assert.ok(await pages[i].evaluate(()=>document.hidden&&!window.cameBack))
      assert.equal(await box(i).inputValue(),'')
    }
    console.table(results)
    console.log(await status())
    await check(text,count)
    await end('no')
    assert.equal((await saved()).count,count)
    assert.ok(results.every(r=>r.hidden&&r.visibleAgain===false&&r.hiddenMs>=310000&&r.delayMs!==null))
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
