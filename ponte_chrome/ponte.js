const $=id=>document.getElementById(id)
const tabNames={gpt:'ChatGPT · Guilherme',claude:'Claude · Ronan',guilherme:'Painel · sala Guilherme',ronan:'Painel · sala Ronan'}
const who={
  guilherme:{tab:'gpt',short:'Guilherme',long:'Guilherme (ChatGPT)',to:'ronan'},
  ronan:{tab:'claude',short:'Ronan',long:'Ronan (Claude)',to:'guilherme'}}
const PRIVATE=/#sala\/|:8765\/#/
const chatName={gpt:'Guilherme',claude:'Ronan'}
const UNBOUND='Falta vincular. Abra a conversa do ChatGPT e a do Claude e clique no ícone da Ponte em cada uma.'
const AFTER=' Depois de enviar, clique em ENVIEI aqui na Ponte.'
const FIRST='Antes, diga se a mensagem anterior foi enviada: clique em ENVIEI ou em NÃO ENVIEI.'
let busy=false,ready=false,panel=false,last='',doubt='',redo=null,pair=null,pending=null,armed=0,asked={},aims={},watch={},changed={},early={},base=[]
// 0.2.10. O recado na tela tem duas camadas. Os avisos de mudança de caixa ficam guardados por destino (changed) até a mensagem
// ser confirmada ou descartada, e entram na frente de qualquer recado: nenhum recado posterior apaga um aviso, nem o aviso do outro chat.
// O trecho de recado que afirma que o texto está numa caixa vem marcado com sure(). Ele some assim que chega um aviso daquela caixa,
// tenha o aviso chegado antes, durante ou depois de o recado ser montado.
const sure=(key,text)=>({key,text})
const SEEN={trocada:'sumiu ou foi trocada',outro:'ficou com um texto diferente do que eu pus',vazia:'ficou vazia'}
const DUO='Se em algum chat o texto sumiu sem você ter enviado, clique em NÃO ENVIEI e mande de novo.'
const GONE={
  fechou:name=>'A aba do '+name+' fechou depois que eu escrevi, e eu parei de acompanhar a caixa.',
  pagina:name=>'A página do '+name+' carregou de novo ou mudou de endereço depois que eu escrevi, e eu parei de acompanhar a caixa.',
  conversa:name=>'A aba do '+name+' saiu da conversa depois que eu escrevi, e eu parei de acompanhar a caixa.',
  prazo:name=>'Parei de acompanhar a caixa do '+name+' depois de 10 minutos.',
  parou:name=>'Parei de acompanhar a caixa do '+name+'.',
  // 0.2.13, revisão da 0.2.12: o navegador descarregou a aba (para poupar memória, por exemplo), ou a conversa foi vinculada de novo.
  suspensa:name=>'O navegador descarregou a aba do '+name+' depois que eu escrevi, e eu parei de acompanhar a caixa.',
  vinculo:name=>'A conversa do '+name+' foi vinculada de novo depois que eu escrevi, e eu parei de acompanhar a caixa.'}
