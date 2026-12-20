// Na raiz do projeto, node teste-atraso.cjs [pasta com Playwright]
// Usa um perfil temporário e respostas locais. Nenhum acesso aos chats ou à área de transferência do PC.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict')
const chromium=require(require.resolve('playwright',{paths:[process.argv[2]||process.cwd(),...(process.env.NODE_PATH||'').split(path.delimiter).filter(Boolean)]})).chromium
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
  const browser=await chromium.launchPersistentContext(path.join(work,'perfil'),{
    executablePath:process.env.CHROME||chromium.executablePath(),chromiumSandbox:true,headless:true,
    // Todas as páginas são fictícias. O proxy local também bloqueia pré-conexões aos sites.
    args:['--disable-background-networking','--proxy-server=http://127.0.0.1:9','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost','--disable-quic','--dns-prefetch-disable','--disable-extensions-except='+ext,'--load-extension='+ext]})
  try{
    await browser.route(/^https?:/,r=>urls.includes(r.request().url())?r.fulfill({body:html,contentType:'text/html'}):r.abort())
    const sw=browser.serviceWorkers()[0]||await browser.waitForEvent('serviceworker',{timeout:12000})
    const panel=await browser.newPage()
    await panel.addInitScript(()=>{
      let sample=''
      Object.defineProperty(navigator,'clipboard',{value:{readText:async()=>sample,writeText:async text=>{sample=text}}})
    })
    const link=async url=>sw.evaluate(async u=>{const [tab]=await chrome.tabs.query({url:u});await bind(tab)},url)
    const pages=[await browser.newPage(),await browser.newPage()]
    const panelUrl='chrome-extension://'+sw.url().split('/')[2]+'/ponte.html'
    const results=[]
    for(const i of [0,1]){await pages[i].goto(urls[i]);await link(urls[i])}
    await panel.goto(panelUrl)
    for(const i of [0,1]){
      const p=pages[i],button=i===0?'#r2g':'#g2r',name=i===0?'ChatGPT':'Claude'
      for(const mode of ['rascunho no foco','troca após entrada']) for(const delay of [25,90,400]){
        const scenario=mode+' '+delay+' ms'
        await p.reload()
        await link(urls[i])
        const relay=async n=>{
          await panel.bringToFront()
          await panel.waitForSelector(button+':not([disabled])',{timeout:5000})
          await panel.evaluate(t=>navigator.clipboard.writeText(t),'Amostra de conversa '+name+' para o caso '+scenario+' e etapa '+n)
          await panel.click(button)
          await panel.waitForFunction(()=>!document.getElementById('no').disabled&&document.getElementById('no').style.display==='block',null,{timeout:5000})
        }
        const value=()=>p.locator('#chat').inputValue()
        await relay(1)
        assert.equal(await value(),'')
        await p.click('#chat')
        await p.waitForFunction(()=>document.getElementById('chat').value.length>0,null,{timeout:4000})
        await panel.waitForFunction(()=>!document.getElementById('yes').disabled,null,{timeout:4000})
        await p.locator('#chat').fill('')
        await panel.bringToFront();await panel.click('#yes')
        await panel.waitForSelector(button+':not([disabled])',{timeout:4000})
        // Os atrasos são estímulos sintéticos. O teste registra a ordem efetiva dos eventos.
        // A página pode mudar depois da conferência. Isso é distinto de confirmar um campo já removido.
        await p.evaluate(({mode,delay})=>{
          const el=document.getElementById('chat')
          el.blur()
          const trace=window.trace={focus:null,write:null,reaction:null,writes:0}
          const later=fn=>setTimeout(()=>{fn();trace.reaction=Date.now()},delay)
          el.addEventListener('focus',()=>{
            trace.focus=Date.now()
            if(mode==='rascunho no foco') later(()=>{el.value='Rascunho recuperado'})
          },{once:true})
          el.addEventListener('input',()=>{
            trace.write=Date.now()
            trace.writes++
            if(mode==='troca após entrada') later(()=>{
              const next=el.cloneNode(true)
              next.value=''
              el.replaceWith(next)
            })
          })
        },{mode,delay})
        await panel.evaluate(()=>{
          const status=document.getElementById('status')
          window.readyAt=null
          window.readyObserver?.disconnect()
          window.readyObserver=new MutationObserver(()=>{
            if(/Pronto\./i.test(status.textContent)&&window.readyAt===null) window.readyAt=Date.now()
          })
          window.readyObserver.observe(status,{subtree:true,childList:true,characterData:true})
        })
        await relay(2)
        await p.waitForFunction(()=>!!window.trace.reaction,null,{timeout:4500})
        // Damos tempo para o painel atualizar o recado após a mudança.
        await p.waitForTimeout(180)
        const trace=await p.evaluate(()=>window.trace)
        const {readyAt,status}=await panel.evaluate(()=>({readyAt:window.readyAt,status:document.getElementById('status').textContent}))
        const current=await value()
        const visible=current==='Rascunho recuperado'?'rascunho':!current?'vazio':'outro'
        const state=/Pronto\./i.test(status)?'pronto':/já tem um texto/i.test(status)?'ocupada':/trocou a caixa/i.test(status)?'trocada':/não consegui conferir/i.test(status)?'incerta':'outro'
        const t0=mode==='rascunho no foco'?trace.focus:trace.write
        assert.ok(t0&&trace.reaction&&trace.focus,'A página precisa ter reagido ao evento previsto')
        assert.equal(await p.locator('#notas').inputValue(),'')
        assert.ok(trace.writes<=1,'Não deve repetir a escrita')
        const diff=readyAt===null?null:trace.reaction-readyAt
        // Um aviso de sucesso ANTES da mudança pode ficar desatualizado. Medimos esse caso em separado.
        const stale=state==='pronto'&&visible!=='outro'
        results.push({name,scenario,actualMs:trace.reaction-t0,writes:trace.writes,visible,state,afterReadyMs:diff,stale})
        await panel.bringToFront();await panel.click('#no')
        await panel.waitForSelector(button+':not([disabled])',{timeout:4000})
      }
    }
    console.table(results)
    console.log('Avisos de sucesso que ficaram desatualizados:',results.filter(r=>r.stale&&r.afterReadyMs>0).length,'de',results.length)
    assert.equal(results.length,12)
    for(const r of results){
      if(r.scenario.startsWith('rascunho')) assert.equal(r.visible,'rascunho','Rascunho perdido')
      else assert.equal(r.visible,'vazio')
      if(r.stale) assert.ok(r.afterReadyMs>0,'Verificar a ordem dos eventos: a mudança pode ter precedido o aviso de sucesso.')
    }
  }finally{
    await browser.close()
    // Remove somente o diretório criado por mkdtempSync nesta execução.
    if(path.dirname(work)===path.resolve(os.tmpdir())&&path.basename(work).startsWith('crown-ponte-'))
      fs.rmSync(work,{recursive:true,force:true,maxRetries:3})
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
