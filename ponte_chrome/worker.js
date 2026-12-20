importScripts('core.js')
chrome.action.onClicked.addListener(tab=>{
  chrome.sidePanel.open({windowId:tab.windowId}).catch(()=>{})
  bind(tab).catch(()=>chrome.storage.session.set({notice:'Falha ao vincular. Confira se o Demo está aberto e clique novamente.'}))
})
async function bind(tab){
  const role=identify(tab.url)
  if(!role) return chrome.storage.session.set({notice:'Abra uma conversa original ou SALA do Demo e clique de novo. O link JUIZ é só para acompanhar.'})
  const u=new URL(tab.url)
  const link={id:tab.id,windowId:tab.windowId,origin:u.origin,path:u.pathname}
  let name=role
  if(role==='sala'){
    const [reply]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:localRoom,args:[u.origin,null,null]})
    if(!['guilherme','ronan'].includes(reply.result)) throw Error()
    name=reply.result
    link.doc=reply.documentId
  }
  // 0.2.4: vincular de novo uma conversa esquece a caixa que tinha sido apontada nela.
  if(role!=='sala') await chrome.scripting.executeScript({target:{tabId:tab.id},
    func:()=>{for(const e of document.querySelectorAll('[data-ponte-caixa]')) e.removeAttribute('data-ponte-caixa')}}).catch(()=>{})
  await chrome.storage.session.set({[name]:link,notice:'Aba vinculada. Confira a lista acima.'})
}
