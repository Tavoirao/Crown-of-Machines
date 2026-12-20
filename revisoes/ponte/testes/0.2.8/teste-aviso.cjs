// Na raiz do projeto, node teste-aviso.cjs [pasta com Playwright]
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
      // Alteramos a caixa SÓ depois de o painel indicar o primeiro sucesso.
      // Assim o teste não depende da duração escolhida para a espera inicial.
      for(const scenario of ['valor sem evento','caixa trocada','edição manual','caixa vazia']){
        await p.reload()
        await link(urls[i])
        const sample='Mensagem fictícia para o caso de '+scenario+' em '+name
        await panel.bringToFront()
        await panel.waitForSelector(button+':not([disabled])',{timeout:5000})
        await panel.evaluate(t=>navigator.clipboard.writeText(t),sample)
        await panel.click(button)
        await panel.waitForFunction(()=>!document.getElementById('no').disabled&&document.getElementById('no').style.display==='block',null,{timeout:5000})
        await p.click('#chat')
        const status=()=>panel.locator('#status').innerText()
        const saved=()=>panel.evaluate(async()=>{const {pending,log=[]}=await chrome.storage.local.get(['pending','log']);return {pending,count:log.length}})
        const chat=p.locator('#chat')
        await p.waitForFunction(t=>document.getElementById('chat').value.endsWith(t),sample,{timeout:4500})
        await panel.waitForFunction(()=>/Pronto\./i.test(document.getElementById('status').textContent),null,{timeout:4500})
        const before=await saved(),success=await status()
        assert.equal(before.pending.texto,sample)
        // Alterar outro campo não deve mudar o aviso.
        await p.locator('#notas').fill('Anotação independente')
        await p.waitForTimeout(300)
        assert.equal(await status(),success,'As notas não fazem parte do repasse')
        const expected=['caixa trocada','caixa vazia'].includes(scenario)?'':'Rascunho de teste'
        if(scenario==='valor sem evento') await chat.evaluate((el,t)=>el.value=t,expected)
        else if(scenario==='caixa trocada') await chat.evaluate(el=>{const next=el.cloneNode(true);next.value='';el.replaceWith(next)})
        else await chat.fill(expected)
        // Um segundo é a janela de observação do teste. Não é uma espera de produção.
        await p.waitForTimeout(1000)
        const after=await status()
        const alert=!!after.trim()&&after!==success&&!/Pronto\./i.test(after)
        assert.equal(await chat.inputValue(),expected,'A extensão não deve refazer a escrita')
        assert.equal(await p.locator('#notas').inputValue(),'Anotação independente')
        const current=await saved()
        assert.equal(current.pending?.texto,sample,'A mensagem original precisa continuar pendente')
        assert.equal(current.count,before.count,'Nenhum evento na caixa confirma o envio')
        // Simula uma decisão no painel. Não há envio ao site. Depois disso, mudanças no campo
        // não podem reaproveitar o aviso daquela mensagem ou modificar o registro.
        const confirm=scenario==='caixa vazia'
        await panel.bringToFront()
        await panel.click(confirm?'#yes':'#no')
        await panel.waitForSelector(button+':not([disabled])',{timeout:4000})
        const final=await status()
        await p.bringToFront()
        await chat.fill('Texto de uma interação posterior')
        await p.waitForTimeout(400)
        assert.equal(await status(),final,'Aviso tardio depois da decisão')
        const end=await saved()
        assert.ok(!end.pending)
        assert.equal(end.count,before.count+Number(confirm))
        results.push({name,scenario,alert,closed:true})
      }
    }
    console.table(results)
    assert.equal(results.length,8)
    assert.ok(results.every(r=>r.alert),'O painel manteve o aviso de sucesso depois da mudança na caixa escolhida')
  }finally{
    await browser.close()
    // Remove somente o diretório criado por mkdtempSync nesta execução.
    if(path.dirname(work)===path.resolve(os.tmpdir())&&path.basename(work).startsWith('crown-ponte-'))
      fs.rmSync(work,{recursive:true,force:true,maxRetries:3})
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
