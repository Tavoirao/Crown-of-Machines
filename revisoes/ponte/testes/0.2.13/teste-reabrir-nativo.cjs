// Na raiz do projeto, node teste-reabrir-nativo.cjs [pasta com Playwright]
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
    const closePanel=async()=>{
      await home.bringToFront()
      await home.evaluate(async()=>{
        const win=await chrome.windows.getCurrent()
        await chrome.sidePanel.close({windowId:win.id})
      })
      await wait(900)
      const closed=await home.evaluate(async()=>(await chrome.runtime.getContexts({contextTypes:['SIDE_PANEL']})).length===0)
      assert.ok(closed,'O painel nativo permaneceu ativo')
    }
    const openPanel=async()=>{
      await home.bringToFront()
      await home.click('#abrir')
      await wait(1000)
      const count=await home.evaluate(async()=>(await chrome.runtime.getContexts({contextTypes:['SIDE_PANEL']})).length)
      assert.equal(count,1)
      const r=await ready()
      assert.equal(r.vis,'visible')
      return r.status
    }
    await closePanel()
    await pages[1].bringToFront()
    await pages[1].locator('#chat').evaluate(t=>t.value='')
    await wait(1000)
    const r1=await openPanel()
    console.log('A segunda caixa mudou com o painel fechado',r1)
    assert.match(r1,/caixa do Ronan ficou vazia/i)
    assert.ok((await pages[0].locator('#chat').inputValue()).endsWith(sample))
    assert.equal(await pages[1].locator('#chat').inputValue(),'')
    assert.deepEqual(await saved(),{text:sample,count:0,live:1})
    await closePanel()
    await pages[0].bringToFront()
    await pages[0].locator('#chat').evaluate(t=>t.value='Rascunho novo')
    await wait(1000)
    const r2=await openPanel()
    console.log('A primeira caixa mudou no segundo fechamento',r2)
    assert.match(r2,/caixa do Ronan ficou vazia/i)
    assert.match(r2,/caixa do Guilherme ficou com um texto diferente/i)
    assert.equal(await pages[0].locator('#chat').inputValue(),'Rascunho novo')
    assert.equal(await pages[1].locator('#chat').inputValue(),'')
    assert.deepEqual(await saved(),{text:sample,count:0,live:0})
    await interact('no')
    await wait(600)
    assert.equal((await saved()).count,0)
    assert.equal((await saved()).text,undefined)
    await closePanel()
    const r3=await openPanel()
    console.log('Após descartar a mensagem',r3)
    assert.doesNotMatch(r3,/caixa do Ronan|caixa do Guilherme|mensagem sem confirmar/i)
    assert.equal((await saved()).count,0)
    assert.equal((await saved()).text,undefined)
    for(const p of pages)assert.equal(await p.locator('#notas').inputValue(),'')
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
