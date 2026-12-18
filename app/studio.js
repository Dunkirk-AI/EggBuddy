'use strict';
let prefs,entries=[],page='chat',profile='codex',info,selectedId,total=0,reported=0;
let accountRequest;
let gameFolder='';
function showReader(){
  $('readerOptions').hidden=!$('reader').checked;
  $('folderName').textContent=gameFolder||'未指定 · 由 Gembody 按需查找';
  $('removeFolder').hidden=!gameFolder;
}
$('reader').onchange=showReader;
$('detect').onclick=async()=>{
  $('detect').disabled=true;
  $('detection').textContent='正在检测游戏…';
  try{$('detection').textContent=await request('detect');}
  catch(e){$('detection').textContent=e.message;}
  finally{$('detect').disabled=false;}
};
$('selectFolder').onclick=guardedFolder;
async function guardedFolder(){
  try{gameFolder=await request('folder')??gameFolder;showReader();}
  catch(e){notice(e.message);}
}
$('removeFolder').onclick=()=>{gameFolder='';showReader();};
async function request(action,data){
  const reply=await buddy.call(action,data);
  if(reply.error)throw Error(reply.error);
  return reply.value;
}
const guarded=fn=>async(...args)=>{try{await fn(...args);}catch(e){notice(e.message);}};
function showUsage(byline,model,usage,archived=false){
  if(!archived && Number.isFinite(usage)){total+=usage;reported++;}
  if(model||Number.isFinite(usage)){
    const label=make('small','modelTag',[model,Number.isFinite(usage)?usage.toLocaleString()+' Token':''].filter(Boolean).join(' · '));
    byline.append(label);
  }
  $('total').textContent=reported?total.toLocaleString():'—';
  $('usageNote').textContent=reported?'共 '+reported+' 轮返回了用量':'尚未收到用量数据';
}
function applyPrefs(){
  const codex=prefs.provider==='codex';
  const label=codex?(prefs.codexModel?modelName(prefs.codexModel):'自动 ≤ 6.1'):prefs[prefs.provider].model;
  $('modelLabel').textContent=label;
  if(codex && label.startsWith('GPT-'))$('modelLabel').replaceChildren(make('span','modelPrefix','GPT-'),label.slice(4));
  $('pickModel').dataset.ready='1';
  $('pickModel').title='选择模型 · '+label;
  $('pickModel').setAttribute('aria-label',$('pickModel').title);
  controls();
  $('connection').textContent=codex?'Codex · '+(prefs.codexModel||'自动 ≤ 6.1'):prefs[prefs.provider].model;
  $('connection').title='连接设置 · '+$('connection').textContent;
  for(const [key,id] of [['deepseek','deepState'],['custom','customState']]){
    const p=prefs[key];
    $(id).textContent=p.configured?'密钥已加密保存 · '+p.model:'未配置密钥';
    document.querySelector('[data-forget="'+key+'"]').hidden=!p.configured;
  }
  if(prefs.locked)notice('加密文件无法解锁，已停止写入。');
}
function modelName(id){
  return id.replace(/^gpt-(\d+(?:\.\d+)?)(?:-([a-z]))?/i,(_,n,letter)=>'GPT-'+n+(letter?' '+letter.toUpperCase():''));
}
function fillModels(){
  const select=$('codexModel');
  const kept=select.value||prefs.codexModel;
  select.replaceChildren(new Option('自动 · 最高 GPT-6.1',''));
  const models=info?.models||[];
  for(const id of new Set([...models,kept].filter(Boolean)))select.add(new Option(id,id));
  select.value=kept;
  $('catalogInfo').textContent=models.length?'当前账号列出 '+models.join('、')+'。自动模式不会升到 6.2 或更高。':'未读取到模型列表。自动模式不会超过 GPT-6.1。';
}
function showWeekly(w){
  $('weeklyBar').hidden=!w;
  $('weeklyBar').value=w?.used??0;
  $('weeklyUsed').textContent=w?w.used+'%':'—';
  const when=w?.reset?new Date(w.reset*1000).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+' 重置':'';
  $('weeklyReset').textContent=w?['剩余 '+(100-w.used)+'%',when].filter(Boolean).join(' · '):'';
  $('weeklyChange').textContent=!w?'暂时无法读取周额度':!w.rounds?'本周还没有可比较的 Gembody 对话':
    'Gembody 对话期间 · '+w.rounds+' 轮'+(w.points?'累计上升 '+w.points+' 个百分点':'未观察到百分比变化');
  $('weeklyNote').textContent=w?'仅累加每轮 Codex 请求前后的账号增幅。其他客户端同时使用或数据延迟会影响结果。百分比未变也可能有消耗。':'请检查 Codex 登录状态，或稍后刷新。部分账号不提供周额度。';
}
async function refreshAccount(){
  if(accountRequest)return accountRequest;
  $('identity').textContent='正在读取本机登录状态…';
  $('refresh').disabled=true;
  accountRequest=request('account').then(result=>{
    info=result;
    showWeekly(result.weekly);
    $('identity').textContent=result.type?[result.type==='chatgpt'?'ChatGPT':result.type,result.email,result.plan].filter(Boolean).join(' · '):'请在 Codex 客户端登录';
  }).catch(()=>{$('identity').textContent='未能连接本机 Codex，请检查安装和登录状态。';info=null;showWeekly(null);})
    .finally(()=>{$('refresh').disabled=false;accountRequest=null;fillModels();});
  return accountRequest;
}
let projectMode=false,projectRevision=0,preferredProject='';
let healthRevision=0;
function health(state,title,detail,save=false){
  $('connectionState').dataset.state=state;
  $('healthTitle').textContent=title;
  $('healthDetail').textContent=detail;
  $('connectNow').hidden=!save;
  $('testConnection').disabled=state==='checking';
}
function drawHealth(s){
  if(s.message||s.blocked)return health('error','项目未连接',s.message||'请刷新后重新检测。');
  const time=new Date(s.checkedAt).toLocaleTimeString('zh-CN',{hour12:false});
  if(s.direct)return s.active?health('direct','Codex 已登录 · 本机直连','未连接官方项目 · '+time):
    health('pending','直连尚未启用','保存后将使用本机临时会话。',true);
  if(!s.active||!s.checkedAt)return health('pending','项目可用 · 尚未连接','点击「保存并连接」后生效，当前发送目标尚未改变。',true);
  const session=s.threadId?(s.confirmed?'会话已核对':'已创建会话')+' · '+s.threadId.slice(-8):'首次发送时新建会话';
  health('connected','项目已连接 · '+s.name,session+' · '+time);
}
async function checkConnection(){
  const rev=++healthRevision;
  if(profile!=='codex')return;
  const projectId=projectMode?$('projectSelect').value:'';
  if(projectMode&&!projectId)return health('pending','尚未选择项目','请先选择官方项目。');
  health('checking','正在检测…','核对当前登录和发送目标');
  try{
    const result=await request('connectionCheck',{projectId});
    if(rev===healthRevision)drawHealth(result);
  }catch(error){
    if(rev===healthRevision)health('error','检测未通过',error.message);
  }
}
$('testConnection').onclick=()=>projectMode&&!$('projectSelect').value?reloadProjects():checkConnection();
$('connectNow').onclick=()=>$('save').click();
function updateProjectStatus(state){
  $('projectStrip').hidden=!state;
  $('memories').hidden=$('clearLibrary').hidden=!!state;
  $('historyLabel').textContent=state?'项目会话':'历史对话';
  projectBlocked=!!state?.blocked;
  $('projectStrip').classList.toggle('blocked',projectBlocked);
  if(state){
    $('projectStrip').dataset.state=state.loading?'checking':state.message||state.blocked?'error':state.checkedAt?'connected':'checking';
    if(page==='settings'&&projectMode&&profile==='codex'&&state.id===$('projectSelect').value&&!state.loading){
      drawHealth({...state,active:prefs.project?.id===state.id&&prefs.provider==='codex'});
    }
    $('syncProject').disabled=state.loading;
    $('projectTarget').textContent='Codex · '+state.name+' / '+(state.message||(state.loading?'正在同步…':state.title||'新对话'));
    $('projectTarget').title=$('projectTarget').textContent;
    $('liveLabel').textContent=state.title||'当前对话';
  }
  controls();
}
$('syncProject').onclick=guarded(()=>request('syncProject'));
function projectHint(){
  const selected=$('projectSelect').selectedOptions[0];
  $('projectHint').textContent=selected?.value?(selected.title||'无文件夹项目'):'请在 Codex 中创建项目，再点击刷新。';
}
async function reloadProjects(){
  const rev=++projectRevision,select=$('projectSelect');
  ++healthRevision;
  health('checking','正在读取项目…','核对当前登录');
  select.disabled=$('reloadProjects').disabled=true;
  select.replaceChildren(new Option('正在读取…',''));
  $('projectHint').textContent='正在读取当前账号的项目列表…';
  try{
    const rows=await request('projects');
    if(rev!==projectRevision)return;
    select.replaceChildren(new Option('选择项目',''));
    for(const row of rows){
      const option=new Option(row.name,row.id);
      option.title=row.root;select.add(option);
    }
    const matches=rows.filter(r=>r.name==='打游戏');
    select.value=preferredProject||(matches.length===1?matches[0].id:'');
    if(!select.value)select.value='';
    projectHint();
    if(preferredProject&&!select.value){
      $('projectHint').textContent='原项目不可用，请重新选择。';
      health('error','找不到所选项目','请核对当前 Codex 账号，或重新选择项目。');
    }else void checkConnection();
  }catch(error){
    if(rev!==projectRevision)return;
    select.replaceChildren(new Option('未连接',''));
    health('error','未能读取项目',error.message);
    $('projectHint').textContent=error.message;
  }finally{
    if(rev===projectRevision)select.disabled=$('reloadProjects').disabled=false;
  }
}
function selectRoute(enabled){
  projectMode=enabled;
  const project=enabled&&profile==='codex';
  $('projectMode').setAttribute('aria-pressed',String(enabled));
  $('directMode').setAttribute('aria-pressed',String(!enabled));
  $('projectOptions').hidden=!project;
  $('directHint').hidden=project;
  $('remember').closest('label').hidden=project;
  $('connectionHint').textContent=project?'沿用 Codex 项目上下文，不附加本地记忆和角色提示词。':'切换服务后会切换对话。';
  $('autoPictures').closest('label').querySelector('small').textContent=project?
    '项目模式只负责展示回复中的图，不添加配图提示。自动加载网络图片时，图片站点可看到你的 IP。':
    '适时配原图或 HTML 示意图。自动加载网络图片时，图片站点可看到你的 IP。';
  if(project)void reloadProjects();
  else{
    ++projectRevision;
    if(profile==='codex')void checkConnection();
    else ++healthRevision;
  }
}
$('directMode').onclick=()=>selectRoute(false);
$('projectMode').onclick=()=>selectRoute(true);
$('reloadProjects').onclick=reloadProjects;
$('projectSelect').onchange=()=>{preferredProject=$('projectSelect').value;projectHint();void checkConnection();};
$('apiMode').onclick=()=>chooseProvider(profile!=='codex'?profile:prefs.provider==='custom'?'custom':'deepseek');
function chooseProvider(provider){
  profile=provider;
  document.querySelectorAll('[data-provider]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.provider===provider)));
  const codex=provider==='codex';
  $('apiMode').setAttribute('aria-pressed',String(!codex));
  selectRoute(projectMode);
  $('apiOptions').hidden=codex;$('codexOptions').hidden=!codex;
  $('secret').value='';
  if(codex){
    $('codexModel').replaceChildren(new Option('自动 · 最高 GPT-6.1',''));
    fillModels();
    if(!info)void refreshAccount();
  }else{
    const p=prefs[provider];
    $('endpoint').value=p.base;$('endpoint').readOnly=provider==='deepseek';
    $('model').value=p.model;
    $('secret').placeholder=p.configured?'已保存 · 留空继续使用':'仅在本机加密保存';
    $('keyInfo').textContent=provider==='deepseek'?'使用 DeepSeek 官方接口，默认关闭深度思考。按 API 账户单独计费。':'使用 Chat Completions 格式。只填写信任的地址，切换地址须重新填写密钥。';
  }
}
function openPage(next,memoryDraft){
  if(page==='memory'&&next!=='memory')closeMemories();
  if(voicing && next!=='chat')$('cancelVoice').click();
  if(page==='archive' && next!=='archive')$('archive').replaceChildren();
  page=next;
  const reading=next!=='chat';
  document.body.classList.toggle('reading',reading);
  $('pageTitle').textContent=({chat:'当前对话',settings:'设置',account:'账号与用量',archive:'历史对话',memory:'记忆与导入'})[next];
  $('memoryPage').hidden=next!=='memory';
  $('memories').classList.toggle('selected',next==='memory');
  for(const [key,id] of [['settings','preferences'],['account','profile'],['archive','archive']])$(id).hidden=next!==key;
  for(const [key,id] of [['chat','live'],['settings','settings'],['account','account']])$(id).classList.toggle('selected',key===next);
  $('secret').value='';
  if(next==='settings'){
    $('preferences').scrollTop=0;
    $('reader').checked=prefs.reader;gameFolder=prefs.gameFolder;showReader();
    $('detection').textContent='仅在本机检测，不消耗 Token';
    $('remember').checked=prefs.history;$('detail').checked=prefs.detail;$('webSearch').checked=prefs.webSearch;
    $('autoPictures').checked=prefs.autoPictures;
    projectMode=!!prefs.project;preferredProject=prefs.project?.id||'';
    chooseProvider(prefs.provider);
  }
  if(next==='account')void refreshAccount();
  if(next==='memory')void loadMemories(memoryDraft);
  if(next==='chat'){
    selectedId=null;promptBox.focus({preventScroll:true});controls();
  }
  updateComposerState();
  renderEntries();
}
function confirmTwice(button,handler){
  const original=button.textContent;
  let timeout;
  button.onclick=guarded(async()=>{
    if(!timeout){
      button.textContent='确认删除';
      timeout=setTimeout(()=>{button.textContent=original;timeout=null;},3500);
      return;
    }
    clearTimeout(timeout);timeout=null;button.textContent=original;
    await handler();
  });
}
async function showArchive(id){
  if(busy||capturing||switching||importing||voicing)return notice('请先结束当前操作。');
  switching=true;controls();
  let e;
  try{e=await request('resume',id);}
  finally{switching=false;controls();}
  if(!e?.readOnly)return;
  selectedId=e.id;
  openPage('archive');
  const area=$('archive');
  const bar=make('div','archiveHead');
  const del=make('button','plain','删除对话');
  confirmTwice(del,async()=>{
    entries=await request('remove',e.id);area.replaceChildren();openPage('chat');
  });
  const remember=make('button','plain','整理记忆 / 导出');
  remember.onclick=()=>openArchiveMemory(e);
  bar.append(make('span','',new Date(e.updated).toLocaleString()+' · 本机记录'),remember,del);
  const service=({codex:'Codex',deepseek:'DeepSeek',custom:'原自定义 API'})[e.turns[0].provider];
  const hint=!prefs.history?'开启「保存对话记录」后可继续对话。':
    prefs.provider===e.turns[0].provider?'无法核对原连接，仅可查看。':'切换到'+(service||'原连接')+'后再打开，即可继续对话。';
  area.replaceChildren(bar,make('p','waiting',hint));
  renderTurns(area,e);
  area.scrollTop=0;
}
function sessionTools({id,title,count}){
  const bar=$('sessionTools');
  const caption=make('span','',title+' · '+count+' 轮');
  caption.title=title;
  const remember=make('button','plain','整理记忆 / 导出');
  remember.onclick=guarded(async()=>{
    const saved=await request('read',id);
    if(saved)openArchiveMemory(saved);
  });
  const remove=make('button','plain','删除对话');
  confirmTwice(remove,async()=>{await request('remove',id);});
  bar.replaceChildren(caption,remember,remove);
  bar.hidden=false;
}
function resumeConversation(e){
  current=null;
  const title=e.title||e.turns[0].question.slice(0,60)||'截图提问';
  $('liveLabel').textContent='当前 · '+title;
  $('live').title=title;
  if(!e.project)sessionTools({id:e.id,title,count:e.turns.length});
  else $('sessionTools').hidden=true;
  historyBox.replaceChildren();
  historyBox.hidden=$('new').hidden=false;
  renderTurns(historyBox,e);
  if(!e.background||page==='chat')openPage('chat');
  else controls();
  historyBox.scrollTop=historyBox.scrollHeight;
}
function renderTurns(area,e){
  const fragment=document.createDocumentFragment();
  for(const turn of e.turns){
    const question=make('div','question');
    const content=(turn.screenshot?'['+(turn.imageCount||1)+(turn.official?' 张图 · 在 Codex 中查看] ':' 张旧图未保存] '):'')+turn.question;
    if(area===historyBox)question.append(make('div','questionText',content));
    else question.textContent=content;
    const line=make('div','byline','Gembody');
    line.prepend(icon('message'));
    const answer=make('div','answer');
    markdown(answer,turn.answer);
    activatePictures(answer,turn.pictures);
    appendSticker(answer,turn);
    if(turn.mediaCount)answer.append(make('small','waiting','媒体未保存在本机'));
    const tools=make('div','tools');
    tools.append(copyButton(turn.answer));
    showUsage(tools,turn.model,turn.usage,true);
    fragment.append(question,line,answer,tools);
  }
  area.append(fragment);
}
function renderEntries(){
  const list=$('entries');
  list.replaceChildren();
  const query=$('find').value.trim().toLowerCase();
  for(const e of entries.filter(e=>e.title.toLowerCase().includes(query))){
    const b=make('button','entry');
    b.classList.toggle('selected',page==='archive'&&e.id===selectedId);
    b.append(make('span','',e.title),make('small','',new Date(e.updated).toLocaleDateString('zh-CN',{month:'short',day:'numeric'})+(e.project?' · Codex':' · '+e.count+' 轮')));
    b.onclick=guarded(()=>showArchive(e.id));list.append(b);
  }
  if(!list.childElementCount)list.append(make('small','empty',query?'未找到相关对话':'暂无历史对话'));
}
function studioEvent(kind,data){
  if(kind==='shots' && data.length && page!=='chat')openPage('chat');
  if(kind==='avatar')$('hero').src=$('railAvatar').src=data;
  if(kind==='entries'){entries=data;renderEntries();}
  if(kind==='wide'){
    if(!data&&$('closet').open)$('closet').close();
    document.body.classList.toggle('wide',data);
    $('expand').replaceChildren(icon(data?'arrows-diagonal-minimize-2':'arrows-diagonal'));
    $('expand').title=data?'返回小窗':'展开完整窗口';
    $('expand').setAttribute('aria-label',$('expand').title);
    openPage('chat');
    if(current)current.byline.scrollIntoView({block:'start'});
    else if(!historyBox.hidden)historyBox.scrollTop=historyBox.scrollHeight;
  }
}
$('expand').onclick=()=>act('wide',!document.body.classList.contains('wide'));
$('find').oninput=renderEntries;
$('live').onclick=()=>openPage('chat');
$('create').onclick=()=>{if(busy||capturing||switching||importing||voicing)return notice('请先结束本轮。');openPage('chat');act('new');};
$('refresh').onclick=()=>void refreshAccount();
$('settings').onclick=$('connection').onclick=()=>openPage('settings');
$('account').onclick=()=>openPage('account');
document.querySelectorAll('[data-provider]').forEach(b=>b.onclick=()=>chooseProvider(b.dataset.provider));
document.querySelectorAll('[data-forget]').forEach(b=>confirmTwice(b,async()=>{
  prefs=await request('forget',b.dataset.forget);applyPrefs();notice('已移除本机密钥');
}));
confirmTwice($('clearLibrary'),async()=>{
  entries=await request('remove','all');$('archive').replaceChildren();renderEntries();notice('本机历史已清空');
});
$('save').onclick=guarded(async()=>{
  const value={provider:profile,codexModel:$('codexModel').value,webSearch:$('webSearch').checked,history:$('remember').checked,detail:$('detail').checked,
    reader:$('reader').checked,gameFolder,autoPictures:$('autoPictures').checked,projectMode,projectId:$('projectSelect').value,
    base:$('endpoint').value.trim(),model:$('model').value.trim(),key:$('secret').value.trim()};
  if($('save').disabled)return;
  $('save').disabled=$('connectNow').disabled=true;
  try{
    prefs=await request('save',value);
    ++healthRevision;
    $('secret').value='';applyPrefs();openPage('chat');
    notice(prefs.provider==='codex'&&prefs.project?'已保存项目 · '+prefs.project.name:'设置已保存');
  }catch(error){
    if(value.provider==='codex')health('error','未能保存连接',error.message);
    throw error;
  }finally{$('save').disabled=$('connectNow').disabled=false;}
});
document.querySelectorAll('.starters button').forEach((b,i)=>b.onclick=()=>{
  if(i===0){act('capture');return;}
  promptBox.value=i===1?'帮我比较这两套方案的优缺点：':'请用单个 HTML 代码块做一个交互计算器，用来计算';
  promptBox.focus();controls();
});
showUsage(make('div',''),null,null);
guarded(async()=>{
  const state=await request('state');prefs=state.prefs;entries=state.entries;applyPrefs();renderEntries();
})();
