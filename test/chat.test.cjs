'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {Chat}=require('../app/chat.cjs');
const {createReader}=require('../app/reader.cjs');
const {keepPet,panelBounds}=require('../app/geometry.cjs');

const desktopModel={id:'luna',model:'gpt-5.6-luna',isDefault:true,inputModalities:['text','image'],
  supportedReasoningEfforts:[{reasoningEffort:'low'}]};
function harness(models=[desktopModel]) {
  const calls=[],events=[];
  const client=new EventEmitter();
  let seq=0;
  client.call=async(method,params)=>{
    if(method==='model/list') return {data:models,nextCursor:null};
    calls.push({method,params});
    if (method==='thread/start') return {thread:{id:'abc',ephemeral:true},sandbox:{type:'readOnly',networkAccess:false},approvalPolicy:'never'};
    if (method==='turn/start') return {turn:{id:String(++seq)}};
    return {};
  };
  client.close=()=>client.emit('disconnect');
  const chat=new Chat('example',e=>events.push(e),client);
  const frame=(method,data)=>client.emit('notification',{method,params:{threadId:'abc',turnId:String(seq),...data}});
  const complete=()=>frame('turn/completed',{turn:{id:String(seq),status:'completed'}});
  return {chat,client,calls,events,frame,complete};
}

test('memory accompanies the actual message, unchanged context is sent only once per thread',async()=>{
  const {chat,calls,frame,complete}=harness();
  const recall=()=> '记忆测试';
  for(const q of ['终于','后来呢']){
    await chat.send(q,[],recall);
    frame('item/agentMessage/delta',{itemId:'a',delta:'收到'});complete();
  }
  assert.deepEqual(calls[1].params.input.map(x=>x.text),['记忆测试','终于']);
  assert.deepEqual(calls[2].params.input.map(x=>x.text),['后来呢']);
  assert.match(calls[0].params.baseInstructions,/指代/);
  frame('item/completed',{item:{type:'contextCompaction',id:'summary'}});
  await chat.send('接下来',[],recall);
  assert.deepEqual(calls[3].params.input.map(x=>x.text),['记忆测试','接下来']);
  await chat.stop();
});
test('restored text is attached only on entry to a new Codex thread, including reconnects',async()=>{
  const {chat,client,calls,frame,complete,events}=harness();
  for(let i=0;i<3;i++){
    if(i===2)client.emit('disconnect');
    await chat.send('追问'+i,[],()=> '长期记忆',()=> '前文'+i);
    const input=calls.at(-1).params.input.map(x=>x.text);
    assert.deepEqual(input,i===1?['追问1']:['长期记忆','前文'+i,'追问'+i]);
    frame('item/agentMessage/delta',{itemId:'a',delta:'回复'});complete();
  }
  assert.equal(events.find(e=>e.kind==='reconnected').restored,true);
});
test('summary uses a separate temporary thread with no local access or search',async()=>{
  const {chat,calls}=harness();
  chat.reportMode=true;
  await chat.send('素材',[]);
  const options=calls[0].params;
  assert.match(options.baseInstructions,/交接摘要/);
  assert.ok(options.ephemeral);
  assert.equal(options.config.web_search,'disabled');
  assert.equal(options.config.features.shell_tool,false);
  assert.ok(!options.dynamicTools);
  await chat.stop();
});
test('desktop launch explicitly uses the image-capable account model on thread and every turn',async()=>{
  const {chat,calls,frame,complete}=harness();
  await chat.send('看图','data:image/jpeg;base64,ABCD');
  frame('item/agentMessage/delta',{itemId:'a',delta:'收到'});
  complete();
  await chat.send('继续');
  await chat.stop();
  assert.deepEqual(calls.slice(0,3).map(c=>c.params.model),['gpt-5.6-luna','gpt-5.6-luna','gpt-5.6-luna']);
  assert.equal(calls[1].params.effort,'low');
});

test('hidden or text-only defaults cannot receive screenshots, unsupported effort is omitted',async()=>{
  const {chat,calls}=harness([{...desktopModel,model:'hidden',hidden:true},
    {...desktopModel,model:'text',inputModalities:['text']},
    {...desktopModel,model:'gpt-6.1-vision',isDefault:false,supportedReasoningEfforts:[{reasoningEffort:'medium'}]}]);
  await chat.send('看图','data:image/jpeg;base64,ABCD');
  await chat.stop();
  assert.equal(calls[1].params.model,'gpt-6.1-vision');
  assert.ok(!Object.hasOwn(calls[1].params,'effort'));
});

test('a screenshot with no compatible model is never submitted',async()=>{
  const {chat,calls,events}=harness([{...desktopModel,inputModalities:['text']}]);
  await chat.send('看图','data:image/jpeg;base64,ABCD');
  if (chat.active) await chat.stop();
  assert.equal(calls.length,0);
  assert.match(events[0].text,/图片|截图/);
});

