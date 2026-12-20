// Na raiz do projeto, node teste-foco.cjs [pasta com Playwright]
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
      for(const scenario of ['recusa','rascunho ao focar','troca ao focar','troca após input']){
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
        // O primeiro repasse foi confirmado, o editor está vazio e o foco ficou fora dele.
        // A página pode reagir ao foco antes de a Ponte tentar escrever no mesmo elemento.
        await p.evaluate(s=>{
          const el=document.getElementById('chat')
          el.blur()
          window.focusCount=window.writes=0
          el.addEventListener('focus',()=>{
            window.focusCount++
            if(s==='rascunho ao focar') el.value='Texto restaurado pela página'
            if(s==='troca ao focar') el.replaceWith(el.cloneNode(true))
          },{once:true})
          el.addEventListener('input',()=>{
            window.writes++
            if(s==='recusa') el.value=''
            // Um editor pode ser remontado pelo aplicativo assim que recebe a alteração.
            if(s==='troca após input'){
              const next=el.cloneNode(true)
              next.value=''
              el.replaceWith(next)
            }
          })
        },scenario)
        await relay(2)
        const status=await panel.locator('#status').innerText()
        const clip=await panel.evaluate(()=>navigator.clipboard.readText())
        const {focusCount,writes}=await p.evaluate(()=>({focusCount:window.focusCount,writes:window.writes}))
        const current=await value()
        assert.equal(focusCount,1,'O teste precisa ter disparado o evento de foco')
        assert.equal(await p.locator('#notas').inputValue(),'')
        const reported=/Pronto\.|O texto está na caixa/i.test(status)
        const ok=scenario==='recusa' ? writes===1&&current===''&&/Ctrl \+ V/.test(status)&&clip.startsWith('[Ponte')&&clip.endsWith('etapa 2')
          :scenario==='rascunho ao focar' ? writes===0&&current==='Texto restaurado pela página'&&/já tem um texto/.test(status)
          :writes===(scenario==='troca após input'?1:0)&&current===''&&!reported
        results.push({name,scenario,writes,ok,visible:current==='Texto restaurado pela página'?'rascunho':current?'repasse':'vazio',status:status.slice(0,40)})
        await panel.bringToFront();await panel.click('#no')
        await panel.waitForSelector(button+':not([disabled])',{timeout:4000})
      }
    }
    console.table(results)
    assert.ok(results.every(r=>r.ok),'Uma reação da página deixou um rascunho sem proteção ou produziu uma confirmação incorreta.')
  }finally{
    await browser.close()
    // Remove somente o diretório criado por mkdtempSync nesta execução.
    if(path.dirname(work)===path.resolve(os.tmpdir())&&path.basename(work).startsWith('crown-ponte-'))
      fs.rmSync(work,{recursive:true,force:true,maxRetries:3})
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
