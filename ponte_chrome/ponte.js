const $=id=>document.getElementById(id)
const names={gpt:'ChatGPT · Guilherme',claude:'Claude · Ronan',guilherme:'Sala Guilherme',ronan:'Sala Ronan'}
let busy=false,ready=false,last='',copied=''
function note(text){$('status').textContent=text}
function update(){
  const text=$('message').value.trim()
  $('count').textContent=text.length+' / 4.000 caracteres'
  $('send').disabled=busy||!ready||!text||text.length>4000||last===$('source').value+'\n'+text
  for(const id of ['source','message','reset']) $(id).disabled=busy
}
async function check(){
  const links=await chrome.storage.session.get(null)
  const win=await chrome.windows.getCurrent()
  let valid=true
  const box=document.createDocumentFragment()
  for(const [key,name] of Object.entries(names)){
    const entry=links[key]
    let ok=false
    if(entry && entry.windowId===win.id){
      try{
        const tab=await chrome.tabs.get(entry.id)
        const url=new URL(tab.url)
        ok=!tab.pendingUrl && url.origin===entry.origin && url.pathname===entry.path &&
          identify(tab.url)===(entry.doc?'sala':key)
      }catch{}
    }
    const row=document.createElement('div'),badge=document.createElement('b')
    badge.textContent=ok?'✓ Vinculada':'Vincular'
    badge.className=ok?'ok':''
    row.append(name,badge);box.append(row)
    valid=valid&&ok
  }
  $('list').replaceChildren(box)
  ready=valid&&links.guilherme.origin===links.ronan.origin&&links.guilherme.id!==links.ronan.id
  update()
  return ready?links:null
}
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='session'){check();if(changes.notice) note(changes.notice.newValue||'')}
})
chrome.tabs.onRemoved.addListener(()=>check())
chrome.tabs.onUpdated.addListener((id,change)=>{if(change.status==='complete') check()})
$('message').oninput=update
$('source').onchange=update
$('reset').onclick=async()=>{
  await chrome.storage.session.clear()
  $('message').value=last=copied=''
  $('copy').style.display='none'
  note('Abas desvinculadas. O diário do painel permanece no PC.')
  await check()
}
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(copied);note('Copiada. Confira o destino e cole com Ctrl + V.')}
  catch{note('Selecione e copie o texto manualmente.')}
}
$('send').onclick=async()=>{
  if(busy||$('send').disabled) return
  const author=$('source').value, text=$('message').value.trim()
  const target=author==='guilherme'?'claude':'gpt'
  if(/#sala\/|:8765\/#/.test(text)) return note('Remova os links privados antes de continuar.')
  busy=true;update()
  let saved=false
  try{
    const clip=navigator.clipboard.writeText(text).then(()=>true,()=>false)
    const links=await check()
    if(!links) return note('Vincule as quatro abas nesta janela, com as duas salas do mesmo painel.')
    const room=links[author],dest=links[target]
    const [answer]=await chrome.scripting.executeScript({
      target:{tabId:room.id,documentIds:[room.doc]},func:localRoom,args:[room.origin,author,text]})
    if(answer.result!==author) throw Error()
    saved=true
    last=author+'\n'+text
    copied=text
    $('copy').hidden=false
    $('copy').style.display='block'
    $('source').value=author==='guilherme'?'ronan':'guilherme'
    $('message').value=''
    if(!await clip) return note('Registrada. Use Copiar novamente e abra '+names[target]+'.')
    const current=await check()
    if(!current||current[target].id!==dest.id||current[target].path!==dest.path) throw Error()
    await chrome.tabs.update(dest.id,{active:true})
    note('Registrada. Confira '+names[target]+', cole com Ctrl + V e pressione Enter.')
  }catch{
    note(saved?'Registrada. Abra o destino manualmente.':'Sem confirmação. Confira o diário antes de repetir. Se recarregou uma sala, vincule-a novamente.')
  }finally{busy=false;update()}
}
check()
