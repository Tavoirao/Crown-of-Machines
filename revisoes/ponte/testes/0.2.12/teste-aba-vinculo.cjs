// Na raiz do projeto, node teste-aba-vinculo.cjs [pasta com Playwright]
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
    const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
    const mode=process.argv.includes('--descarte')?'descarte':'novo vínculo'
    const msg='Pendência de teste em dois destinos'
    const count=await start(msg)
    await panel.bringToFront()
    await wait(700)
    const before=await status()
    const state=async()=>panel.evaluate(async()=>{
      const {olho}=await chrome.storage.local.get('olho')
      return {vigias:Object.keys(olho.vigias).sort(),avisos:Object.keys(olho.avisos).sort()}
    })
    console.log('Antes',mode,before,await state())
    assert.deepEqual((await state()).vigias,['claude','gpt'])
    if(mode==='descarte'){
      const info=await panel.evaluate(async()=>{
        const {claude}=await chrome.storage.session.get('claude')
        const t=await chrome.tabs.get(claude.id)
        if(t.url!=='https://claude.ai/chat/exemplo'||t.active||t.discarded)throw Error('A aba do teste precisa estar em segundo plano')
        const d=await chrome.tabs.discard(t.id)
        return {discarded:d?.discarded,id:d?.id===t.id}
      })
      console.log('Descarte de aba no perfil de teste',info)
      assert.equal(info.id,true)
      assert.equal(info.discarded,true)
    }else{
      const newUrl='https://claude.ai/chat/dois'
      urls.push(newUrl)
      const another=await browser.newPage()
      await another.goto(newUrl)
      await link(newUrl)
      await panel.bringToFront()
      await wait(1800)
      assert.equal(await another.locator('#chat').inputValue(),'')
      assert.ok((await box(1).inputValue()).endsWith(msg))
    }
    await wait(mode==='descarte'?12000:2000)
    if(mode==='descarte'){
      const stillDiscarded=await panel.evaluate(async()=>{
        const {claude}=await chrome.storage.session.get('claude')
        return (await chrome.tabs.get(claude.id)).discarded
      })
      console.log('A aba continuou descartada após 12 s?',stillDiscarded)
      assert.equal(stillDiscarded,true)
    }
    const after=await status(),snapshot=await state()
    console.log('Depois',after,snapshot)
    const verify=async()=>{
      const r=await saved()
      assert.equal(r.count,count)
      assert.equal(r.pending?.texto,msg)
    }
    await verify()
    assert.ok((await box(0).inputValue()).endsWith(msg))
    await panel.close()
    await reopen()
    await wait(2100)
    const later=await status()
    console.log('Reaberto',later,await state())
    await verify()
    const identifies=(s,name)=>s.split(/[.!?]/).some(piece=>piece.includes(name)&&/parei|acompanhando|parou de acompanhar/i.test(piece))&&!s.includes(name+': já está na caixa')
    for(const [i,k] of ['gpt','claude'].entries()){
      if(!i&&snapshot.vigias.includes('gpt'))continue
      const name=i?'Ronan':'Guilherme'
      results.push({destino:k,imediato:identifies(after,name),reaberto:identifies(later,name)})
    }
    console.table(results)
    await panel.click('#no')
    await panel.waitForSelector('#mine:not([disabled])',{timeout:5000})
    assert.equal((await saved()).count,count)
    if(process.argv.includes('--exigir-aviso'))assert.ok(results.every(r=>r.imediato&&r.reaberto),'O painel perdeu a identificação do destino sem acompanhamento')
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
