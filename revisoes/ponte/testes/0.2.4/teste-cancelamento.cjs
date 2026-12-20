// Na raiz do projeto, node teste-cancelamento.cjs [pasta com Playwright]
// Usa um perfil temporário e respostas locais. Nenhum acesso aos chats ou à área de transferência do PC.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict')
const chromium=require(require.resolve('playwright',{paths:[process.argv[2]||process.cwd(),...(process.env.NODE_PATH||'').split(path.delimiter).filter(Boolean)]})).chromium
const root=path.resolve('ponte_chrome')
const urls=['https://chatgpt.com/c/exemplo','https://claude.ai/chat/exemplo']
const html='<!doctype html><meta charset="utf-8"><style>textarea,div{display:block;width:500px;height:100px;border:1px solid black}</style>'+
  '<div id="chat" class="ProseMirror" contenteditable="true"></div><div id="notas" class="ProseMirror" contenteditable="true"></div>'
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
    const gpt=await browser.newPage(),dest=await browser.newPage()
    await gpt.goto(urls[0]);await link(urls[0])
    const results=[]
    for(const scenario of ['cancelar','mudar de conversa','vincular novamente']){
      await dest.goto(urls[1]);await link(urls[1])
      await panel.goto('chrome-extension://'+sw.url().split('/')[2]+'/ponte.html')
      const relay=async id=>{
        await panel.bringToFront()
        await panel.evaluate(v=>navigator.clipboard.writeText(v),'Cópia fictícia para verificar o destino '+id)
        await panel.click('#g2r')
        await panel.waitForFunction(()=>!document.getElementById('no').disabled&&document.getElementById('no').style.display==='block')
      }
      const cancel=async()=>{
        await panel.bringToFront()
        await panel.click('#no')
        await panel.waitForSelector('#g2r:not([disabled])',{timeout:4000})
      }
      await relay('inicial')
      assert.equal(await dest.locator('#notas').innerText(),'')
      assert.equal(await dest.locator('#chat').innerText(),'')
      if(scenario==='cancelar') await cancel()
      if(scenario==='vincular novamente') await link(urls[1])
      if(scenario==='mudar de conversa') await dest.evaluate(()=>history.pushState({},'','/chat/outra'))
      await dest.bringToFront()
      await dest.click('#notas')
      if(scenario==='mudar de conversa'){
        await dest.evaluate(()=>history.back())
        await dest.waitForURL(urls[1])
      }
      if(scenario!=='cancelar')await cancel()
      const marked=await dest.locator('#notas').getAttribute('data-ponte-caixa')
      await relay('seguinte')
      const notes=await dest.locator('#notas').innerText()
      const chat=await dest.locator('#chat').innerText()
      results.push({scenario,marked:!!marked,notes:notes.length,chat:chat.length})
      await cancel()
    }
    console.table(results)
    assert.ok(results.every(r=>!r.marked&&!r.notes&&!r.chat),'Um pedido antigo selecionou um campo ou preencheu o repasse seguinte sem nova escolha.')
  }finally{
    await browser.close()
    // Remove somente o diretório criado por mkdtempSync nesta execução.
    if(path.dirname(work)===path.resolve(os.tmpdir())&&path.basename(work).startsWith('crown-ponte-'))
      fs.rmSync(work,{recursive:true,force:true,maxRetries:3})
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
