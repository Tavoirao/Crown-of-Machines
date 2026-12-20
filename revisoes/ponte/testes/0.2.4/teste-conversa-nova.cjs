// Na raiz do projeto, node teste-conversa-nova.cjs [pasta com Playwright]
// Usa um perfil temporário e respostas locais. Nenhum acesso aos chats ou à área de transferência do PC.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict')
const chromium=require(require.resolve('playwright',{paths:[process.argv[2]||process.cwd(),...(process.env.NODE_PATH||'').split(path.delimiter).filter(Boolean)]})).chromium
const root=path.resolve('ponte_chrome')
const urls=['https://chatgpt.com/','https://claude.ai/new']
const html='<!doctype html><meta charset="utf-8"><style>textarea,div{display:block;width:500px;height:100px;border:1px solid black}</style>'+
  '<div id="chat" contenteditable="true"></div><div id="notas" contenteditable="true"></div>'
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
    const keys=['gpt','claude'],buttons=['#r2g','#g2r'],prefix=['/c/','/chat/']
    const links=()=>sw.evaluate(()=>chrome.storage.session.get(null))
    const pending=()=>sw.evaluate(async()=>{const {pending,log=[]}=await chrome.storage.local.get(null);return {text:pending?.texto,count:log.length}})
    const info=page=>page.evaluate(()=>({chat:document.getElementById('chat').innerText,notes:document.getElementById('notas').innerText,marked:!!document.querySelector('[data-ponte-caixa]'),same:window.originalBody===document.body}))
    const change=async(page,method,path)=>{
      await page.evaluate(([method,path])=>history[method]({},'',path),[method,path])
      await page.waitForURL(u=>u.pathname===path)
    }
    const results=[]
    for(const method of ['pushState','replaceState']){
      await sw.evaluate(()=>chrome.storage.session.clear())
      for(const i of [0,1]){
        const p=pages[i]
        await p.goto(urls[i]);await p.evaluate(()=>{window.originalBody=document.body})
        await link(p.url())
        assert.equal((await links())[keys[i]],undefined,'A página inicial ainda não identifica uma conversa')
      }
      await panel.goto(panelUrl)
      for(const i of [0,1]){
        const p=pages[i], first=prefix[i]+'primeira'
        await change(p,method,first)
        assert.equal((await links())[keys[i]],undefined,'Só ganhar endereço não vincula a conversa')
        assert.equal((await info(p)).same,true)
        await link(p.url())
        assert.equal((await links())[keys[i]].path,first)
      }
      for(const i of [0,1]){
        const p=pages[i],name=keys[i],button=buttons[i]
        const sample='Teste com mensagem anterior a uma nova conversa '+name+' '+method
        await panel.bringToFront()
        await panel.waitForSelector(button+':not([disabled])',{timeout:5000})
        await panel.evaluate(t=>navigator.clipboard.writeText(t),sample)
        await panel.click(button)
        await panel.waitForFunction(()=>/clique uma vez|clique dentro/i.test(document.getElementById('status').textContent),null,{timeout:4000})
        assert.equal((await pending()).text,sample)
        await change(p,'pushState',new URL(urls[i]).pathname)
        await change(p,method,prefix[i]+'segunda')
        await panel.waitForFunction(async()=>{await check();return !ready},null,{timeout:4000})
        await p.bringToFront();await p.click('#notas')
        const state=await info(p)
        assert.equal(state.same,true)
        assert.equal(state.chat+state.notes,'','A mensagem da primeira conversa não pode aparecer na segunda')
        assert.deepEqual(await pending(),{text:sample,count:0})
        await link(p.url())
        await panel.waitForFunction(async()=>{await check();return ready&&document.getElementById('again').style.display==='none'},null,{timeout:4000})
        assert.deepEqual(await pending(),{text:sample,count:0})
        const final=await info(p)
        assert.equal(final.chat+final.notes,'')
        assert.equal(final.marked,false)
        await panel.bringToFront();await panel.click('#no')
        await panel.waitForSelector(button+':not([disabled])',{timeout:5000})
        assert.equal((await pending()).text,undefined)
        results.push({name,method,mesmoDocumento:state.same,pendenciaPreservada:true,escreveu:false,marcaIndevida:state.marked})
      }
    }
    console.table(results)
    assert.ok(results.every(r=>!r.marcaIndevida),'Uma espera da conversa anterior marcou as notas da conversa recém-criada.')
  }finally{
    await browser.close()
    // Remove somente o diretório criado por mkdtempSync nesta execução.
    if(path.dirname(work)===path.resolve(os.tmpdir())&&path.basename(work).startsWith('crown-ponte-'))
      fs.rmSync(work,{recursive:true,force:true,maxRetries:3})
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