// O "Pronto" só fica na tela enquanto a Ponte está de fato olhando a caixa. A página avisa quando para de olhar.
// Este prazo é a garantia do lado do painel: se em 10 minutos não chegou aviso nenhum (página travada, aba descartada, aviso perdido),
// o próprio painel dá a vigia por encerrada.
const LIMIT=600000,GRACE=5000
function guard(item){
  setTimeout(()=>{if(watch[item.tab]===item) moved(item,'prazo',false)},Math.max(0,item.ate-Date.now())+GRACE)?.unref?.()
  beat()
}
// 0.2.13. A batida do painel. Numa aba escondida o navegador espaça os temporizadores da página: no começo, um por segundo;
// depois de uns 5 minutos, a revisão da 0.2.12 mediu avisos com cerca de 50 segundos de atraso. O painel, que está à vista, não passa por isso.
// Então, enquanto houver caixa sendo olhada, é o painel que pede à página uma conferência por segundo (chatSeen), e a resposta vale como aviso.
// Três pedidos seguidos sem resposta, e a Ponte diz que parou de acompanhar aquela caixa. Cobre também a página que some sem avisar.
const BEAT=1000
let beating=false
function beat(){
  if(beating||!Object.keys(watch).length) return
  beating=true
  setTimeout(async()=>{
    beating=false
    await pulse()
    beat()
  },BEAT)?.unref?.()
}
async function pulse(){
  await Promise.all(Object.values(watch).map(async item=>{
    // Com a aba carregando, quem pergunta é a conferência de carregamento (settle).
    if(item.settling) return
    let seen,answered=false
    try{[{result:seen}]=await within(chrome.scripting.executeScript({target:{tabId:item.tab},world:'ISOLATED',func:chatSeen,args:[item.vez]}),2000);answered=true}catch{}
    if(watch[item.tab]!==item||item.settling) return
    if(!answered){
      if((item.mute=(item.mute||0)+1)>=3) moved(item,'cego',false)
      return
    }
    item.mute=0
    if(seen?.on!==true) moved(item,typeof seen?.why==='string'?seen.why:'pagina',seen?.touched===true)
  }))
}
// Quando o painel volta a ficar à vista, confere na hora, sem esperar a próxima batida.
document.addEventListener?.('visibilitychange',()=>{if(document.visibilityState==='visible') pulse()})
// O aviso conta só o que foi visto na caixa. "Sem toque registrado" é o que o navegador registrou naquela página, não quem mudou a caixa.
// Na mensagem para os dois, o aviso de uma caixa não diz para clicar em ENVIEI: a confirmação ali vale pelos dois chats.
function fact(key,duo){
  const {why,touched}=changed[key],name=chatName[key]
  // 0.2.11: ao reabrir o painel, a vigia daquela caixa não estava mais na página. A Ponte não sabe como a caixa ficou.
  if(why==='cego') return 'Não estou mais acompanhando a caixa do '+name+'.'+(duo?'':' Olhe a caixa antes de decidir.')
  // 0.2.12, decisão do Gustavo: quando a Ponte para de olhar a caixa sem ter visto mudança, o "Pronto" vira aviso.
  if(GONE[why]) return GONE[why](name)+(duo?'':why==='prazo'||why==='parou'?' Confira a caixa antes de enviar.'+AFTER:' Se você já tinha enviado, clique em ENVIEI. Se não, clique em NÃO ENVIEI e repasse de novo.')
  // A aba avisou que está carregando, e a Ponte ainda está perguntando à página o que houve (settle). Enquanto isso, nada de "Pronto".
  if(why==='vendo') return 'A aba do '+name+' está carregando. Estou conferindo a caixa.'
  return (touched?'A caixa do ':'Atenção: a caixa do ')+name+' '+(SEEN[why]||'mudou')+' depois que eu escrevi'+(touched?'.':', sem toque registrado na página.')+
    (duo?'':touched&&why==='vazia'?' Se você enviou, clique em ENVIEI. Se não enviou, clique em NÃO ENVIEI.'
      :touched&&why==='outro'?' Se foi você que mudou, confira, envie e clique em ENVIEI. O registro guarda o texto que eu pus.'
      :' Olhe a caixa antes de enviar. Se o texto não estiver lá, clique em NÃO ENVIEI e repasse de novo.')
}
function paint(){
  const keys=['gpt','claude'].filter(key=>changed[key]),duo=pending?.para==='os dois'
  const rest=base.filter(part=>!(part.key&&changed[part.key])).map(part=>part.text??part)
  $('status').textContent=[...keys.map(key=>fact(key,duo)),...rest,duo&&keys.length?DUO:''].map(part=>part.trim()).filter(Boolean).join(' ')
}
const note=(...parts)=>{base=parts;paint()}
// 0.2.11. O que a Ponte sabe das caixas desta mensagem fica guardado junto com ela (olho), para valer depois de fechar e reabrir o painel:
// os avisos que já chegaram e, de cada caixa que ainda está sendo olhada, a aba e o código da vigia.
function keep(){
  if(!pending||pending.confirmado) return
  const vigias={}
  for(const item of Object.values(watch)) if(item.entry===pending) vigias[item.target]={tab:item.tab,vez:item.vez,ate:item.ate}
  try{chrome.storage.local.set({olho:{avisos:changed,vigias}}).catch(()=>{})}catch{}
}
const show=(id,on)=>{$(id).style.display=on?'block':'none'}
const flat=text=>text.replace(/\s+/g,' ').trim()
const within=(promise,ms)=>Promise.race([promise,new Promise((_,fail)=>setTimeout(fail,ms))])
// 0.2.2. A caixa de colar à mão só vale enquanto está à vista. Ao esconder, o texto dela é apagado.
const closePaste=()=>{$('paste').value='';show('paste',false)}
// 0.2.3. Marca das abas vinculadas na hora da entrega, para comparar na hora do ENVIEI.
const mark=(links,keys)=>keys.every(key=>links[key])
  ?keys.map(key=>[links[key].id,links[key].origin,links[key].path,links[key].doc||''].join(' ')).join(' | '):null

function update(){
  $('g2r').disabled=$('r2g').disabled=busy||!ready||!!pending
  $('both').disabled=busy||!ready||!!pending||!$('mine').value.trim()
  for(const id of ['yes','no','again','other','save','reset','wipe','paste','mine','fill']) $(id).disabled=busy
}
function count(n){
  $('count').textContent=n?n+(n===1?' mensagem guardada':' mensagens guardadas')+' neste Chrome.':'Nenhuma mensagem guardada ainda.'
}

// As duas conversas são obrigatórias. As duas salas do painel são opcionais.
async function check(){
  const links=await chrome.storage.session.get(null)
  const win=await chrome.windows.getCurrent()
  const good={}
  const box=document.createDocumentFragment()
  const line=(name,text,ok)=>{
    const row=document.createElement('div'),badge=document.createElement('b')
    badge.textContent=text
    badge.className=ok?'ok':''
    row.append(name,badge);box.append(row)
  }
  for(const [key,name] of Object.entries(tabNames)){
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
    good[key]=ok
    line(name,ok?'✓ ligada':who[key]?'opcional':'falta vincular',ok)
  }
  ready=good.gpt&&good.claude
  panel=good.guilherme&&good.ronan&&links.guilherme.origin===links.ronan.origin&&links.guilherme.id!==links.ronan.id
  line('Diário do painel',panel?'✓ ligado':'desligado',panel)
  $('list').replaceChildren(box)
  update()
  return ready?links:null
}

async function readClip(){
  try{return await within(navigator.clipboard.readText(),1800)}catch{return null}
}
async function copyText(text){
  try{await within(navigator.clipboard.writeText(text),1800);return true}catch{return false}
}

