const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const [port,keys,judge]=JSON.parse(fs.readFileSync(0,'utf8'))
const origin='http://127.0.0.1:8765'
const ctx=vm.createContext({URL,AbortSignal,fetch:(path,opts)=>fetch('http://127.0.0.1:'+port+path,opts).then(r=>{console.log(path,r.status);return r})})
vm.runInContext(fs.readFileSync('core.js','utf8'),ctx)
assert.equal(ctx.identify('https://chatgpt.com/c/123-456'),'gpt')
assert.equal(ctx.identify('https://claude.ai/chat/456'),'claude')
// 0.2: outra página de conversa do Claude, com id longo no fim. Páginas só de leitura ou de projeto ficam de fora.
assert.equal(ctx.identify('https://claude.ai/code/session_0123456789abcdefghij'),'claude')
for(const url of ['https://claude.ai/','https://claude.ai/new','https://claude.ai/share/0123456789abcdef0123456789abcdef',
    'https://claude.ai/project/0123456789abcdef0123456789abcdef','https://claude.ai/settings/0123456789abcdef0123456789abcdef',
    'https://claude.ai/public/artifacts/0123456789abcdef0123456789abcdef']) assert.equal(ctx.identify(url),undefined)
for(const url of ['https://claude.ai.evil.test/chat/123','https://chatgpt.com/','https://chatgpt.com/share/123',
    'http://8.8.8.8:8765/#sala/'+keys.ronan,origin+'/#'+judge]) assert.equal(ctx.identify(url),undefined)
async function test(){
  for(const who of ['guilherme','ronan']){
    ctx.location=new URL(origin+'/#sala/'+keys[who])
    assert.equal(ctx.identify(ctx.location.href),'sala')
    assert.equal(await ctx.localRoom(origin,null,null),who)
    assert.equal(await ctx.localRoom(origin,who==='ronan'?'guilherme':'ronan','errada'),null)
    assert.equal(await ctx.localRoom(origin,who,'x'.repeat(4001)),null)
    assert.equal(await ctx.localRoom(origin,who,'Olá, Irlanda!'),who)
  }
  ctx.location=new URL(origin+'/#'+judge)
  assert.equal(await ctx.localRoom(origin,'ronan','bloquear'),null)
}
test().catch(e=>{console.error(e);process.exitCode=1})
