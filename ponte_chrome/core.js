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

// Executada na aba de chat vinculada, somente quando Gustavo clica num botão de repasse.
// Põe o texto na caixa de mensagem. Não lê a conversa, não clica em Enviar e não aperta Enter.
// Devolve ok (a caixa ficou com o texto inteiro, e só ele), changed (a caixa mudou) e how (o caminho usado ou o motivo da recusa).
async function chatWrite(text, kind, origin, path) {
  const same=()=>!origin||(location.origin===origin&&location.pathname===path)
  const lost={ok:false,changed:false,how:'perdida'}
  if(!same()) return lost
  const shown=e=>{const r=e.getBoundingClientRect();return r.width>120&&r.height>8&&getComputedStyle(e).visibility!=='hidden'}
  const usable=e=>shown(e)&&!e.readOnly&&!e.disabled&&(e.matches('textarea')||e.isContentEditable)
  // 0.2.4: a caixa que o Gustavo apontou com um clique nesta página (chatAim) vale mais que a escolha automática.
  // 0.2.5: a marca guarda a conversa em que o clique aconteceu. Em outra conversa ela não vale.
  const here=location.origin+location.pathname
  const pointed=[...document.querySelectorAll('[data-ponte-caixa]')].filter(e=>usable(e)&&e.getAttribute('data-ponte-caixa')===here)
  const chosen=pointed.length===1
  let box=chosen?pointed[0]:null
  if(!box){
    // 0.2.3: escolha automática. Só a caixa de mensagem conhecida de cada site, e só se houver exatamente uma à vista.
    // Qualquer outra caixa da página (notas, busca, editor de documento) fica de fora. Na dúvida, não escreve.
    const where={gpt:'#prompt-textarea',claude:'.ProseMirror[contenteditable="true"]'}[kind]
    if(!where) return {ok:false,changed:false,how:'sem caixa'}
    const boxes=[...document.querySelectorAll(where)].filter(usable)
    if(boxes.length!==1) return {ok:false,changed:false,how:boxes.length?'mais de uma caixa':'sem caixa'}
    box=boxes[0]
  }
  if(kind==='claude'&&!chosen){
    const region=box.closest('[aria-label],[data-testid],aside,dialog,[role="dialog"]')
    const description=[box.getAttribute('aria-label'),box.getAttribute('data-testid'),region?.getAttribute('aria-label'),region?.getAttribute('data-testid')].join(' ')
    if(/\b(notes?|notas?|bloco|search|busca|documento|document|artifact|artefato)\b/i.test(description)||box.closest('aside,dialog,[role="dialog"]'))return {ok:false,changed:false,how:'sem caixa'}
    // 0.2.5: no Claude, a escolha automática só vale se a própria caixa disser que é a caixa de mensagem
    // (rótulo, identificador de teste ou texto de fundo dela mesma). Sem isso, a Ponte devolve "sem caixa" e pede o clique do Gustavo.
    const named=[box.getAttribute('aria-label'),box.getAttribute('data-testid'),box.getAttribute('placeholder'),box.getAttribute('data-placeholder'),
      box.getAttribute('aria-placeholder'),box.querySelector?.('[data-placeholder]')?.getAttribute('data-placeholder')].join(' ')
    if(!/\b(prompt|messages?|mensage(?:m|ns)|reply|respo(?:nd\w*|sta))\b/i.test(named)) return {ok:false,changed:false,how:'sem caixa'}
  }
  const plain=box.matches('textarea')
  const raw=()=>(plain?box.value:box.innerText)||''
  const exact=s=>s.normalize('NFC').replace(/[\u200b\ufeff]+/g,'').replace(/\u00a0/g,' ').replace(/\r\n?/g,'\n').replace(/[ \t]+\n/g,'\n').replace(/\n+/g,'\n').trim()
  // 0.2.2: a caixa tem de estar vazia. Um texto que já estava lá não é misturado com a mensagem nova.
  if(exact(raw())) return {ok:false,changed:false,how:'ocupada'}
  // Mantém os espaços entre palavras e normaliza finais de linha e parágrafos duplicados pelo editor.
  // A única folga é para marcas de negrito, itálico, riscado e código em par, que um editor pode transformar em formatação.
  const soft=s=>exact(s.normalize('NFC').replace(/(\*\*|__|~~)(?=\S)(.+?)(?<=\S)\1/g,'$2').replace(/(\*|_|`)(?=\S)(.+?)(?<=\S)\1/g,'$2'))
  const pause=ms=>new Promise(done=>setTimeout(done,ms))
  const settle=async()=>{for(let i=0;i<16&&!exact(raw());i++) await pause(50)}
  let how
  box.focus()
  if(!same()) return lost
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
    if(!same()||!box.isConnected||!box.contains(document.activeElement))return lost
    if(exact(raw()))return {ok:false,changed:false,how:'ocupada'}
    const data=new DataTransfer()
    data.setData('text/plain',text)
    const paste=new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true})
    box.dispatchEvent(paste)
    how='colar'
    await settle()
    // Só digita se nenhum editor aceitou a colagem. Evita texto em dobro.
    if(!exact(raw()) && !paste.defaultPrevented){
      if(!same()||!box.isConnected||!box.contains(document.activeElement))return lost
      document.execCommand('insertText',false,text)
      how='digitar'
    }
  }
  await settle()
  const got=raw()
  const changed=exact(got)!==''
  const ok=exact(got)===exact(text)||soft(got)===soft(text)
  if(changed){
    // Moldura por 5 segundos em volta da caixa que recebeu o texto: verde se conferiu, laranja se não.
    const r=box.getBoundingClientRect(),frame=document.createElement('div')
    document.getElementById('ponte-moldura')?.remove()
    frame.id='ponte-moldura'
    frame.style.cssText='position:fixed;z-index:2147483647;pointer-events:none;border-radius:12px;border:5px solid '+(ok?'#7ff0c0':'#ffb84d')+
      ';left:'+(r.left-6)+'px;top:'+(r.top-6)+'px;width:'+(r.width+12)+'px;height:'+(r.height+12)+'px'
    document.body.append(frame)
    setTimeout(()=>frame.remove(),5000)
  }
  return {ok,changed,how}
}

// Executada na aba de chat quando a escolha automática da caixa não deu certo. Não escreve nada.
// Espera um clique de verdade do Gustavo dentro de uma caixa de texto e marca essa caixa como a caixa de mensagem desta conversa.
// 0.2.5, depois da revisão da 0.2.4. O pedido:
// - vale para um clique só e para esta conversa;
// - acaba sozinho depois de 1 minuto (limit), se a conversa mudar, se chegar um pedido novo ou se o painel mandar (chatDisarm);
// - só marca a caixa se o painel da Ponte responder que este pedido (token) ainda está esperando.
// Painel fechado, pedido encerrado ou de outra pendência: o clique é ignorado.
function chatAim(origin, path, token, limit=60000) {
  const same=()=>location.origin===origin&&location.pathname===path
  if(!same()) return 'perdida'
  const TAG='data-ponte-caixa',EDIT='[contenteditable="true"],[contenteditable="plaintext-only"],textarea'
  globalThis.__ponteMira?.stop()
  for(const stale of document.querySelectorAll('['+TAG+']')) stale.removeAttribute(TAG)
  const say=async message=>{try{return await chrome.runtime.sendMessage({...message,pedido:token})}catch{}}
  const other=event=>{try{return new URL(event.destination.url).pathname!==path}catch{return true}}
  const stop=()=>{
    document.removeEventListener('pointerdown',aim,true)
    clearTimeout(timer)
    try{navigation.removeEventListener('navigate',away)}catch{}
    if(globalThis.__ponteMira?.stop===stop) globalThis.__ponteMira=null
  }
  // O pedido acabou sem clique. O aviso ao painel só serve para ele trocar o recado na tela.
  const end=why=>{stop();say({ponte:'fim',motivo:why})}
  const away=event=>{if(other(event)) end('conversa')}
  const aim=async event=>{
    const spot=event.composedPath?.()[0]||event.target
    const hit=event.isTrusted&&spot instanceof Element?spot.closest(EDIT):null
    if(!hit||hit.readOnly||hit.disabled) return
    stop()
    // Só chega aqui fora da conversa se o navegador não avisou da troca: o pedido acaba do mesmo jeito.
    if(!same()) return void say({ponte:'fim',motivo:'conversa'})
    const live=(await say({ponte:'clique'}))?.ok===true
    if(!live||!hit.isConnected||!same()) return
    for(const stale of document.querySelectorAll('['+TAG+']')) stale.removeAttribute(TAG)
    hit.setAttribute(TAG,origin+path)
    // Sair desta conversa apaga a marca. Na volta, a Ponte pede o clique de novo.
    try{navigation.addEventListener('navigate',function leave(event){
      if(!other(event)) return
      hit.removeAttribute(TAG)
      navigation.removeEventListener('navigate',leave)
    })}catch{}
    say({ponte:'caixa'})
  }
  const timer=setTimeout(()=>end('tempo'),limit)
  document.addEventListener('pointerdown',aim,true)
  try{navigation.addEventListener('navigate',away)}catch{}
  globalThis.__ponteMira={stop}
  return 'armada'
}

// 0.2.5. Cancela nesta página um pedido de clique que ainda estivesse esperando.
// Com clear, apaga também a caixa que já estava apontada (usado ao vincular a conversa de novo).
function chatDisarm(clear) {
  globalThis.__ponteMira?.stop()
  if(clear) for(const stale of document.querySelectorAll('[data-ponte-caixa]')) stale.removeAttribute('data-ponte-caixa')
  return true
}
