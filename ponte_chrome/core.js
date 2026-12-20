function identify(address) {
  const u=new URL(address)
  if(u.username || u.password) return
  if(u.origin==='https://chatgpt.com' && /^\/(?:g\/[^/]+\/)?c\/[\w-]+\/?$/.test(u.pathname)) return 'gpt'
  // 0.2: além de /chat/<id>, aceita outra página de conversa do Claude cujo endereço termina num id longo.
  if(u.origin==='https://claude.ai' && (/^\/chat\/[\w-]+\/?$/.test(u.pathname) ||
    /^\/(?!share\/|public\/|project\/|settings\/|artifacts?\/)(?:[\w-]+\/)+[\w-]{20,}\/?$/.test(u.pathname))) return 'claude'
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

// 0.2. Executada na aba de chat vinculada, somente quando Gustavo clica num botão de repasse.
// Põe o texto na caixa de mensagem. Não lê a conversa, não clica em Enviar e não aperta Enter.
// Devolve ok (a caixa ficou com o texto inteiro, e só ele), changed (a caixa mudou) e how (o caminho usado).
async function chatWrite(text) {
  const shown=e=>{const r=e.getBoundingClientRect();return r.width>120&&r.height>8&&getComputedStyle(e).visibility!=='hidden'}
  const boxes=[...document.querySelectorAll('#prompt-textarea,[contenteditable="true"],[contenteditable="plaintext-only"],textarea')]
    .filter(e=>shown(e)&&!e.readOnly&&!e.disabled)
  const box=boxes.find(e=>e.id==='prompt-textarea')||boxes.filter(e=>e.classList.contains('ProseMirror')).pop()||boxes.pop()
  if(!box) return {ok:false,changed:false,how:'sem caixa'}
  const plain=box.matches('textarea')
  const raw=()=>(plain?box.value:box.innerText)||''
  // 0.2.2: a caixa tem de estar vazia. Um texto que já estava lá não é misturado com a mensagem nova.
  if(raw().replace(/[\s\u200b\ufeff]+/g,'')) return {ok:false,changed:false,how:'ocupada'}
  // Confere letras e números, para "300" e "30" não passarem por iguais. Espaços e marcas de formatação podem mudar.
  const key=s=>s.normalize('NFC').replace(/[^\p{L}\p{N}]+/gu,'')
  const pause=ms=>new Promise(done=>setTimeout(done,ms))
  const settle=async()=>{for(let i=0;i<16&&!key(raw());i++) await pause(50)}
  let how
  box.focus()
  if(plain){
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(box,text)
    box.dispatchEvent(new Event('input',{bubbles:true}))
    how='textarea'
  }else{
    const range=document.createRange()
    range.selectNodeContents(box);range.collapse(false)
    const selection=getSelection()
    selection.removeAllRanges();selection.addRange(range)
    await pause(40)
    const data=new DataTransfer()
    data.setData('text/plain',text)
    const paste=new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true})
    box.dispatchEvent(paste)
    how='colar'
    await settle()
    // Só digita se nenhum editor aceitou a colagem. Evita texto em dobro.
    if(!key(raw()) && !paste.defaultPrevented){
      document.execCommand('insertText',false,text)
      how='digitar'
    }
  }
  await settle()
  const after=key(raw())
  return {ok:after===key(text),changed:after!=='',how}
}
