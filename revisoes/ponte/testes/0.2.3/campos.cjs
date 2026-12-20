// Exercita somente chatWrite() em documentos sintéticos, sem extensão e sem perfil pessoal.
const {chromium}=require('playwright')
const fs=require('node:fs'), vm=require('node:vm')
const c=vm.createContext({URL})
vm.runInContext(fs.readFileSync('ponte_chrome/core.js','utf8'),c)
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true,chromiumSandbox:true,args:['--disable-background-networking','--disable-sync','--no-first-run']})
  try{
    const context=await browser.newContext({offline:true,serviceWorkers:'block'})
    await context.route('**/*',route=>route.abort())
    const page=await context.newPage()
    const field='<textarea id="prompt-textarea" cols="50"></textarea>'
    const sample='[Ponte · Amostra]\n\nO saldo é -3,00 pontos.'
    console.log('Chrome',browser.version())
    const pm='<div class="ProseMirror" contenteditable="true" style="width:410px;height:90px"></div>'
    for (const [label,html,modify,kind='gpt'] of [
     ['normal',field],['rascunho',field.replace('</textarea>','Rascunho</textarea>')],
     ['só notas','<label>Notas do projeto<textarea id="notas" cols="50"></textarea></label>'],
     ['duas caixas','<textarea id="mensagem" cols="50"></textarea><textarea id="notas" cols="50"></textarea>'],
     ['número',field,['3,00','3,0']],['sinal e vírgula',field,['-3,00','300']],
     ['editor comum',pm,null,'claude'],
     ['notas simples no Claude','<textarea id="notas" cols="50"></textarea>',null,'claude'],
     ['dois editores ricos',pm+pm,null,'claude'],
     ['somente notas em editor rico','<section aria-label="Notas do projeto">'+pm+'</section>',null,'claude'],
     ['mensagem e notas',field+'<textarea id="notas" cols="50"></textarea>'],
     ['alteração de espaço',field,['saldo é','saldoé']],
     ['zero caixas','<p>Nenhum campo aqui</p>']]){
      await page.setContent('<html lang="pt-BR"><body>'+html+'</body></html>')
      if(modify)await page.evaluate(([a,b])=>document.querySelector('textarea').addEventListener('input',e=>{e.target.value=e.target.value.replace(a,b)}),modify)
      const r=await page.evaluate('('+c.chatWrite.toString()+')('+JSON.stringify(sample)+','+JSON.stringify(kind)+')')
      const view=await page.evaluate(()=>[...document.querySelectorAll('textarea,[contenteditable]')].map(e=>[e.id,e.value??e.innerText]))
      console.log(label,{...r,view})
    }
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e.message.slice(0,1700));process.exitCode=1})
