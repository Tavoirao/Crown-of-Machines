function identify(address) {
  const u=new URL(address)
  if(u.username || u.password) return
  if(u.origin==='https://chatgpt.com' && /^\/(?:g\/[^/]+\/)?c\/[\w-]+\/?$/.test(u.pathname)) return 'gpt'
  if(u.origin==='https://claude.ai' && /^\/chat\/[\w-]+\/?$/.test(u.pathname)) return 'claude'
  const parts=u.hostname.split('.').map(Number)
  const [a,b]=parts
  const local=u.hostname==='localhost'||(parts.length===4 && parts.every(n=>Number.isInteger(n)&&n>=0&&n<=255)
    && (a===10||a===127||a===192&&b===168||a===172&&b>=16&&b<=31))
  if(local && u.protocol==='http:' && u.port==='8765' && u.pathname==='/' && !u.search && /^#sala\/[\w-]{20,64}$/.test(u.hash)) return 'sala'
}

// Executada somente no documento da sala local selecionada. Nunca nos chats.
async function localRoom(origin, expected, text) {
  if(location.origin!==origin || location.pathname!=='/' || !/^#sala\/[\w-]{20,64}$/.test(location.hash)) return null
  const headers={'X-Viewer':location.hash.slice(6),'Content-Type':'application/json'}
  const request=(path,options={})=>fetch(path,{headers,redirect:'error',credentials:'omit',signal:AbortSignal.timeout(6000),...options})
  const check=await request('/conversa?apos=999999999')
  if(!check.ok) return null
  const {role,mode}=await check.json()
  if(!['guilherme','ronan'].includes(role)||mode==='dialogo') return null
  if(!expected) return role
  if(role!==expected || !text?.trim() || text.length>4000) return null
  const res=await request('/conversa',{method:'POST',body:JSON.stringify({text})})
  return res.ok && (await res.json()).ok ? role : null
}