// O painel aceita até 4.000 caracteres por mensagem. Texto maior vai em partes numeradas.
function slices(text){
  if(text.length<=4000) return [text]
  const out=[]
  let rest=text
  while(rest.length>3900){
    let cut=rest.lastIndexOf('\n',3900)
    if(cut<2000) cut=rest.lastIndexOf(' ',3900)
    if(cut<2000) cut=3900
    if(/[\uD800-\uDBFF]/.test(rest[cut-1])) cut--
    out.push(rest.slice(0,cut))
    rest=rest.slice(cut)
  }
  if(rest) out.push(rest)
  return out.map((part,i)=>'[parte '+(i+1)+' de '+out.length+']\n'+part)
}
async function toPanel(links,author,text){
  const room=links[author],parts=slices(text)
  let sent=0
  for(const part of parts){
    const [answer]=await chrome.scripting.executeScript({
      target:{tabId:room.id,documentIds:[room.doc]},func:localRoom,args:[room.origin,author,part]})
    if(answer.result!==author) break
    sent++
  }
  return {sent,total:parts.length}
}

// Registro da própria Ponte, guardado neste Chrome. Serve sem o painel e pode ser baixado.
// Reservar uma só tentativa de publicação antes de chamar o painel.
// Uma nova tentativa após falha local retoma o registro sem repetir um POST.
async function record(entry){
  const {log=[]}=await chrome.storage.local.get('log')
  const t=pending.confirmado
  if(!log.some(m=>m.t===t&&m.de===entry.de&&m.para===entry.para&&m.texto===entry.texto))
    log.push({t,...entry})
  await chrome.storage.local.set({log})
  count(log.length)
}
function transcript(log){
  const two=n=>String(n).padStart(2,'0')
  const stamp=t=>{const d=new Date(t);return two(d.getDate())+'/'+two(d.getMonth()+1)+'/'+d.getFullYear()+' '+two(d.getHours())+':'+two(d.getMinutes())+':'+two(d.getSeconds())}
  const names={guilherme:'GUILHERME (ChatGPT)',ronan:'RONAN (Claude)',gustavo:'GUSTAVO','os dois':'OS DOIS'}
  const head='CROWN OF MACHINES · PONTE 0.2.13 · REGISTRO LOCAL\n'+log.length+' mensagens · baixado em '+stamp(Date.now())+
    '\nCada entrada contém a cópia original confirmada no botão ENVIEI. Edições feitas no chat não entram nesta cópia.'+
    '\nA Ponte não confere o envio: vale a confirmação dele. A hora é a da confirmação.'
  const body=log.map(m=>'['+stamp(m.t)+'] '+names[m.de]+' → '+names[m.para]+(m.painel?' · também no diário do painel':'')+'\n\n'+m.texto)
  return [head,...body].join('\n\n==========\n\n')+'\n'
}

// 0.2.1. O clique de repasse só entrega o texto ao chat. Nada vai ao registro nem ao diário do painel
// até Gustavo dizer que enviou (ENVIEI) ou que desistiu (NÃO ENVIEI). A espera sobrevive a fechar o painel lateral.
async function hold(entry){
  await chrome.storage.local.set({pending:entry,olho:{avisos:{},vigias:{}}})
  pending=entry;changed={}
  wait()
}
function wait(){
  $('yes').textContent=pending.confirmado?'Concluir registro local':pending.de==='gustavo'?'ENVIEI NOS DOIS. Registrar':'ENVIEI. Registrar'
  show('yes',true);show('no',!pending.confirmado)
  update()
}
async function release(){
  await chrome.storage.local.remove('pending')
  pending=redo=pair=null;asked={};changed={}
  // O que a Ponte sabia das caixas desta mensagem acaba com ela. Uma chave por chamada, e só depois de a mensagem já não contar: aviso atrasado não regrava nada.
  await chrome.storage.local.remove('olho')
  await disarm()
  for(const id of ['yes','no','again','other','manual']) show(id,false)
  $('manual').value=''
  closePaste()
  update()
}

