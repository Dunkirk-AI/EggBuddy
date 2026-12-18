'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {ApiChat,readResponse,baseURL}=require('../app/api.cjs');
const {Library}=require('../app/library.cjs');
const {clockReply}=require('../app/clock.cjs');
test('direct local time never needs a model and does not consume other questions',()=>{
  const midnight=new Date(2026,11,16,0,0,5);
  for(const q of ['小蛋，现在几点钟了？','现在是几点','你知道现在几点吗','几点了']) {
    const reply=clockReply(q,'',midnight);
    assert.match(reply.text,/00:00:05/);
    assert.equal(reply.usage,0);
  }
  for(const q of ['游戏里现在几点了','活动几点开始','伦敦现在几点','现在几点以及该干什么'])assert.equal(clockReply(q,''),null);
  assert.equal(clockReply('现在几点',image),null);
});
const {centerBounds}=require('../app/geometry.cjs');
const {itemMedia}=require('../app/media.cjs');
const http=require('node:http');
const image='data:image/png;base64,'+fs.readFileSync(path.join(__dirname,'fixture.png')).toString('base64');
const fakeCrypto={encryptString:s=>Buffer.from(s).reverse(),decryptString:b=>b.reverse().toString(),isEncryptionAvailable:()=>true};
test('drafts remove by stable ID, restore all remaining pictures and cap size',()=>{
  const {Attachments}=require('../app/attachments.cjs');
  const draft=new Attachments();
  const jpeg='data:image/jpeg;base64,/9j/ABCD';
  for(const code of ['A','B','C'])draft.append(jpeg+code);
  const id=draft.items[1].id;
  draft.remove(id);draft.remove(id);
  const want=[jpeg+'A',jpeg+'C'];
  assert.deepEqual(draft.take(),want);
  assert.equal(draft.items.length,0);
  draft.restore();
  assert.deepEqual(draft.take(),want);
  draft.clear();draft.restore();
  assert.equal(draft.items.length,0);
  assert.throws(()=>draft.append('https://example.org'),/格式/);
  assert.throws(()=>draft.append(jpeg+'B'.repeat(24*1024*1024)),/总量/);
  for(let i=0;i<10;i++)draft.append(jpeg);
  assert.throws(()=>draft.append(jpeg),/10/);
});
test('API sends multiple pictures once in order, with no stale images on followup',async()=>{
  const bodies=[];
  const api=new ApiChat(()=>{},async(url,init)=>{
    bodies.push(JSON.parse(init.body));
    return Response.json({choices:[{message:{content:'ok'}}]});
  });
  const profile={provider:'custom',base:'https://example.org',key:'test',model:'test'};
  await api.send('compare',['first','second'],profile);
  await api.send('more',[],profile);
  assert.deepEqual(bodies[0].messages.at(-1).content.slice(1).map(i=>i.image_url.url),['first','second']);
  assert.ok(!JSON.stringify(bodies[1]).includes('image_url'));
});
test('deepseek requests use flash, no thinking, a bounded context and only current screenshot',async()=>{
  const bodies=[],events=[];
  const api=new ApiChat(e=>events.push(e),async(url,init)=>{
    assert.equal(url,'https://api.deepseek.com/chat/completions');
    assert.equal(init.redirect,'error');
    bodies.push(JSON.parse(init.body));
    return new Response('data: {"choices":[{"delta":{"content":"答案"}}]}\n\ndata: {"choices":[],"usage":{"total_tokens":78}}\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});
  });
  const p={provider:'deepseek',base:'https://api.deepseek.com',model:'deepseek-flash',key:'test'};
  for(let i=0;i<5;i++)await api.send('hello',i===0?image:'',p);
  assert.equal(bodies[0].messages[1].content[1].image_url.url,image);
  assert.equal(bodies[0].thinking.type,'disabled');
  assert.ok(!JSON.stringify(bodies[1]).includes(image));
  assert.equal(bodies.at(-1).messages.length,8);
  assert.equal(events.at(-1).usage,78);
  assert.equal(events.at(-1).text,'答案');
});
test('compatible endpoint receives POST and supports mixed message parts and image-only data',async t=>{
  const seen=[],events=[];
  const server=http.createServer(async(req,res)=>{
    let body='';for await(const buf of req)body+=buf;
    seen.push({url:req.url,auth:req.headers.authorization,body:JSON.parse(body)});
    res.end(JSON.stringify({choices:[{message:{content:[{type:'text',text:'测试'},{type:'image_url',image_url:{url:image}}]}}]}));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const client=new ApiChat(e=>events.push(e));
  await client.send('hello','',{provider:'custom',key:'only-a-test',base:'http://127.0.0.1:'+server.address().port+'/v1',model:'demo'});
  assert.equal(seen[0].url,'/v1/chat/completions');
  assert.equal(seen[0].auth,'Bearer only-a-test');
  assert.equal(seen[0].body.model,'demo');
  assert.equal(events.at(-1).media[0].url,image);
  assert.equal(events.at(-1).text,'测试');
  const result=await readResponse(new Response(JSON.stringify({choices:[{message:{images:[{image_url:{url:image}}]}}]})),()=>{});
  assert.equal(result.media.length,1);
});
test('API errors do not disclose remote response bodies, stopped requests stay stopped',async()=>{
  const events=[];
  const client=new ApiChat(e=>events.push(e),async()=>new Response('private',{status:401}));
  await client.send('hi','',{base:'https://example.com'});
  assert.match(events[0].text,/密钥/);assert.doesNotMatch(events[0].text,/private/);
  client.fetcher=(_,init)=>new Promise((resolve,reject)=>init.signal.addEventListener('abort',()=>reject(Error('cancelled'))));
  const waiting=client.send('hi','',{base:'https://example.com'});
  client.stop();await waiting;
  assert.deepEqual(events.map(e=>e.kind),['error','stopped']);
});
test('keys stay bound to their service and never appear in public state, history survives restart and deletion',t=>{
  const root=fs.mkdtempSync(path.join(__dirname,'gb-unit-'));
  t.after(()=>{
    for(const name of ['connections.bin','conversations.bin'])fs.unlinkSync(path.join(root,name));
    fs.rmdirSync(root);
  });
  const store=new Library(root,fakeCrypto);
  assert.equal(store.public().deepseek.model,'deepseek-flash');
  assert.equal(store.public().provider,'codex');
  const p={provider:'custom',base:'https://a.example/v1',model:'demo',key:'test-secret'};
  const saved=store.configure(p);
  assert.doesNotMatch(JSON.stringify(saved),/test-secret/);
  assert.equal(saved.custom.configured,true);
  assert.throws(()=>store.configure({...p,key:'',base:'https://b.example/v1'}),/密钥|Key/);
  for(const url of ['http://example.org','file:///C:/temp','https://a:b@example.org','https://example.org?key=x'])assert.throws(()=>baseURL(url));
  store.record('1',{question:'记录',answer:'内容'});
  const fresh=new Library(root,fakeCrypto);
  assert.equal(fresh.list()[0].count,1);
  assert.equal(fresh.settings.custom.key,'test-secret');
  assert.equal(fresh.forget('custom').provider,'codex');
  fresh.remove('all');
  assert.deepEqual(new Library(root,fakeCrypto).list(),[]);
});
test('tool images deduplicate and local paths cannot be supplied as image URLs',()=>{
  const media=[];
  itemMedia(media,{type:'mcpToolCall',result:{content:[{type:'image',mimeType:'image/png',data:image.split(',')[1]}]}});
  itemMedia(media,{type:'dynamicToolCall',contentItems:[{imageUrl:image},{imageUrl:'file:///c:/private.png'}]});
  assert.deepEqual(media,[{kind:'image',url:image}]);
});
test('centered window leaves room around each edge on secondary monitors',()=>{
  const area={x:-1920,y:-180,width:1920,height:1080};
  const r=centerBounds(area);
  assert.ok(r.width<area.width && r.height<area.height);
  assert.equal(r.x+r.width/2,-960);assert.equal(r.y+r.height/2,360);
});
