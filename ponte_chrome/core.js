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
// 0.2.6: só escreve na caixa que o Gustavo mostrou com um clique nesta conversa (chatAim). Não há mais escolha automática,
// nem com uma caixa só à vista: sem caixa mostrada, devolve "sem caixa" e a Ponte pede o clique.
// 0.2.7: a escolha é o próprio elemento que recebeu o clique, guardado no contexto da extensão, fora do alcance da página.
// Uma cópia dele, mesmo com todos os atributos, é outro elemento e não vale. Por isso esta função só roda no contexto da extensão.
// 0.2.8: o foco e a própria escrita são pontos de risco, porque a página pode reagir a eles restaurando um rascunho ou trocando a caixa.
// A caixa é conferida de novo depois do foco, antes de escrever, e outra vez antes de dizer que deu certo.
// 0.2.9: nenhuma pausa garante que a página não vá mexer na caixa depois. Por isso, quando o texto confere, a Ponte continua
// olhando a caixa enquanto a mensagem espera o ENVIEI e avisa o painel, uma vez, se o conteúdo mudar ou a caixa for trocada.
// kind não é mais usado. Continua na lista só para a chamada não mudar.
async function chatWrite(text, kind, origin, path) {
  // Uma escrita nova encerra a vigia da anterior.
  globalThis.__ponteVigia?.stop()
  const same=()=>!origin||(location.origin===origin&&location.pathname===path)
  const lost={ok:false,changed:false,how:'perdida'}
  if(!same()) return lost
  const shown=e=>{const r=e.getBoundingClientRect();return r.width>120&&r.height>8&&getComputedStyle(e).visibility!=='hidden'}
  const usable=e=>shown(e)&&!e.readOnly&&!e.disabled&&(e.matches('textarea')||e.isContentEditable)
  // A escolha vale enquanto for este mesmo elemento, guardado pela extensão, ligado a esta página, nesta conversa e à vista.
  const TAG='data-ponte-caixa',here=location.origin+location.pathname
  const valid=el=>!!el&&globalThis.__ponteCaixa?.el===el&&globalThis.__ponteCaixa.where===here&&el.isConnected&&el.ownerDocument===document&&usable(el)
  const box=valid(globalThis.__ponteCaixa?.el)?globalThis.__ponteCaixa.el:null
  // A marca data-ponte-caixa é só um aviso visível de qual caixa foi escolhida. Em qualquer outro elemento ela é apagada.
  for(const stray of document.querySelectorAll('['+TAG+']')) if(stray!==box) stray.removeAttribute(TAG)
  const none={ok:false,changed:false,how:'sem caixa'},taken={ok:false,changed:false,how:'ocupada'}
  // A página trocou a caixa depois de a escrita ter começado. Não dá para conferir, então não é sucesso, e a Ponte não escreve de novo sozinha.
  const swapped={ok:false,changed:true,how:'trocada'}
  if(!box) return none
  if(box.getAttribute(TAG)!==here) box.setAttribute(TAG,here)
  const plain=box.matches('textarea')
  const raw=()=>(plain?box.value:box.innerText)||''
  const exact=s=>s.normalize('NFC').replace(/[\u200b\ufeff]+/g,'').replace(/\u00a0/g,' ').replace(/\r\n?/g,'\n').replace(/[ \t]+\n/g,'\n').replace(/\n+/g,'\n').trim()
  // 0.2.2: a caixa tem de estar vazia. Um texto que já estava lá não é misturado com a mensagem nova.
  if(exact(raw())) return taken
  // Mantém os espaços entre palavras e normaliza finais de linha e parágrafos duplicados pelo editor.
  // A única folga é para marcas de negrito, itálico, riscado e código em par, que um editor pode transformar em formatação.
  const soft=s=>exact(s.normalize('NFC').replace(/(\*\*|__|~~)(?=\S)(.+?)(?<=\S)\1/g,'$2').replace(/(\*|_|`)(?=\S)(.+?)(?<=\S)\1/g,'$2'))
  const pause=ms=>new Promise(done=>setTimeout(done,ms))
  const settle=async()=>{for(let i=0;i<16&&valid(box)&&!exact(raw());i++) await pause(50)}
  let how
  box.focus()
  if(!plain&&box.isConnected){
    const range=document.createRange()
    range.selectNodeContents(box);range.collapse(false)
    const selection=getSelection()
    selection.removeAllRanges();selection.addRange(range)
  }
  // Pausa curta para a página reagir ao foco, na hora ou logo depois. Depois dela, a conferência e a escrita vêm juntas, sem nenhuma espera no meio.
  await pause(60)
  if(!same()) return lost
  // A página trocou ou tirou a caixa ao receber o foco. Nada foi escrito: a Ponte pede nova escolha.
  if(!valid(box)) return none
  // A página restaurou um rascunho ao receber o foco. Ele fica como está.
  if(exact(raw())) return taken
  if(plain){
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(box,text)
    box.dispatchEvent(new Event('input',{bubbles:true}))
    how='textarea'
  }else{
    if(!box.contains(document.activeElement)) return lost
    const data=new DataTransfer()
    data.setData('text/plain',text)
    const paste=new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true})
    box.dispatchEvent(paste)
    how='colar'
    await settle()
    if(!same()) return lost
    if(!valid(box)) return swapped
    // Só digita se nenhum editor aceitou a colagem. Evita texto em dobro.
    if(!exact(raw()) && !paste.defaultPrevented){
      if(!box.contains(document.activeElement)) return lost
      document.execCommand('insertText',false,text)
      how='digitar'
    }
  }
  await settle()
  // Outra pausa curta, para a página reagir à escrita (por exemplo, remontando o editor) antes da conferência final.
  await pause(120)
  if(!same()) return lost
  // A conferência final só vale no elemento que continua na página. O texto pode ter ido para uma caixa que já saiu da tela.
  if(!valid(box)) return swapped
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
  if(!ok) return {ok,changed,how}
  // A vigia. Olha só a caixa escolhida e só conta o que viu: ficou vazia, ficou com outro texto ou foi trocada.
  // Não adivinha o motivo. A caixa pode esvaziar porque o Gustavo enviou, porque apagou ou porque o texto se perdeu. Quem decide é ele.
  // Junto vai um dado a mais: se o navegador registrou algum toque de verdade dele na página depois da escrita (tecla, clique, colagem).
  // Evento fabricado pela página não conta como toque. Isso só muda a frase do aviso, nunca esconde o aviso.
  // Ela não escreve nada. Para quando a conversa muda, quando o painel manda (chatDisarm), quando chega outra escrita,
  // depois do primeiro aviso ou depois de 10 minutos. Desde a 0.2.12, nos três primeiros casos e no último ela avisa que parou.
  const vez=Date.now().toString(36)+Math.random().toString(36).slice(2,8),until=Date.now()+600000
  const TOUCH=['pointerdown','keydown','beforeinput','input','paste','cut','drop','compositionstart']
  let on=true,touched=false
  const seen=event=>{if(event.isTrusted) touched=true}
  // 0.2.13: quando a aba volta a ficar à vista, a vigia confere na hora, sem esperar o temporizador (que o navegador espaça em aba escondida).
  const back=()=>{if(!document.hidden) peek()}
  const stop=()=>{
    on=false
    for(const type of TOUCH) document.removeEventListener(type,seen,true)
    document.removeEventListener('visibilitychange',back)
    if(globalThis.__ponteVigia?.stop===stop) globalThis.__ponteVigia=null
  }
  // Uma conferência da caixa, agora. A vigia chama a cada 60 ms. Desde a 0.2.11, o painel reaberto também pede uma (chatSeen),
  // para não depender da próxima olhada: numa aba escondida o navegador espaça os temporizadores.
  // O aviso. 0.2.11: o que a vigia viu fica guardado aqui na página. Se o painel estiver fechado nesta hora, ele pergunta ao reabrir (chatSeen).
  const tell=why=>{
    stop()
    globalThis.__ponteVisto={vez,motivo:why,tocou:touched}
    try{chrome.runtime.sendMessage({ponte:'mudou',vez,motivo:why,tocou:touched}).catch(()=>{})}catch{}
  }
  const peek=()=>{
    if(!on) return
    // 0.2.12, decisão do Gustavo: a vigia não para mais calada. Se a aba saiu da conversa ou se passaram os 10 minutos,
    // ela avisa que parou de olhar, para o painel trocar o "Pronto" por esse aviso.
    if(!same()) return tell('conversa')
    if(Date.now()>until) return tell('prazo')
    const now=valid(box)?raw():null
    const why=now===null?'trocada':exact(now)===exact(text)||soft(now)===soft(text)?'':exact(now)?'outro':'vazia'
    if(why) tell(why)
  }
  const look=()=>{
    peek()
    // unref só existe fora do navegador: evita prender um teste de unidade que chegue até aqui.
    if(on) setTimeout(look,60)?.unref?.()
  }
  for(const type of TOUCH) document.addEventListener(type,seen,true)
  document.addEventListener('visibilitychange',back)
  // quit: a vigia é mandada parar de fora (chatDisarm). Se ainda estava olhando, avisa que parou. O painel que mandou parar já não espera esse aviso e o ignora.
  globalThis.__ponteVigia={stop,vez,peek,quit:()=>{if(on) tell('parou')}}
  setTimeout(look,60)?.unref?.()
  return {ok,changed,how,vez}
}

// 0.2.11. Executada na aba de chat quando o painel reabre com uma mensagem à espera. Só responde: não escreve, não mexe na caixa nem na vigia.
// Diz se a vigia daquela escrita (vez) continua olhando, depois de uma conferência da caixa feita na hora. Se ela já avisou, diz o que viu.
// Sem vigia e sem aviso guardado, a resposta é só "não está olhando": a página carregou de novo ou a vigia parou por outro motivo.
function chatSeen(vez) {
  // Antes de responder, a vigia confere a caixa na hora. Assim a resposta vale para o estado de agora, não para o da última olhada.
  if(globalThis.__ponteVigia?.vez===vez) globalThis.__ponteVigia.peek()
  if(globalThis.__ponteVigia?.vez===vez) return {on:true}
  const last=globalThis.__ponteVisto
  return last?.vez===vez?{on:false,why:last.motivo,touched:last.tocou===true}:{on:false}
}

// Executada na aba de chat quando ainda não há caixa mostrada nesta conversa. Não escreve nada.
// Espera um clique de verdade do Gustavo dentro de uma caixa de texto e guarda esse elemento como a caixa de mensagem desta conversa.
// 0.2.7: o que vale é o elemento guardado em globalThis.__ponteCaixa, no contexto da extensão. O atributo na página é só um aviso.
// 0.2.5, depois da revisão da 0.2.4. O pedido:
// - vale para um clique só e para esta conversa;
// - acaba sozinho depois de 1 minuto (limit), se a conversa mudar, se chegar um pedido novo ou se o painel mandar (chatDisarm);
// - só marca a caixa se o painel da Ponte responder que este pedido (token) ainda está esperando.
// Painel fechado, pedido encerrado ou de outra pendência: o clique é ignorado.
function chatAim(origin, path, token, limit=60000) {
  const same=()=>location.origin===origin&&location.pathname===path
  if(!same()) return 'perdida'
  const TAG='data-ponte-caixa',EDIT='[contenteditable="true"],[contenteditable=""],[contenteditable="plaintext-only"],textarea'
  const forget=()=>{globalThis.__ponteCaixa=null;for(const stale of document.querySelectorAll('['+TAG+']')) stale.removeAttribute(TAG)}
  globalThis.__ponteMira?.stop()
  globalThis.__ponteVigia?.stop()
  forget()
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
    forget()
    globalThis.__ponteCaixa={el:hit,where:origin+path}
    hit.setAttribute(TAG,origin+path)
    // Sair desta conversa apaga a escolha. Na volta, a Ponte pede o clique de novo.
    try{navigation.addEventListener('navigate',function leave(event){
      if(!other(event)) return
      if(globalThis.__ponteCaixa?.el===hit) globalThis.__ponteCaixa=null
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

// 0.2.5. Cancela nesta página um pedido de clique que ainda estivesse esperando. Desde a 0.2.9, encerra também a vigia da caixa.
// Com clear, apaga também a caixa que já estava mostrada (ao vincular a conversa de novo e, desde a 0.2.6, ao descartar com NÃO ENVIEI).
function chatDisarm(clear) {
  globalThis.__ponteMira?.stop()
  // 0.2.12: a vigia avisa que parou. Vale para quando a conversa é vinculada de novo pelo ícone com uma mensagem ainda à espera.
  const live=globalThis.__ponteVigia
  if(live?.quit) live.quit()
  else live?.stop()
  if(clear){
    globalThis.__ponteCaixa=null
    for(const stale of document.querySelectorAll('[data-ponte-caixa]')) stale.removeAttribute('data-ponte-caixa')
  }
  return true
}