// Abre a aba de destino e, se a opção estiver ligada, põe o texto na caixa. Nunca envia.
async function deliver(links,target,text){
  const dest=links[target]
  const valid=async()=>{
    try{
      const [tab,win,current]=await Promise.all([chrome.tabs.get(dest.id),chrome.windows.getCurrent(),chrome.storage.session.get(null)])
      const url=new URL(tab.url)
      return !tab.pendingUrl&&tab.windowId===win.id&&win.id===dest.windowId&&url.origin===dest.origin&&url.pathname===dest.path&&identify(tab.url)===target&&mark(current,['gpt','claude'])===mark(links,['gpt','claude'])
    }catch{return false}
  }
  try{
    if(!await valid()) return 'perdida'
    // Abre antes de escrever: o Chrome freia os temporizadores de aba escondida.
    await chrome.tabs.update(dest.id,{active:true})
  }catch{return 'perdida'}
  if(!await valid()) return 'perdida'
  if(!$('fill').checked) return 'fora'
  // 0.2.7: uma tentativa só, no contexto da própria extensão (ISOLATED). É lá que fica guardada a caixa que o Gustavo mostrou.
  // Não há mais segunda tentativa pelo contexto da página: ela só teria a marca para se guiar, e marca pode ser copiada.
  let result
  if(!await valid()) return 'perdida'
  delete early[dest.id]
  try{[{result}]=await chrome.scripting.executeScript({target:{tabId:dest.id},world:'ISOLATED',func:chatWrite,args:[text,target,dest.origin,dest.path]})}catch{return await valid()?'incerta':'perdida'}
  if(result?.how==='perdida') return 'perdida'
  // 0.2.8: a página trocou a caixa durante a escrita. Não é sucesso, e a Ponte não tenta de novo sozinha.
  if(result?.how==='trocada') return 'trocada'
  if(result?.ok){
    // 0.2.9: a página continua olhando a caixa. Este registro liga um aviso de mudança a esta pendência e a esta aba.
    // 0.2.10: se o aviso desta mesma vigia chegou antes do resultado da escrita, ele vale do mesmo jeito.
    const before=early[dest.id]
    delete early[dest.id]
    if(result.vez&&before?.vez===result.vez){changed[target]={why:before.why,touched:before.touched};paint()}
    else if(result.vez) guard(watch[dest.id]={tab:dest.id,target,vez:result.vez,entry:pending,ate:Date.now()+LIMIT})
    keep()
    return 'caixa'
  }
  if(result?.changed) return 'incerta'
  if(result?.how==='ocupada') return 'ocupada'
  if(result?.how==='sem caixa'){
    // Ainda não há caixa mostrada nesta conversa. A Ponte não escreve e pede ao Gustavo que mostre a caixa com um clique.
    // O pedido fica ligado a esta pendência e a esta aba. Só ele pode ser atendido pelo clique.
    const token=Date.now().toString(36)+Math.random().toString(36).slice(2,8)
    let reply
    try{[{result:reply}]=await chrome.scripting.executeScript({target:{tabId:dest.id},world:'ISOLATED',func:chatAim,args:[dest.origin,dest.path,token]})}catch{return 'fora'}
    if(reply!=='armada') return 'perdida'
    aims[dest.id]={tab:dest.id,target,token,entry:pending}
    return 'apontar'
  }
  return 'fora'
}
const said={
  caixa:name=>'Pronto. O texto está na caixa do '+name+'. Confira e envie.',
  incerta:name=>'Coloquei na caixa do '+name+', mas não consegui conferir: o que ficou lá não bate com o texto copiado. Olhe antes de enviar. Se estiver errado, apague lá e clique em NÃO ENVIEI.',
  copiada:name=>'Está copiado. Clique na caixa do '+name+', Ctrl + V e Enter.',
  trocada:name=>'A página trocou a caixa do '+name+' bem na hora da escrita, e não consegui conferir se o texto ficou lá. Olhe a caixa dele antes de enviar. Se estiver vazia, cole com Ctrl + V.',
  manual:name=>'Copie o texto de baixo com Ctrl + C e cole no chat do '+name+'.',
  apontar:name=>'Me mostre a caixa: clique uma vez dentro da caixa de mensagem do '+name+', em até 1 minuto. O texto entra sozinho em seguida.',
  ocupada:name=>'A caixa do '+name+' já tem um texto. Não misturei. Apague o que está lá e clique em “Repetir a entrega”.',
  perdida:name=>'A aba do '+name+' mudou ou fechou. Abra a conversa dele, clique no ícone da Ponte e depois em “Repetir a entrega”.'}
async function finish(links,target,out,name){
  let state=await deliver(links,target,out)
  if(state==='fora') state=await copyText(out)?'copiada':'manual'
  // Caixa trocada durante a escrita: o texto fica copiado para colar à mão. Se nem copiar deu, ele aparece na caixa de baixo.
  const loose=state==='manual'||(state==='trocada'&&!await copyText(out))
  redo=state==='caixa'||state==='incerta'||state==='trocada'?null:{target,out,name}
  show('again',!!redo)
  if(redo) $('again').textContent='Repetir a entrega ao '+name
  show('manual',loose)
  if(loose){$('manual').value=out;$('manual').select()}
  const told=(state==='trocada'&&loose?said.trocada(name).replace('cole com Ctrl + V','copie o texto de baixo e cole lá'):said[state](name))+
    (state==='apontar'?' Se passar do tempo, clique em “Repetir a entrega”.':pending&&state!=='perdida'&&state!=='ocupada'?AFTER:'')
  note(state==='caixa'?sure(target,told):told)
  return state
}

// Um clique: pega o que Gustavo copiou e entrega ao outro chat com a linha de quem escreveu. Não registra nada.
async function relay(author){
  if(busy) return
  if(pending) return note(FIRST)
  const me=who[author],you=who[me.to]
  busy=true;update()
  try{
    const links=await check()
    if(!links) return note(UNBOUND)
    let text=$('paste').style.display==='block'?$('paste').value.trim():''
    if(!text){
      const got=await readClip()
      if(got===null){
        show('paste',true)
        return note('Não consegui ler o que você copiou. Cole na caixa de baixo com Ctrl + V e clique de novo.')
      }
      text=got.trim()
    }
    if(!text) return note('Não tem nada copiado. Copie a resposta do '+me.short+' e clique de novo.')
    if(PRIVATE.test(text)) return note('Esse texto tem um link privado do painel. Não vou passar.')
    if(text.startsWith('[Ponte ·')||flat(text)===last) return note('Esse texto já foi passado. Copie a resposta nova do '+me.short+' e clique de novo.')
    const odd=text.length<25||!/\s/.test(text)
    if(odd&&doubt!==author+flat(text)){
      doubt=author+flat(text)
      return note('Isso não parece uma resposta: “'+text.slice(0,40)+'”. Se for isso mesmo, clique de novo no mesmo botão.')
    }
    doubt=''
    closePaste()
    show('other',false);pair=null
    await hold({de:author,para:me.to,texto:text,chats:mark(links,['gpt','claude']),rooms:panel?mark(links,['guilherme','ronan']):null})
    await finish(links,you.tab,'[Ponte · '+me.long+' para '+you.long+' · repassado pelo Gustavo]\n\n'+text,you.short)
  }catch(error){
    note('Deu erro e parei: '+(error?.message||'sem detalhe')+'.')
  }finally{busy=false;update()}
}
$('g2r').onclick=()=>relay('guilherme')
$('r2g').onclick=()=>relay('ronan')

$('again').onclick=async()=>{
  if(busy||!redo) return
  busy=true;update()
  try{
    const links=await check()
    if(!links) return note(UNBOUND)
    await finish(links,redo.target,redo.out,redo.name)
  }finally{busy=false;update()}
}

