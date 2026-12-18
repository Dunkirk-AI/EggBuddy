'use strict';
const path=require('node:path');

function checkProject(p,id){
  if(!p?.id||p.id!==id||typeof p.name!=='string'||!Array.isArray(p.roots)||
    !p.roots.every(root=>typeof root.path==='string'&&path.isAbsolute(root.path)))
    throw Error('无法确认 Codex 项目，请刷新后重新选择。');
  return p;
}
function member(t,id,threadId){
  return !!t?.id&&(!threadId||threadId===t.id)&&t.projectId===id&&t.ephemeral===false&&!t.parentThreadId&&!t.attachedToThreadId;
}
function verify(t,id,threadId,writing=false){
  if(!member(t,id,threadId))throw Error('Codex 会话归属有变化，已停止发送。请刷新项目。');
  if(writing&&(!['idle','notLoaded'].includes(t.status?.type)||t.canAcceptDirectInput===false))
    throw Error('Codex 中这条会话正忙或暂不可写，请等它结束后刷新。');
  return t;
}
function summary(t){
  return {id:t.id,title:(t.name||t.preview||'Codex 对话').slice(0,100),updated:t.updatedAt*1000,project:true};
}
function visibleTurn(turn){
  const user=[],replies=[],items=turn.items||[];
  let imageCount=0;
  for(const item of items){
    if(item.type==='userMessage'){
      for(const part of item.content||[]){
        if(part.type==='text')user.push(part.text);
        if(['image','localImage','imageRef'].includes(part.type))imageCount++;
      }
    }
    if(item.type==='agentMessage'&&item.text&&item.phase!=='commentary')replies.push(item.text);
  }
  if(!user.length&&!imageCount&&!replies.length)return;
  const note={inProgress:'Codex 正在回复…',interrupted:'本轮已停止',failed:'本轮未完成'}[turn.status];
  return {question:user.join('\n'),answer:replies.join('\n\n')||note||'（无文字回复）',
    provider:'codex',screenshot:!!imageCount,imageCount,official:true};
}
async function pages(client,method,params,max=100){
  const seen=new Set(),out=[];
  let cursor;
  do{
    const r=await client.call(method,{...params,...(cursor&&{cursor})});
    if(!Array.isArray(r.data))throw Error('Codex 列表暂不可用，请刷新。');
    out.push(...r.data);
    cursor=r.nextCursor;
    if(cursor&&seen.has(cursor))throw Error('Codex 分页异常。');
    seen.add(cursor);
  }while(cursor&&out.length<max);
  return out.slice(0,max);
}
class Projects{
  constructor(client){this.client=client;}
  async signedIn(){
    const {account}=await this.client.call('account/read',{refreshToken:false},8000);
    if(!account?.type)throw Error('未登录，请在 Codex 中登录后重新检测。');
  }
  async inspect(id){
    await this.signedIn();
    const project=await this.read(id);
    const rows=await this.threads(id);
    return {project,rows};
  }
  async list(){
    const rows=await pages(this.client,'project/list',{limit:100,sortKey:'recencyAt'},1000);
    return rows.map(p=>{
      checkProject(p,p.id);
      return {id:p.id,name:p.name,root:p.roots[0]?.path||''};
    }).sort((a,b)=>Number(b.name==='打游戏')-Number(a.name==='打游戏'));
  }
  async read(id){
    const r=await this.client.call('project/read',{projectId:id});
    return checkProject(r.project,id);
  }
  async threads(id,threadId){
    const rows=await pages(this.client,'thread/list',{projectId:id,currentAccountOnly:true,archived:false,
      limit:50,sortKey:'updated_at',sourceKinds:['cli','vscode','exec','appServer'],
      ...(threadId&&{includedThreadIds:[threadId]})},threadId?1:300);
    return rows.filter(t=>member(t,id,threadId)).map(summary);
  }
  async check(id,threadId,writing){
    const [target]=await this.threads(id,threadId);
    if(!target)throw Error('当前账号和项目中找不到这条会话，请刷新或新建对话。');
    const {thread}=await this.client.call('thread/read',{threadId,includeTurns:false});
    return verify(thread,id,threadId,writing);
  }
  async history(id,threadId){
    const thread=await this.check(id,threadId);
    const turns=await pages(this.client,'thread/turns/list',{threadId,itemsView:'summary',deferImages:true,
      limit:30,sortDirection:'desc'},60);
    return {...summary(thread),turns:turns.reverse().map(visibleTurn).filter(Boolean)};
  }
  async attach(binding,options,fallbackCwd){
    const {id,threadId}=binding;
    const project=await this.read(id);
    let result;
    if(threadId){
      const t=await this.check(id,threadId,true);
      const latest=await this.client.call('thread/turns/list',{threadId,itemsView:'notLoaded',limit:1,sortDirection:'desc'});
      if(!Array.isArray(latest.data)||latest.data[0]?.status==='inProgress')
        throw Error('Codex 还在处理上条消息，请等回复结束后再发送。');
      result=await this.client.call('thread/resume',{...options,threadId,cwd:t.cwd,excludeTurns:true},45000);
    }else{
      const cwd=project.roots[0]?.path||fallbackCwd;
      result=await this.client.call('thread/start',{...options,projectId:id,cwd,ephemeral:false},45000);
    }
    verify(result.thread,id,threadId,true);
    return result;
  }
}
function projectOptions(model,webSearch,reader){
  // Let Codex own the instructions, context, tools and reasoning effort.
  return {model,approvalPolicy:'never',sandbox:'read-only',
    config:{web_search:webSearch?'live':'disabled',features:{image_generation:false,
      shell_tool:reader,unified_exec:reader,view_image:reader,computer_use:false,apply_patch_freeform:false,
      multi_agent:false,hooks:false,plugins:false,apps:false}}};
}
module.exports={Projects,projectOptions,visibleTurn};
