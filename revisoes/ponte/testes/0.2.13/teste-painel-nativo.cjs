// Na raiz do projeto, node teste-painel-nativo.cjs [pasta com Playwright]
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
  fs.writeFileSync(path.join(ext,'abrir.html'),'<button id="abrir">Abrir</button>')
  const perfil=path.join(work,'perfil')
  const session=require('node:child_process').spawn(process.env.CHROME||chromium.executablePath(),[
    '--user-data-dir='+perfil,'--remote-debugging-address=127.0.0.1','--remote-debugging-port=0',
    '--headless=new','--window-size=1366,850','--no-first-run','--no-default-browser-check','--disable-sync',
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

    const prefix='chrome-extension://'+sw.url().split('/')[2]+'/'
    const home=await browser.newPage()
    await home.goto(prefix+'abrir.html')
    const pages=[await browser.newPage(),await browser.newPage()]
    for(const i of [0,1]){
      await pages[i].goto(urls[i])
      await sw.evaluate(async u=>{const [tab]=await chrome.tabs.query({url:u});await bind(tab)},urls[i])
    }
    await home.bringToFront()
    await home.evaluate(async()=>{
      const win=await chrome.windows.getCurrent()
      document.querySelector('#abrir').onclick=()=>chrome.sidePanel.open({windowId:win.id}).then(()=>document.title='aberto',err=>document.title='erro '+err.message)
    })
    await home.click('#abrir')
    const wait=ms=>new Promise(done=>setTimeout(done,ms))
    await wait(1000)
    const context=await home.evaluate(async()=>({title:document.title,ctx:(await chrome.runtime.getContexts({contextTypes:['SIDE_PANEL']})).map(c=>[c.contextType,c.documentUrl?.endsWith('/ponte.html')]),views:chrome.extension.getViews().map(w=>[w.location.pathname,w.document.visibilityState])}))
    console.log('Contextos da extensão',JSON.stringify(context),browser.browser()?.version())
    assert.deepEqual(context.ctx,[['SIDE_PANEL',true]])
    const read=()=>home.evaluate(()=>{
      const w=chrome.extension.getViews().find(v=>v.location.pathname==='/ponte.html')
      if(!w)throw Error('Sem acesso à janela de teste do painel lateral.')
      return {vis:w.document.visibilityState,status:w.document.querySelector('#status').textContent,ready:!w.document.querySelector('#no').disabled}
    })
    const interact=async (id,text)=>home.evaluate(({id,text})=>{
      const w=chrome.extension.getViews().find(v=>v.location.pathname==='/ponte.html')
      const d=w.document
      if(!w.__mock){
        let s=''
        Object.defineProperty(w.navigator,'clipboard',{value:{readText:async()=>s,writeText:async value=>{s=value}}})
        w.__mock=true
      }
      if(text){
        const field=d.getElementById('mine')
        field.value=text
        field.dispatchEvent(new w.Event('input',{bubbles:true}))
      }
      const btn=d.getElementById(id)
      if(btn.disabled) throw Error('Ação indisponível: '+id)
      btn.click()
    },{id,text})
    const ready=async()=>{
      for(let i=0;i<45;i++){await wait(130);const r=await read();if(r.ready)return r}
      throw Error('Painel não terminou')
    }
    console.log('Painel disponível',await read())
    const sample='Dois campos de teste'
    await interact('both',sample)
    console.log('Primeira etapa',await ready())
    for(const i of [0,1]){
      if(i){await interact('other');await ready()}
      await pages[i].bringToFront()
      await pages[i].click('#chat')
      await pages[i].waitForFunction(t=>document.querySelector('#chat').value.endsWith(t),sample,{timeout:4500})
      await wait(700)
      console.log('Preenchimento',i,await ready())
    }
    const saved=()=>home.evaluate(async()=>{const {pending,log=[],olho}=await chrome.storage.local.get(['pending','log','olho']);return {text:pending?.texto,count:log.length,live:Object.keys(olho?.vigias||{}).length}})
    assert.deepEqual(await saved(),{text:sample,count:0,live:2})
    await home.bringToFront()
    await wait(450)
    for(const p of pages)await p.evaluate(()=>{
      if(!document.hidden)throw Error('A aba não está oculta')
      window.again=false
      document.addEventListener('visibilitychange',()=>{if(!document.hidden)window.again=true})
      window.since=Date.now()
    })
    await home.evaluate(()=>{
      const w=chrome.extension.getViews().find(v=>v.location.pathname==='/ponte.html')
      const state=w.document.getElementById('status')
      w.times=[null,null]
      w.everHidden=w.document.hidden
      w.document.addEventListener('visibilitychange',()=>{if(w.document.hidden)w.everHidden=true})
      const obs=new w.MutationObserver(()=>{
        for(const [i,n] of ['Guilherme','Ronan'].entries()){
          if(!w.times[i]&&state.textContent.includes('caixa do '+n+' ficou vazia'))w.times[i]=Date.now()
        }
        if(w.times.every(Boolean))obs.disconnect()
      })
      obs.observe(state,{childList:true,subtree:true,characterData:true})
    })
    const duration=process.argv.includes('--longo')?320000:1800
    console.log('Espera com painel nativo',duration)
    await wait(duration)
    const when=await Promise.all(pages.map(p=>p.evaluate(()=>{
      document.querySelector('#chat').value=''
      return {changed:Date.now(),since:window.since,hidden:document.hidden,again:window.again}
    })))
    const limit=Date.now()+75000
    let state
    do{
      await wait(150)
      state=await home.evaluate(()=>{
        const w=chrome.extension.getViews().find(v=>v.location.pathname==='/ponte.html')
        return {times:w.times,everHidden:w.everHidden}
      })
    }while(!state.times.every(Boolean)&&Date.now()<limit)
    console.log('Visibilidade e latência',state.everHidden,when.map((w,i)=>[w.hidden,w.again,w.changed-w.since,state.times[i]?state.times[i]-w.changed:null]))
    console.log('Aviso',await read())
    assert.ok(!state.everHidden&&state.times.every(Boolean))
    assert.ok(when.every(w=>w.hidden&&!w.again))
    assert.deepEqual(await saved(),{text:sample,count:0,live:0})
    for(const p of pages)for(const sel of ['#chat','#notas'])assert.equal(await p.locator(sel).inputValue(),'')
    await interact('no')
    await wait(550)
    assert.equal((await saved()).count,0)
    assert.equal((await saved()).text,undefined)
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