// ENVIEI: só agora a mensagem entra no registro da Ponte e, com as salas vinculadas, no diário do painel.
$('yes').onclick=async()=>{
  if(busy||!pending) return
  busy=true;update()
  try{
    const entry=pending
    let inPanel=entry.painel===true,extra=''
    await check()
    const links=await chrome.storage.session.get(null)
    // 0.2.3. Só vai ao diário do painel se as salas forem as mesmas da hora da entrega. Mensagem antiga não entra em diário novo.
    const sameRooms=panel&&!!entry.rooms&&entry.rooms===mark(links,['guilherme','ronan'])
    const retomada=!!entry.confirmado
    if(!retomada){
      const salvo={...entry,confirmado:Date.now()}
      await chrome.storage.local.set({pending:salvo})
      pending=salvo
      wait()
    }
    if(retomada){
      extra=inPanel?'':' Registro retomado sem repetir o envio ao diário. Confira o diário se necessário.'
    }else if(who[entry.de]&&sameRooms){
      let sent=0,total=0
      try{({sent,total}=await toPanel(links,entry.de,entry.texto))}catch{}
      inPanel=total>0&&sent===total
      pending.painel=inPanel
      if(inPanel)await chrome.storage.local.set({pending})
      if(!inPanel) extra=sent?' O painel guardou só '+sent+' de '+total+' partes.':' O painel não confirmou, então ela ficou só na Ponte.'
    }else if(who[entry.de]&&(panel||entry.rooms)) extra=' As salas do painel não são as mesmas da hora da entrega, então ela ficou só na Ponte.'
    if(entry.chats&&entry.chats!==mark(links,['gpt','claude'])) extra+=' Aviso: as conversas vinculadas mudaram depois da entrega.'
    await record({de:entry.de,para:entry.para,texto:entry.texto,painel:inPanel})
    last=flat(entry.texto)
    await release()
    if(who[entry.de]){
      $('g2r').classList.toggle('next',entry.para==='guilherme')
      $('r2g').classList.toggle('next',entry.para==='ronan')
    }
    note('Registrada'+(inPanel?' na Ponte e no diário do painel.':' na Ponte.')+extra)
  }catch(error){
    note('Falha ao registrar. '+(error?.message||'Sem detalhe')+'. A mensagem continua à espera.'+(pending?.confirmado?' Tente concluir o registro local. O diário não será acionado de novo.':''))
  }finally{busy=false;update()}
}
// 0.2.6. NÃO ENVIEI também descarta a caixa que estava escolhida no chat de destino. O próximo repasse para lá pede o clique de novo.
async function forget(entry){
  const links=await chrome.storage.session.get(null)
  const keys=entry.para==='os dois'?['gpt','claude']:[who[entry.para]?.tab]
  for(const key of keys){
    const link=links[key]
    if(link) try{await within(chrome.scripting.executeScript({target:{tabId:link.id},world:'ISOLATED',func:chatDisarm,args:[true]}),1500)}catch{}
  }
}
// NÃO ENVIEI: nada é registrado. A mensagem do Gustavo volta para a caixa dele, para corrigir.
$('no').onclick=async()=>{
  if(busy||!pending||pending.confirmado) return
  const entry=pending
  busy=true;update()
  try{
    await release()
    await forget(entry)
    if(entry.de==='gustavo'&&!$('mine').value.trim())$('mine').value=entry.texto
    note('Descartada. Nada foi registrado. Se o texto ainda estiver na caixa do chat, apague lá.')
  }catch{note('Falha ao descartar a cópia pendente. Tente novamente.')}
  finally{busy=false;update()}
}