test('explicit catalog rejection refreshes the list and retries once without losing the image',async()=>{
  const models=[{...desktopModel,model:'gpt-6.1-rejected'}];
  const {chat,calls,frame,complete,events}=harness(models);
  await chat.send('看图','data:image/jpeg;base64,ABCD');
  models.splice(0,1,desktopModel);
  frame('turn/completed',{turn:{id:'1',status:'failed',error:{
    message:'{"status":400,"error":{"code":"model_not_found","subreason":"model_not_in_accessible_catalog"}}'}}});
  await new Promise(resolve=>setImmediate(resolve));
  frame('item/agentMessage/delta',{itemId:'b',delta:'蓝色'});
  complete();
  assert.equal(calls[2]?.params.model,'gpt-5.6-luna');
  assert.deepEqual(calls[2].params.input,calls[1].params.input);
  assert.deepEqual(events.at(-1),{kind:'done',text:'蓝色'});
  assert.equal(events.filter(e=>e.kind==='error').length,0);
});

test('a rejected only model returns a Chinese explanation, not a raw response or repeated send',async()=>{
  const {chat,calls,frame,events}=harness();
  await chat.send('你好');
  frame('turn/completed',{turn:{id:'1',status:'failed',error:{message:'{"error":{"code":"model_not_found"}}'}}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.filter(c=>c.method==='turn/start').length,1);
  assert.match(events.at(-1).text,/模型/);
  assert.doesNotMatch(events.at(-1).text,/model_not_found/);
});

test('automatic selection caps at 6.1 and refuses an upgrade-only catalog',async()=>{
  const high={...desktopModel,model:'gpt-6.3-astra'};
  const {chat,calls}=harness([high,{...high,model:'gpt-6.2-sol'},desktopModel,{...high,model:'gpt-6.1-sol',isDefault:false}]);
  await chat.send('问');await chat.stop();
  assert.equal(calls[1].params.model,'gpt-6.1-sol');
  const blocked=harness([high]);
  await blocked.chat.send('问');await blocked.chat.stop();
  assert.equal(blocked.calls.length,0);
  assert.match(blocked.events[0].text,/6\.1/);
});
test('image generation is disabled while existing image results and usage survive completion',async()=>{
  const {chat,events,frame,complete,calls}=harness();
  await chat.send('画图');
  assert.equal(calls[0].params.config.features.image_generation,false);
  assert.match(calls[0].params.baseInstructions,/gb-diagram/);
  assert.match(calls[0].params.baseInstructions,/禁止调用任何图片生成/);
  const png=require('node:fs').readFileSync(require('node:path').join(__dirname,'fixture.png')).toString('base64');
  frame('thread/tokenUsage/updated',{tokenUsage:{last:{totalTokens:67}}});
  frame('item/completed',{item:{id:'im',type:'imageGeneration',result:'iVBORfake',status:'completed'}});
  frame('item/completed',{item:{id:'existing',type:'dynamicToolCall',contentItems:[{type:'image',mimeType:'image/png',data:png}]}});
  complete();
  assert.equal(events.at(-1).kind,'done');
  assert.equal(events.at(-1).media[0].url,'data:image/png;base64,'+png);
  assert.equal(events.at(-1).usage,67);
});
test('multi-image turns use one input per picture, and model changes keep the Codex thread',async()=>{
  const {chat,calls,frame,complete}=harness([desktopModel,{...desktopModel,model:'gpt-6.1'}]);
  const images=['data:image/jpeg;base64,AAA','data:image/jpeg;base64,BBB'];
  await chat.send('',images);
  assert.deepEqual(calls[1].params.input.slice(1),images.map(url=>({type:'image',url})));
  frame('item/agentMessage/delta',{itemId:'a',delta:'ok'});complete();
  chat.model=null;chat.preferred=desktopModel.model;
  await chat.send('继续',[]);
  assert.equal(calls[2].params.model,desktopModel.model);
  assert.equal(calls[2].params.threadId,'abc');
  assert.equal(calls[2].params.input.length,1);
  await chat.stop();
});
test('new conversations let players change games in the same thread',async()=>{
  const {chat,calls}=harness();
  await chat.send('这关怎么过？');
  await chat.stop();
  assert.match(calls[0].params.baseInstructions,/不预设任何游戏/);
  assert.match(calls[0].params.baseInstructions,/换游戏.*不沿用上一款游戏/);
  assert.equal(calls[1].params.input[0].text,'这关怎么过？');
});
test('a screenshot is attached only to the requested turn, next turn uses the same temporary thread',async()=>{
  const {chat,calls,frame,complete,events}=harness();
  await chat.send('','data:image/jpeg;base64,ABCD');
  assert.equal(calls[0].params.ephemeral,true);
  assert.equal(calls[0].params.sandbox,'read-only');
  assert.equal(calls[1].params.input[1].type,'image');
  assert.ok(calls[1].params.input[0].text.length);
  frame('item/agentMessage/delta',{turnId:'other',itemId:'a',delta:'ignore'});
  frame('item/agentMessage/delta',{threadId:'other',itemId:'a',delta:'ignore'});
  assert.equal(events.length,0);
  frame('item/agentMessage/delta',{itemId:'a',delta:'先'});
  frame('item/agentMessage/delta',{itemId:'a',delta:'这样'});
  frame('item/completed',{item:{type:'agentMessage',id:'a',text:'先这样'}});
  complete();
  assert.deepEqual(events.at(-1),{kind:'done',text:'先这样'});
  await chat.send('接下来呢？');
  assert.equal(calls.length,3);
  assert.equal(calls[2].params.threadId,'abc');
  assert.equal(calls[2].params.input.length,1);
  await assert.rejects(chat.send('重复发送'));
  await chat.stop();
  assert.equal(calls.at(-1).method,'turn/interrupt');
  assert.equal(events.at(-1).kind,'stopped');
  complete();
  assert.equal(events.at(-1).kind,'stopped');
});
test('actual tool lifetimes are scoped to the active turn and may overlap',async()=>{
  const {chat,frame,events,calls,complete}=harness();
  await chat.send('查一下');
  assert.equal(calls[0].params.config.web_search,'disabled');
  const web={id:'w',type:'webSearch'},tool={id:'t',type:'mcpToolCall'};
  frame('item/started',{item:web,turnId:'stale'});
  frame('item/started',{item:web,threadId:'foreign'});
  frame('item/started',{item:web});
  frame('item/started',{item:web});
  frame('item/started',{item:tool});
  frame('item/completed',{item:tool});
  frame('item/completed',{item:web});
  frame('item/started',{item:{id:'d',type:'dynamicToolCall'}});
  frame('item/agentMessage/delta',{itemId:'a',delta:'完成'});
  complete();
  frame('item/started',{item:tool});
  assert.deepEqual(events.filter(e=>e.kind==='activity').map(e=>e.state),
    ['webSearch','mcpToolCall','webSearch','reasoning','mcpToolCall']);
  assert.equal(events.at(-1).kind,'done');
});
test('Codex gets fresh game context per turn, with scoped tools and without chat history leakage',async()=>{
  const {chat,client,calls,frame,complete}=harness();
  const responses=[],rejected=[];
  client.respond=(id,value)=>responses.push([id,value]);
  client.reject=id=>rejected.push(id);
  let game='Terraria';
  chat.reader=createReader('',async()=>[{game,state:'foreground'}]);
  await chat.send('我在玩什么？');
  assert.deepEqual(calls[0].params.dynamicTools.map(t=>t.name),['running_games','system_status','local_clock']);
  assert.match(calls[1].params.input.at(-1).text,/Terraria/);
  const request=(id,opts={})=>client.emit('request',{id,method:'item/tool/call',params:{
    callId:'call'+id,threadId:'abc',turnId:'1',tool:'running_games',arguments:{},...opts}});
  request(1); request(2,{turnId:'wrong'}); request(3,{tool:'game_files'}); request(4,{tool:'exec'});
  request(5,{threadId:'foreign'});request(6,{arguments:{cmd:'ignored'}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(rejected,[2,3,4,5]);
  assert.equal(responses.find(r=>r[0]===6)[1].success,false);
  assert.match(responses.find(r=>r[0]===1)[1].contentItems[0].text,/Terraria/);
  frame('item/agentMessage/delta',{itemId:'m',delta:'泰拉瑞亚'});complete();
  game='Balatro';await chat.send('现在呢');
  assert.match(calls[2].params.input.at(-1).text,/Balatro/);
  assert.doesNotMatch(JSON.stringify(calls[2]),/Terraria/);
  await chat.stop();
});
test('tool race waits for turn acknowledgement and drops results after stop',async()=>{
  const {chat,client}=harness();
  let resolve,received=false;
  const reader=createReader('',async()=>[]);
  chat.reader={...reader,call:()=>new Promise(r=>resolve=r)};
  client.respond=()=>{received=true;};
  const call=client.call;
  client.call=async(method,p)=>{
    if(method==='turn/start')client.emit('request',{id:1,method:'item/tool/call',params:{
      threadId:'abc',turnId:'1',tool:'running_games',callId:'early',arguments:{}}});
    return call(method,p);
  };
  await chat.send('刷新');await chat.stop();resolve([]);
  await new Promise(r=>setImmediate(r));
  assert.equal(received,false);
});
test('native shell is available across turns with read-only policy and tool activity',async()=>{
  const {chat,calls,frame,events,complete}=harness();
  chat.reader=createReader('',async()=>[]);
  await chat.send('帮我检查');
  const {config,baseInstructions}=calls[0].params;
  assert.equal(config.features.shell_tool,true);
  assert.equal(config.features.unified_exec,true);
  assert.equal(config.features.view_image,true);
  assert.equal(config.features.computer_use,false);
  assert.match(baseInstructions,/只读 PowerShell/);
  const item={id:'cmd',type:'commandExecution'};
  frame('item/started',{item});frame('item/completed',{item});
  assert.deepEqual(events.map(e=>e.state),['mcpToolCall','reasoning']);
  frame('item/agentMessage/delta',{itemId:'a',delta:'ok'});complete();
  await chat.send('继续');
  for(const {params} of calls.slice(1)){
    assert.equal(params.approvalPolicy,'never');
    assert.deepEqual(params.sandboxPolicy,{type:'readOnly',networkAccess:false});
  }
  await chat.stop();
});
test('refuse missing or weakened native sandbox even before the first turn',async()=>{
  for(const sandbox of [undefined,{type:'readOnly',networkAccess:true},{type:'workspaceWrite'},{type:'dangerFullAccess'}]){
    const {chat,client,events}=harness();
    const call=client.call;
    client.call=async(method,p)=>{
      if(method==='thread/start')return {thread:{id:'abc',ephemeral:true},sandbox,approvalPolicy:'never'};
      assert.equal(method,'model/list');return call(method,p);
    };
    await chat.send('检查');
    assert.match(events.at(-1).text,/只读沙箱/);
    assert.equal(chat.thread,null);
  }
});
test('web search alone does not enable local commands',async()=>{
  const {chat,calls}=harness();
  chat.webSearch=true;
  await chat.send('帮我联网查攻略');
  await chat.stop();
  const {config,baseInstructions,sandbox}=calls[0].params;
  assert.equal(config.web_search,'live');
  assert.equal(config.features.shell_tool,false);
  assert.equal(config.features.unified_exec,false);
  assert.equal(config.features.view_image,false);
  assert.equal(sandbox,'read-only');
  assert.match(baseInstructions,/原帖或公告链接/);
});
test('notifications can arrive before turn/start acknowledgement',async()=>{
  const {chat,client,frame,events}=harness();
  const call=client.call;
  client.call=async(method,p)=>{
    if(method==='turn/start'){
      frame('item/agentMessage/delta',{turnId:'1',itemId:'a',delta:'ok'});
      frame('turn/completed',{turnId:'1',turn:{id:'1',status:'completed'}});
    }
    return call(method,p);
  };
  await chat.send('hello');
  assert.deepEqual(events.at(-1),{kind:'done',text:'ok'});
});
test('stopping while starting a thread cannot submit a late question',async()=>{
  const {client,chat,events}=harness();
  let release;
  client.call=method=>{
    if(method==='model/list') return Promise.resolve({data:[desktopModel]});
    assert.equal(method,'thread/start');
    return new Promise(resolve=>{release=resolve;});
  };
  const sending=chat.send('取消');
  await new Promise(resolve=>setImmediate(resolve));
  await chat.stop();
  release({thread:{id:'abc',ephemeral:true}});
  await sending;
  assert.equal(chat.thread,null);
  assert.deepEqual(events.map(e=>e.kind),['stopped']);
});
test('connection loss, fresh context notice and reset',async()=>{
  const {chat,events,client,frame,complete}=harness();
  await chat.send('1');
  frame('item/agentMessage/delta',{itemId:'i',delta:'a'});
  complete();
  await chat.send('2');
  client.close();
  assert.equal(events.at(-1).kind,'error');
  await chat.send('3');
  assert.equal(events.at(-1).kind,'reconnected');
  frame('turn/completed',{turn:{id:'3',status:'failed',error:{message:'401 unauthorized'}}});
  assert.match(events.at(-1).text,/登录/);
  chat.reset();
  assert.equal(chat.previous,false);
});
test('bounds on monitors with negative origins, near edges and short screens',()=>{
  for (const a of [{x:-1920,y:-280,width:1920,height:1000},{x:1200,y:0,width:900,height:550},
    {x:0,y:0,width:720,height:480}]) {
    for(const dx of [-40,0,360,a.width+5]) for(const dy of [-99,200,a.height]) {
      const pet=keepPet({x:a.x+dx,y:a.y+dy},a);
      for(const r of [pet,panelBounds(pet,a,true,true),panelBounds(pet,a,false,true),panelBounds(pet,a,false,false)]) {
        assert.ok(r.x>=a.x && r.y>=a.y);
        assert.ok(r.x+r.width<=a.x+a.width && r.y+r.height<=a.y+a.height);
      }
    }
  }
});
