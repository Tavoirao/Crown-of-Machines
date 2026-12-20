// Na raiz do projeto, node teste-aviso-duplo.cjs [pasta com Playwright]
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
    const status=()=>panel.locator('#status').innerText()
    const box=i=>pages[i].locator('#chat')
    const saved=()=>panel.evaluate(async()=>{const {pending,log=[]}=await chrome.storage.local.get(['pending','log']);return {pending,count:log.length}})
    const waitReady=()=>panel.waitForFunction(()=>!document.getElementById('no').disabled&&document.getElementById('no').style.display==='block',null,{timeout:5000})
    const ask=async text=>{
      await panel.bringToFront()
      await panel.fill('#mine',text)
      await panel.click('#both')
      await waitReady()
    }
    const choose=async(i,text)=>{
      await pages[i].click('#chat')
      await pages[i].waitForFunction(t=>document.getElementById('chat').value.endsWith(t),text,{timeout:4500})
      await waitReady()
    }
    for(const mode of ['uma caixa','duas caixas','durante o segundo preenchimento']){
      for(const i of [0,1]){await pages[i].reload();await link(urls[i])}
      const first='Primeira mensagem para escolher os dois campos no cenário '+mode
      await ask(first)
      await choose(0,first)
      await panel.bringToFront();await panel.click('#other')
      await waitReady()
      await choose(1,first)
      await panel.bringToFront();await panel.click('#yes')
      await panel.waitForSelector('#mine:not([disabled])',{timeout:4000})
      for(const i of [0,1]) await box(i).fill('')
      const initial=await saved()
      const sample='Mensagem de teste para os dois chats no cenário '+mode
      if(mode==='durante o segundo preenchimento'){
        // O primeiro destino preenchido pela versão examinada é o Claude.
        // A mudança ocorre 220 ms após o input, quando o painel ainda pode estar ocupado com o ChatGPT.
        await box(1).evaluate(el=>el.addEventListener('input',()=>setTimeout(()=>{el.value='';window.clearedAt=Date.now()},220),{once:true}))
      }
      await ask(sample)
      const completeAt=await panel.evaluate(()=>Date.now())
      assert.ok((await box(0).inputValue()).endsWith(sample))
      if(mode!=='durante o segundo preenchimento'){
        assert.ok((await box(1).inputValue()).endsWith(sample))
        await box(1).evaluate(el=>{el.value=''})
      }else await pages[1].waitForFunction(()=>!!window.clearedAt,null,{timeout:3500})
      const during=mode==='durante o segundo preenchimento'?await pages[1].evaluate(t=>window.clearedAt<t,completeAt):null
      await panel.waitForTimeout(1100)
      const afterFirst=await status()
      const warnR=s=>/Ronan|Claude/i.test(s)&&/vazi[ao]|sumiu|mudou|alterad[ao]|confira a caixa/i.test(s)
      if(mode==='duas caixas'){
        await box(0).fill('Edição local no outro destino')
        await panel.waitForTimeout(1100)
      }
      const final=await status(),stored=await saved()
      const firstWarn=warnR(afterFirst)
      const bothVisible=mode!=='duas caixas'||(warnR(final)&&/Guilherme|ChatGPT/i.test(final)&&/diferente|edição|mudou|alterad[ao]/i.test(final))
      assert.equal(await box(1).inputValue(),'')
      if(mode==='duas caixas') assert.equal(await box(0).inputValue(),'Edição local no outro destino')
      for(const i of [0,1]) assert.equal(await pages[i].locator('#notas').inputValue(),'')
      assert.equal(stored.count,initial.count)
      assert.equal(stored.pending?.texto,sample)
      results.push({mode,during,firstWarn,bothVisible,shown:final.slice(0,120)})
      await panel.bringToFront();await panel.click('#no')
      await panel.waitForSelector('#mine:not([disabled])',{timeout:4000})
      assert.equal((await saved()).count,initial.count)
    }
    console.table(results)
    assert.ok(results.every(r=>r.firstWarn&&r.bothVisible),'Uma alteração deixou de aparecer no repasse duplo')
  }finally{
    await browser.close()
    // Remove somente o diretório criado por mkdtempSync nesta execução.
    if(path.dirname(work)===path.resolve(os.tmpdir())&&path.basename(work).startsWith('crown-ponte-'))
      fs.rmSync(work,{recursive:true,force:true,maxRetries:3})
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