// A mesma mensagem do Gustavo nas duas caixas. Fica só no registro da Ponte: o painel não tem autor "juiz" na conversa.
$('both').onclick=async()=>{
  if(busy) return
  if(pending) return note(FIRST)
  const text=$('mine').value.trim()
  if(!text) return
  busy=true;update()
  try{
    const links=await check()
    if(!links) return note(UNBOUND)
    if(PRIVATE.test(text)) return note('Esse texto tem um link privado do painel. Não vou passar.')
    const out='[Ponte · Gustavo para os dois · mesmo texto nos dois chats]\n\n'+text
    await hold({de:'gustavo',para:'os dois',texto:text,chats:mark(links,['gpt','claude']),rooms:null})
    const r=await deliver(links,'claude',out),g=await deliver(links,'gpt',out)
    $('mine').value=''
    const loose=[g,r].some(state=>state==='fora'||state==='ocupada'||state==='apontar'||state==='trocada')
    const copied=loose&&await copyText(out)
    show('manual',loose&&!copied)
    if(loose&&!copied){$('manual').value=out;$('manual').select()}
    redo=null;show('again',false)
    asked={}
    for(const [key,state] of [['gpt',g],['claude',r]]) if(state==='apontar') asked[key]=out
    // 0.2.5: a aba do Ronan não fica na frente. O pedido de clique dela é cancelado agora e refeito quando Gustavo for para lá.
    if(r==='apontar') await disarm('claude')
    pair=r!=='perdida'
    $('other').textContent='Ir para o chat do Ronan'
    show('other',pair)
    // 0.2.10: o trecho de cada chat é separado. O que afirma "está na caixa" some se já chegou aviso daquela caixa.
    const own=(key,state,text)=>state==='caixa'?sure(key,text):text
    const point=front=>front?'clique uma vez dentro da caixa de mensagem dele, em até 1 minuto, que o texto entra sozinho':'eu peço para você mostrar a caixa quando chegar lá'
    if(g==='perdida'||r==='perdida'){
      const report=(name,state,front)=>name+': '+(state==='perdida'?'a aba mudou ou fechou. Confira o destino e vincule a conversa novamente.':state==='fora'?'A caixa não foi preenchida. Confira as duas conversas.':state==='ocupada'?'Há um rascunho. Confira antes de prosseguir.':state==='apontar'?point(front)+'.':said[state](name))
      return note(own('gpt',g,report('Guilherme',g,true)),own('claude',r,report('Ronan',r,false)),'Confirme somente quando as duas mensagens tiverem sido enviadas.')
    }
    const tell=(state,front)=>state==='caixa'?'já está na caixa, é só enviar':state==='incerta'?'está na caixa, mas confira se entrou inteiro'
      :state==='trocada'?'a página trocou a caixa na hora da escrita, então olhe a caixa dele e, se estiver vazia, '+(copied?'cole com Ctrl + V':'cole o texto de baixo')
      :state==='apontar'?point(front)
      :(state==='ocupada'?'a caixa já tinha um texto, então apague o que está lá e ':'')+(copied?'cole com Ctrl + V e Enter':'cole o texto de baixo')
    note(own('gpt',g,'Guilherme: '+tell(g,true)+'.'),own('claude',r,'Ronan: '+tell(r,false)+'.'),'Comece pelo Guilherme e depois clique em “Ir para o chat do Ronan”. Quando tiver enviado nos dois, clique em ENVIEI NOS DOIS.')
  }catch(error){
    note('Deu erro e parei: '+(error?.message||'sem detalhe')+'.')
  }finally{busy=false;update()}
}
$('other').onclick=async()=>{
  if(busy||!pair) return
  busy=true;update()
  try{
    const links=await check()
    if(!links) return note(UNBOUND)
    try{await chrome.tabs.update(links.claude.id,{active:true})}catch{return note(UNBOUND)}
    pair=null;show('other',false)
    // 0.2.5: se a caixa do Ronan ainda não foi apontada, o pedido de clique começa agora, com a aba dele na frente.
    if(asked.claude) return await retry('claude',links)
    note('Agora é no chat do Ronan. Quando tiver enviado nos dois, clique em ENVIEI NOS DOIS.')
  }finally{busy=false;update()}
}

$('save').onclick=async()=>{
  const {log=[]}=await chrome.storage.local.get('log')
  if(!log.length) return note('O registro está vazio.')
  const link=document.createElement('a'),d=new Date(),two=n=>String(n).padStart(2,'0')
  link.href=URL.createObjectURL(new Blob(['\ufeff'+transcript(log)],{type:'text/plain;charset=utf-8'}))
  link.download='Crown-Ponte-conversa-'+d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate())+'.txt'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),10000)
  note('Conversa baixada: '+link.download+'.')
}
$('reset').onclick=async()=>{
  await chrome.storage.session.clear()
  redo=pair=null;asked={};doubt=''
  unbound(['gpt','claude'])
  await disarm()
  for(const id of ['again','other','manual']) show(id,false)
  $('manual').value=''
  closePaste()
  note('Abas desvinculadas. O registro continua guardado.'+(pending?' Ainda há uma mensagem à espera de ENVIEI ou NÃO ENVIEI.':''))
  await check()
}
$('wipe').onclick=async()=>{
  if(Date.now()-armed>8000){
    armed=Date.now()
    return note('Para apagar o registro da Ponte, clique de novo em “Apagar o registro”. O diário do painel não muda.')
  }
  armed=0
  await chrome.storage.local.remove('log')
  count(0)
  note('Registro da Ponte apagado.')
}

