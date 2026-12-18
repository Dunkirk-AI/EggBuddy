'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {Projects,projectOptions,visibleTurn}=require('../app/projects.cjs');
const {Chat}=require('../app/chat.cjs');
const project={id:'project',name:'打游戏',roots:[{path:__dirname}]};
const thread={id:'old',projectId:project.id,ephemeral:false,cwd:__dirname,status:{type:'idle'},updatedAt:101};
function harness(changes={}){
  const client=new EventEmitter(),calls=[],events=[];
  client.close=()=>client.emit('disconnect');
  client.releaseProject=id=>{client.released=id;};
  client.call=async(method,p)=>{
    calls.push([method,p]);
    if(method in changes)return changes[method](p);
    if(method==='project/read')return {project};
    if(method==='thread/list')return {data:[thread]};
    if(method==='thread/read')return {thread};
    if(method==='thread/turns/list')return {data:[{status:'completed'}]};
    if(['thread/start','thread/resume'].includes(method))return {thread,sandbox:{type:'readOnly',networkAccess:false},approvalPolicy:'never'};
    if(method==='turn/start')return {turn:{id:'t'}};
    throw Error(method);
  };
  const chat=new Chat(__dirname,e=>events.push(e),client);
  chat.model={id:'gpt-6.1',low:true,vision:true};
  const send=async (id='old')=>{
    let bound;
    const notAllowed=()=>{throw Error('local context leaked');};
    chat.reader={context:notAllowed};
    await chat.send('接着聊',['data:image/png;base64,AAAA'],notAllowed,notAllowed,{id:project.id,threadId:id,reader:true,bound:t=>bound=t});
    if(chat.active)client.emit('notification',{method:'turn/completed',params:{threadId:bound,turn:{id:'t',status:'completed',items:[{type:'agentMessage',text:'答'}]}}});
    return bound;
  };
  return {calls,events,client,send};
}
test('project health verifies login, identity and project list access even without threads',async()=>{
  const authenticated={'account/read':()=>({account:{type:'chatgpt'}})};
  const probe=changes=>new Projects(harness(changes).client).inspect(project.id);
  await assert.rejects(probe({'account/read':()=>({account:null})}),/未登录/);
  await assert.rejects(probe({...authenticated,'project/read':()=>({project:{...project,id:'wrong'}})}));
  await assert.rejects(probe({...authenticated,'thread/list':()=>{throw Error('offline');}}),/offline/);
  assert.deepEqual((await probe({...authenticated,'thread/list':()=>({data:[]})})).rows,[]);
});
test('annotation format is conditional on request and attachments',()=>{
  const {annotationHint}=require('../app/annotation.cjs');
  assert.match(annotationHint('直接在我这两张截图帮我画一下',2),/gb-overlay/);
  assert.equal(annotationHint('标一下',0),'');
  assert.equal(annotationHint('这是什么',1),'');
  assert.equal(annotationHint('不要画图，只要文字',1),'');
});
test('official project preserves server instructions and input, no automatic low effort or injected tools',async()=>{
  for(const id of ['old','']){
    const {send,calls,events,client}=harness();
    assert.equal(await send(id),'old');
    assert.equal(client.released,'old');
    const opts=calls.find(([method])=>method===(id?'thread/resume':'thread/start'))[1];
    assert.equal(opts.cwd,__dirname);
    assert.equal(opts.dynamicTools,undefined);
    assert.equal(opts.baseInstructions,undefined);
    assert.equal(opts.sandbox,'read-only');
    assert.equal(opts.config.features.image_generation,false);
    if(id){
      assert.equal(opts.threadId,id);
      const filter=calls.find(c=>c[0]==='thread/list')[1];
      assert.equal(filter.currentAccountOnly,true);
      assert.deepEqual(filter.includedThreadIds,[id]);
      assert.equal(filter.projectId,project.id);
    }else{
      assert.equal(opts.ephemeral,false);assert.equal(opts.projectId,project.id);
    }
    const body=calls.at(-1)[1];
    assert.equal(body.threadId,'old');assert.equal(body.effort,undefined);
    assert.deepEqual(body.input,[{type:'text',text:'接着聊'},{type:'image',url:'data:image/png;base64,AAAA'}]);
    assert.equal(events.at(-1).kind,'done');
  }
  assert.equal(projectOptions('m',false,false).config.features.shell_tool,false);
});
test('an active external writer is reported without retry or fork',async()=>{
  const {send,calls,events}=harness({'thread/resume':()=>{throw Error('thread old already has an active writer');}});
  await send();
  assert.match(events.at(-1).text,/占用/);
  assert.equal(calls.filter(([m])=>m==='thread/resume').length,1);
  assert.ok(!calls.some(([m])=>m==='thread/start'||m==='turn/start'));
});
test('a moved, missing, busy, ephemeral or inaccessible thread never receives input or silently forks',async()=>{
  for(const change of [
    {'project/read':()=>({project:{...project,id:'foreign'}})},
    {'thread/list':()=>({data:[]})},
    {'thread/read':()=>({thread:{...thread,projectId:'wrong'}})},
    {'thread/read':()=>({thread:{...thread,status:{type:'active'}}})},
    {'thread/read':()=>({thread:{...thread,canAcceptDirectInput:false}})},
    {'thread/turns/list':()=>({data:[{status:'inProgress'}]})},
    {'thread/resume':()=>({thread:{...thread,ephemeral:true}})},
    {'thread/resume':()=>({thread:{...thread,id:'different'}})}
  ]){
    const {send,calls,events}=harness(change);
    assert.equal(await send(),undefined);
    assert.equal(events.at(-1).kind,'error');
    assert.ok(!calls.some(c=>['turn/start','thread/start'].includes(c[0])));
  }
});
test('list projects by ID, not folder or name; history only includes visible messages',async()=>{
  const {client}=harness({
    'project/list':({cursor})=>cursor?{data:[project]}:{data:[{...project,id:'another',name:'其它'}],nextCursor:'next'},
    'thread/list':()=>({data:[thread,{...thread,id:'second',projectId:'another'},{...thread,id:'child',parentThreadId:'old'}]})
  });
  const projects=new Projects(client);
  assert.deepEqual((await projects.list()).map(p=>p.id),['project','another']);
  assert.deepEqual((await projects.threads('project')).map(t=>t.id),['old']);
  const message=visibleTurn({items:[
    {type:'userMessage',content:[{type:'text',text:'看一下'},{type:'image',url:'private'}]},
    {type:'reasoning',text:'private'},{type:'commandExecution',output:'private'},
    {type:'agentMessage',text:'private',phase:'commentary'},{type:'agentMessage',text:'确认了'}
  ]});
  assert.equal(message.answer,'确认了');
  assert.equal(message.imageCount,1);
  assert.doesNotMatch(JSON.stringify(message),/private/);
});
