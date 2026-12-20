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
  // Vincular de novo uma conversa cancela o pedido de clique que estivesse esperando nela e esquece a caixa apontada.
  if(role!=='sala') await chrome.scripting.executeScript({target:{tabId:tab.id},world:'ISOLATED',func:chatDisarm,args:[true]}).catch(()=>{})
  await chrome.storage.session.set({[name]:link,notice:'Aba vinculada. Confira a lista acima.'})
}