$('mine').oninput=update
$('fill').onchange=()=>chrome.storage.local.set({fill:$('fill').checked})
// 0.2.11. Painel reaberto com uma mensagem à espera. Os avisos que já tinham chegado voltam para a tela.
// De cada caixa que ainda estava sendo olhada, a Ponte pergunta à própria página o que a vigia viu enquanto o painel esteve fechado (chatSeen).
// Se a vigia continua olhando, a observação segue. Se viu uma mudança, entra o aviso. Se não está mais lá, a Ponte diz que parou de acompanhar.
// Enquanto pergunta, a Ponte fica ocupada: um aviso que chegue nesse meio-tempo fica guardado e vale.
async function back(olho){
  const entry=pending,keys=['gpt','claude']
  for(const key of keys){
    const kept=olho?.avisos?.[key]
    if(kept&&typeof kept.why==='string'&&kept.why!=='vendo') changed[key]={why:kept.why,touched:kept.touched===true}
  }
  paint()
  const live=keys.filter(key=>olho?.vigias?.[key]&&!changed[key])
  if(!live.length) return
  busy=true;update()
  try{
    const links=await chrome.storage.session.get(null)
    for(const key of live){
      const old=olho.vigias[key]
      let seen
      delete early[old.tab]
      if(links[key]?.id===old.tab) try{[{result:seen}]=await within(chrome.scripting.executeScript({target:{tabId:old.tab},world:'ISOLATED',func:chatSeen,args:[old.vez]}),1500)}catch{}
      if(pending!==entry) return
      const late=early[old.tab]
      delete early[old.tab]
      if(late?.vez===old.vez) changed[key]={why:late.why,touched:late.touched}
      else if(seen?.on===true) guard(watch[old.tab]={tab:old.tab,target:key,vez:old.vez,entry,ate:typeof old.ate==='number'?old.ate:Date.now()+LIMIT})
      else changed[key]=typeof seen?.why==='string'?{why:seen.why,touched:seen.touched===true}:{why:'cego'}
    }
    paint();keep()
  }finally{busy=false;update()}
}
chrome.storage.local.get(['log','fill','pending','olho']).then(({log=[],fill,pending:kept,olho})=>{
  count(log.length)
  if(fill===false) $('fill').checked=false
  if(kept){
    pending=kept
    wait()
    note(kept.confirmado?'Registro local incompleto. Confira o diário e conclua o registro sem repetir o envio.':'Ficou uma mensagem sem confirmar, de '+(who[kept.de]?.short||'Gustavo')+'. Você enviou? Clique em ENVIEI ou em NÃO ENVIEI.')
    if(!kept.confirmado) back(olho).catch(()=>{})
  }
})
// 0.2.2. Se as conversas vinculadas mudarem, nada que foi preparado para as antigas pode ser reaproveitado nas novas.
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area!=='session') return
  const moved=changes.gpt||changes.claude
  if(moved){
    redo=pair=null;asked={}
    // 0.2.13: só a vigia do chat cujo vínculo mudou é encerrada, com aviso. A do outro chat continua olhando.
    const gone=['gpt','claude'].filter(key=>changes[key])
    unbound(gone)
    disarm(undefined,['gpt','claude'].filter(key=>!gone.includes(key)))
    for(const id of ['again','other','manual']) show(id,false)
    $('manual').value=''
    closePaste()
  }
  check()
  if(pending&&moved) note('As conversas vinculadas mudaram e ainda há uma mensagem à espera. Diga se ela foi enviada: ENVIEI ou NÃO ENVIEI.')
  else if(pending&&pending.rooms&&(changes.guilherme||changes.ronan)) note('As salas do painel mudaram e ainda há uma mensagem à espera. Ela não vai entrar no diário novo. Diga se foi enviada: ENVIEI ou NÃO ENVIEI.')
  else if(changes.notice) note(changes.notice.newValue||'')
})
// 0.2.13. O vínculo de um chat mudou ou foi desfeito com uma mensagem à espera: a vigia daquela caixa vai ser encerrada.
// Antes disso fica anotado, por chat, que a Ponte parou de acompanhar. Assim o destino continua identificado, também depois de reabrir o painel.
function unbound(keys){
  for(const item of Object.values(watch)) if(keys.includes(item.target)&&item.entry===pending) changed[item.target]={why:'vinculo'}
}
// Cancela os pedidos de clique que ainda estavam esperando e as vigias de caixa (todos, ou só os de um chat).
// Chamado ao descartar, confirmar, desvincular e quando as conversas vinculadas mudam.
// O registro sai da lista antes de qualquer espera: a partir daí o painel não atende um clique nem um aviso dele, mesmo que a página demore a ser avisada.
// spare: chats cuja vigia continua (0.2.13). Os pedidos de clique são cancelados de qualquer jeito.
async function disarm(only,spare=[]){
  const live=[...Object.values(aims),...Object.values(watch).filter(item=>!spare.includes(item.target))].filter(item=>!only||item.target===only)
  for(const item of live){
    if(aims[item.tab]===item) delete aims[item.tab]
    if(watch[item.tab]===item){
      delete watch[item.tab]
      if(changed[item.target]?.why==='vendo') delete changed[item.target]
    }
  }
  if(live.length) keep()
  for(const tab of new Set(live.map(item=>item.tab))) try{await within(chrome.scripting.executeScript({target:{tabId:tab},world:'ISOLATED',func:chatDisarm,args:[false]}),1500)}catch{}
}
// 0.2.12. A aba avisou que está carregando. Isso sozinho não diz o que houve com a caixa: pode ser recarga, e pode ser só troca de endereço
// sem recarregar, com o texto ainda lá (revisão da 0.2.11). A Ponte tira o "Pronto" da tela enquanto confere, espera a aba assentar
// e pergunta à própria página. Vale a resposta dela: continua olhando, parou por um motivo que ela mesma diz, ou não está mais lá.
async function settle(item){
  if(item.settling) return
  item.settling=true
  changed[item.target]={why:'vendo'}
  paint()
  let seen
  try{
    for(let i=0;i<80&&(await chrome.tabs.get(item.tab)).status==='loading';i++){
      await new Promise(done=>setTimeout(done,100))
      if(watch[item.tab]!==item) return
    }
    if(watch[item.tab]!==item) return
    ;[{result:seen}]=await within(chrome.scripting.executeScript({target:{tabId:item.tab},world:'ISOLATED',func:chatSeen,args:[item.vez]}),1500)
  }catch{}
  finally{item.settling=false}
  if(watch[item.tab]!==item) return
  if(seen?.on!==true) return moved(item,typeof seen?.why==='string'?seen.why:'pagina',seen?.touched===true)
  if(changed[item.target]?.why==='vendo'){delete changed[item.target];paint();keep()}
}
// 0.2.9. A caixa mudou depois do "Pronto". A Ponte só conta o que viu, não escreve de novo e não confirma envio nenhum.
// A decisão continua com o Gustavo: a caixa pode ter esvaziado porque ele enviou, porque apagou ou porque o texto se perdeu.
// touched diz se o navegador registrou um toque de verdade na página depois da escrita. Só muda a frase.
// 0.2.10. O aviso fica guardado por destino mesmo com a Ponte no meio de outra entrega, e aparece na hora.
// Quem estiver trabalhando fecha o recado depois, e o aviso continua na frente.
function moved(seen,why,touched){
  delete watch[seen.tab]
  if(!pending||seen.entry!==pending) return
  changed[seen.target]={why,touched}
  paint();keep()
}
// Mensagem para os dois: entrega de novo ao chat que ficou esperando o clique na caixa. Chamada com busy ligado.
async function retry(target,links){
  const out=asked[target],name=chatName[target],END=' Quando tiver enviado nos dois, clique em ENVIEI NOS DOIS.'
  const state=await deliver(links,target,out)
  if(state==='apontar') return note(said.apontar(name)+END)
  delete asked[target]
  if(state==='caixa') return note(sure(target,'Agora o texto está na caixa do '+name+'. Confira e envie.'),END)
  if(state==='incerta') return note(said.incerta(name))
  $('manual').value=out;show('manual',true)
  if(state==='trocada') return note(said.trocada(name).replace('cole com Ctrl + V','copie o texto de baixo e cole lá')+END)
  note((state==='ocupada'?'A caixa do '+name+' já tem um texto. Não misturei. Apague o que está lá e cole o texto de baixo.'
    :state==='perdida'?'A aba do '+name+' mudou ou fechou. Abra a conversa dele e clique no ícone da Ponte. Depois copie o texto de baixo e cole lá.'
    :'Não consegui pôr na caixa do '+name+'. Copie o texto de baixo com Ctrl + C e cole no chat dele.')+END)
}
// Depois que Gustavo aponta a caixa, a entrega que esperava por isso naquela aba continua sozinha.
async function resume(aim){
  delete aims[aim.tab]
  if(redo&&redo.target===aim.target) return $('again').onclick()
  if(!asked[aim.target]) return
  busy=true;update()
  try{
    const links=await check()
    if(!links) return note(UNBOUND)
    await retry(aim.target,links)
  }finally{busy=false;update()}
}
// O pedido acabou sem clique: o tempo passou ou a conversa mudou (aviso da página), a página carregou de novo ou a aba fechou.
// Tira o pedido da lista e troca o recado na tela. Não escreve nem marca nada.
function ended(aim,why){
  delete aims[aim.tab]
  if(busy||pending!==aim.entry) return
  const name=chatName[aim.target],gone=why==='conversa'
  const cause=why==='pagina'?'A página do '+name+' carregou de novo.':'O tempo do clique passou.'
  if(redo&&redo.target===aim.target)
    return note(gone?said.perdida(name):cause+' Clique em “Repetir a entrega ao '+name+'” e depois dentro da caixa de mensagem dele.')
  const out=asked[aim.target]
  if(!out) return
  delete asked[aim.target]
  $('manual').value=out;show('manual',true)
  note((gone?'A conversa do '+name+' mudou ou fechou. Volte a ela e clique no ícone da Ponte. Depois copie o texto de baixo e cole lá.'
    :cause+' Copie o texto de baixo com Ctrl + C e cole no chat do '+name+'.')+' Quando tiver enviado nos dois, clique em ENVIEI NOS DOIS.')
}
// A página pergunta ("clique") se o pedido ainda está esperando, avisa ("caixa") que marcou a caixa, ou avisa ("fim") que o pedido acabou.
// O clique só vale para o pedido desta aba e desta pendência. Pedido encerrado ou de outra pendência: a resposta é não.
// Uma Ponte que não fez o pedido não responde nada. Painel fechado: ninguém responde, e a página ignora o clique.
chrome.runtime?.onMessage?.addListener((message,sender,reply)=>{
  // A página avisa ("mudou") que a caixa mudou depois do Pronto. Só vale o aviso da vigia desta aba e desta pendência.
  if(message?.ponte==='mudou'){
    const from=sender?.tab?.id,seen=watch[from]
    if(seen&&message.vez===seen.vez) moved(seen,message.motivo,message.tocou===true)
    // 0.2.10: aviso de uma vigia que a Ponte ainda não anotou, porque o resultado da escrita está a caminho.
    // Fica guardado só durante a entrega em curso, e só vale se o código for o da vigia que essa escrita devolver.
    else if(busy&&pending&&from!==undefined&&typeof message.vez==='string') early[from]={vez:message.vez,why:message.motivo,touched:message.tocou===true}
    return
  }
  const aim=Object.values(aims).find(a=>a.tab===sender?.tab?.id)
  if(!aim||message?.pedido!==aim.token) return
  const live=!busy&&!!pending&&aim.entry===pending
  if(message.ponte==='clique') reply?.({ok:live})
  else if(message.ponte==='caixa'&&live) return resume(aim)
  else if(message.ponte==='fim') ended(aim,message.motivo)
})
chrome.tabs.onRemoved.addListener(id=>{
  if(aims[id]) ended(aims[id],'conversa')
  // 0.2.12: a aba que tinha o texto conferido fechou. O "Pronto" vira aviso.
  if(watch[id]) moved(watch[id],'fechou',false)
  check()
})
// 0.2.13: em algumas versões do Chrome, descarregar uma aba troca o número dela. A aba antiga deixa de existir para a Ponte.
chrome.tabs.onReplaced?.addListener((added,removed)=>{
  if(aims[removed]) ended(aims[removed],'conversa')
  if(watch[removed]) moved(watch[removed],'suspensa',false)
  check()
})
chrome.tabs.onUpdated.addListener((id,change)=>{
  // 0.2.5: a página que esperava o clique carregou de novo. O pedido acabou junto com ela.
  if(change.status==='loading'&&aims[id]) ended(aims[id],'pagina')
  // 0.2.13: o navegador descarregou a aba de um texto conferido. A página e a vigia foram embora com ela.
  if((change.discarded===true||change.status==='unloaded')&&watch[id]) moved(watch[id],'suspensa',false)
  // A aba de um texto conferido avisou que está carregando. A Ponte confere com a página antes de dizer o que houve.
  if(change.status==='loading'&&watch[id]) settle(watch[id])
  if(change.status==='complete'||change.url) check()
})
check()
