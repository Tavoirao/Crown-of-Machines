// Na raiz do projeto, node teste-painel-aba.cjs [pasta com Playwright]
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
    // Medição em relógio de parede. Sem forçar visibilidade, adiantar o relógio ou emitir eventos de edição.
    const wait=ms=>new Promise(ok=>setTimeout(ok,ms))
    const measure=async front=>{
      const msg='Tempo de aviso '+results.length
      const count=await start(msg)
      await pages[front].bringToFront()
      await wait(180+results.length*41)
      await panel.evaluate(()=>{
        const status=document.querySelector('#status')
        window.times=[null,null]
        const obs=new MutationObserver(()=>{
          const s=status.textContent
          for(const [i,n] of ['Guilherme','Ronan'].entries()){
            if(s.includes('caixa do '+n+' ficou vazia')&&!window.times[i])window.times[i]=Date.now()
          }
          if(window.times.every(Boolean))obs.disconnect()
        })
        obs.observe(status,{childList:true,subtree:true,characterData:true})
      })
      const when=await Promise.all(pages.map(p=>p.evaluate(()=>{
        document.querySelector('#chat').value=''
        return {changed:Date.now(),visible:document.visibilityState}
      })))
      let times
      for(let k=0;k<100;k++){
        times=await panel.evaluate(()=>window.times)
        if(times.every(Boolean))break
        await wait(40)
      }
      for(const i of [0,1]){
        results.push({site:i?'Claude':'ChatGPT',visibility:when[i].visible,ms:times[i]?times[i]-when[i].changed:null})
        assert.equal(await box(i).inputValue(),'')
      }
      await check(msg,count)
      await end('yes')
    }
    for(const front of [0,1,0,1,0,1])await measure(front)
    console.table(results)
    console.log('Versão do navegador',browser.browser()?.version())
    const watchState=()=>panel.evaluate(async()=>{
      const {gpt,claude}=await chrome.storage.session.get(['gpt','claude'])
      return Promise.all([gpt,claude].map(async link=>
        (await chrome.scripting.executeScript({target:{tabId:link.id},world:'ISOLATED',func:()=>!!globalThis.__ponteVigia}))[0].result))
    })
    const rows=[]
    for(const mode of ['antes de fechar','com painel fechado','depois de reabrir']){
      const msg='Pendência alterada '+mode
      const count=await start(msg)
      const change=async()=>{
        await pages[1].bringToFront()
        await box(1).evaluate(e=>e.value='')
        await wait(1700)
      }
      const visible=async()=>/caixa do Ronan ficou vazia/.test(await status())
      if(mode==='antes de fechar'){
        await change()
        assert.equal(await visible(),true)
      }
      await panel.close()
      if(mode==='com painel fechado')await change()
      await reopen()
      if(mode==='depois de reabrir')await change()
      await wait(300)
      const s=await status()
      await check(msg,count)
      assert.equal(await box(1).inputValue(),'')
      assert.ok((await box(0).inputValue()).endsWith(msg))
      assert.doesNotMatch(s,/Pronto\.|já está na caixa/)
      const row={mode,warning:await visible(),generic:/mensagem sem confirmar/.test(s),before:(await watchState()).join('/')}
      await end('yes')
      assert.equal((await saved()).count,count+1)
      rows.push(row)
    }
    console.table(rows)
    // Fechamento sem alteração das caixas. A confirmação deve também encerrar as duas vigias.
    const stopped=[]
    for(const decision of ['yes','no']){
      const msg='Fechamento e escolha '+decision
      const count=await start(msg)
      await panel.close()
      await reopen()
      await check(msg,count)
      const before=await watchState()
      await panel.click('#'+decision)
      await panel.waitForSelector('#mine:not([disabled])',{timeout:5000})
      await wait(1350)
      const after=await watchState()
      console.log('Vigias antes e após',decision,before,after)
      stopped.push(!after.some(Boolean))
      assert.equal((await saved()).count,count+Number(decision==='yes'))
      for(const i of [0,1])await box(i).evaluate(e=>e.value='')
    }
    assert.ok(results.every(x=>x.ms!==null),'Faltou um dos avisos com o painel aberto')
    if(!results.some(x=>x.visibility==='hidden'))console.log('Inconclusivo para aba oculta. O navegador manteve ambas visíveis.')
    console.log('Avisos específicos após reabrir',rows.filter(r=>r.warning).length,'de',rows.length)
    // Asserções opcionais para versões posteriores. Um texto novo ou um aviso em outro elemento exige revisar os seletores.
    if(process.argv.includes('--exigir-encerramento'))assert.ok(stopped.every(Boolean),'Uma vigia permaneceu ativa depois da decisão')
    if(process.argv.includes('--exigir-avisos'))assert.ok(rows.every(r=>r.warning),'Perdeu o aviso de qual caixa esvaziou ao reabrir o painel')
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
