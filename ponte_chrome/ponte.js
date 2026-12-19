const $=id=>document.getElementById(id)
const names={gpt:'ChatGPT · Guilherme',claude:'Claude · Ronan',guilherme:'Sala Guilherme',ronan:'Sala Ronan'}
let destination=null
let busy=false,ready=false,last='',copied=''
function note(text){$('status').textContent=text}
function update(){
  const text=$('message').value.trim()
  $('count').textContent=text.length+' / 4.000 caracteres'
  $('send').disabled=busy||!ready||!text||text.length>4000||last===$('source').value+'\n'+text
  for(const id of ['source','message','reset','copy','retry']) $(id).disabled=busy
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
  destination=null
  $('manual').value=''
  for(const id of ['copy','retry','manual']) $(id).style.display='none'
  note('Abas desvinculadas. O diário do painel permanece no PC.')
  await check()
}
async function copyText(text){
  try{
    await Promise.race([navigator.clipboard.writeText(text),new Promise((_,reject)=>setTimeout(reject,1800))])
    return true
  }catch{return false}
}
function manual(){
  $('manual').value=copied
  $('manual').style.display='block'
  $('manual').select()
}
async function openDestination(ok){
  const {target,dest}=destination
  try{
    const tab=await chrome.tabs.get(dest.id)
    const win=await chrome.windows.getCurrent()
    const url=new URL(tab.url)
    if(tab.pendingUrl || tab.windowId!==win.id || url.origin!==dest.origin ||
       url.pathname!==dest.path || identify(tab.url)!==target) throw Error()
    const opened=await chrome.tabs.update(dest.id,{active:true})
    if(!opened?.active) throw Error()
    note('Registrada no painel. '+(ok?'Confira '+names[target]+', cole com Ctrl + V e pressione Enter.':'Copie o texto abaixo com Ctrl + C e cole em '+names[target]+'.'))
  }catch{
    note('Registrada no painel. Abra a conversa original de '+names[target]+' manualmente. Não registre de novo.')
  }
  if(!ok) manual()
}
$('retry').onclick=async()=>{
  if(busy||!destination) return
  busy=true;update()
  try{await openDestination(await copyText(copied))}
  finally{busy=false;update()}
}
$('copy').onclick=async()=>{
  if(await copyText(copied)) note('Copiada. Confira o destino e cole com Ctrl + V.')
  else{manual();note('Pressione Ctrl + C para copiar o texto selecionado.')}
}
$('send').onclick=async()=>{
  if(busy||$('send').disabled) return
  const author=$('source').value, text=$('message').value.trim()
  const target=author==='guilherme'?'claude':'gpt'
  if(/#sala\/|:8765\/#/.test(text)) return note('Remova os links privados antes de continuar.')
  busy=true;update()
  let saved=false
  try{
    const clip=copyText(text)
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
    destination={target,dest}
    $('retry').textContent='Reabrir '+names[target]+' sem registrar de novo'
    $('retry').style.display='block'
    $('manual').style.display='none'
    await openDestination(await clip)
  }catch{
    note(saved?'Registrada. Abra o destino manualmente.':'Sem confirmação. Confira o diário antes de repetir. Se recarregou uma sala, vincule-a novamente.')
  }finally{busy=false;update()}
}
check()
