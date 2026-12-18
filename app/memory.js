'use strict';
let memoryProvider='',editingMemory,sourceChoices=[],sourceJob=0;
let originalDraft,isReport=false,searchTimer,searchJob=0;
const serviceName=p=>p==='codex'?'Codex':p==='deepseek'?'DeepSeek':p;
function closeMemories(){
  clearTimeout(searchTimer);searchJob++;
  originalDraft=null;
  sourceJob++;
  sourceChoices=[];
  editingMemory=null;
  $('sourcePicker').hidden=true;
  $('sourceRows').replaceChildren();
  $('memoryRows').replaceChildren();
  $('memoryStatus').textContent='';
  for(const id of ['memoryName','memoryGame','memoryBody','memoryNote','sourceFilter','memoryFilter'])$(id).value='';
  void request('memoryClose').catch(()=>{});
}
function memoryButton(title,meta,handler){
  const b=make('button','memoryRow');
  b.append(make('span','',title),make('small','',meta));
  b.onclick=guarded(handler);
  return b;
}
const loadMemories=guarded(async draft=>{
  closeMemories();
  $('memoryEditor').hidden=true;
  $('memoryLibrary').hidden=false;
  const {rows,provider,live,pin}=await request('memoryList');
  if(page!=='memory')return;
  memoryProvider=provider;
  if(draft){editMemory(draft);return;}
  $('memoryInfo').textContent='选一段对话整理成报告，或打开记忆接着聊。记忆库在本机加密，仅向对应服务发送已启用的相关片段。当前连接为 '+serviceName(provider)+'。';
  $('fromCurrent').hidden=!live;
  $('liveCount').textContent=(pin?'含本次选定的记忆 · ':'')+'最近 '+live+' 轮文字 · 可整理为交接报告';
  renderMemoryList(rows,pin);
});
function renderMemoryList(rows,pin){
  const list=$('memoryRows');
  list.replaceChildren();
  if(!rows.length)list.append(make('small','',$('memoryFilter').value?'没有匹配的记忆。':'还没有记忆。选一个来源开始导入。'));
  for(const r of rows)list.append(memoryButton(r.title,[r.game||'全部游戏',r.report?'交接报告':'对话',serviceName(r.provider),r.id===pin?'本次选用':r.enabled?'已启用':'已暂停'].join(' · '),async()=>{
    const row=await request('memoryRead',r.id);
    if(row&&page==='memory')editMemory(row);
  }));
}
$('memoryFilter').oninput=()=>{
  clearTimeout(searchTimer);
  const token=++searchJob;
  searchTimer=setTimeout(guarded(async()=>{
    const {rows,pin}=await request('memoryList',$('memoryFilter').value);
    if(token===searchJob)renderMemoryList(rows,pin);
  }),180);
};
function editMemory(row={},source=null){
  sourceJob++;
  originalDraft=source;
  isReport=!!row.report;
  editingMemory=row.id;
  $('memoryEditor').hidden=false;
  $('memoryLibrary').hidden=true;
  $('memoryName').value=(row.title||'').slice(0,100);
  $('memoryGame').value=row.game??(/泰拉瑞亚|terraria|tmodloader/i.test(row.title||'')?'泰拉瑞亚':'');
  $('memoryNote').value=row.note||'';
  $('memoryBody').value=row.text||'';
  $('memoryBody').oninput();
  $('memoryDelete').hidden=!row.id;
  $('memoryEnabled').checked=row.enabled!==false&&(!row.provider||row.provider===memoryProvider);
  $('memoryEnabled').onchange();
  $('memoryScope').textContent='保存至 '+serviceName(memoryProvider)+' 并新建对话，保留草稿。接着聊只用这条记忆。';
  $('memoryInfo').textContent=isReport?'交接报告可直接编辑。导出的 MD 是明文，包含下方标题、游戏、备注和正文。':'请核对文字并删去隐私信息。图片、附件和网页未加载的消息不会导入。';
  $('bodyLabel').textContent=isReport?'交接记录':'对话预览';
  $('undoReport').hidden=!source;
  $('extractReport').hidden=isReport;
  $('aiReport').hidden=!!source||memoryProvider!=='codex'||!!row.provider&&row.provider!==memoryProvider;
  $('reportHint').textContent=source?'请核对进度和推测。保存为新记忆，原文不变。':isReport?'核对长期设定和最新进度，再接着聊。':
    ($('aiReport').hidden?'本机摘录免费。':'本机摘录免费，Codex 整理消耗额度。')+'直接导出会包含当前全文。';
  lockReport(false);
  $('memoryPage').scrollTop=0;
  if(!row.text)$('memoryBody').focus();
}
function draftFields(){
  return {id:editingMemory,provider:memoryProvider,title:$('memoryName').value,game:$('memoryGame').value,
    text:$('memoryBody').value,note:$('memoryNote').value,enabled:$('memoryEnabled').checked,report:isReport};
}
function lockReport(locked){
  for(const el of $('memoryEditor').querySelectorAll('input,textarea,button:not(#memoryBack)'))el.disabled=locked;
  if(!locked)$('memoryEnabled').onchange();
}
async function buildReport(ai){
  const row=draftFields();
  if(!row.text.trim())return notice('请先选择或粘贴对话。');
  if(ai&&!window.confirm('将标题、游戏、备注和对话文字发给 Codex 整理，会消耗额度。自动选用最高 GPT-6.1。'+
    (row.text.length>24000?'超过 2.4 万字，只发送开头、重点摘录和末尾，可能遗漏细节。':'')+'确定继续吗？'))return;
  const token=++sourceJob;
  lockReport(true);
  $('reportHint').textContent=ai?'Codex 正在整理… 取消可停止。':'正在本机提取原话…';
  try{
    const text=await request(ai?'memorySummarize':'memoryExtract',row);
    if(token===sourceJob)editMemory({...row,id:undefined,report:true,text},row);
  }catch(e){
    if(token===sourceJob){lockReport(false);$('reportHint').textContent=e.message;}
  }
}
function openArchiveMemory(e){
  openPage('memory',{title:e.turns[0].question||'截图提问',text:e.turns.map(t=>'玩家：'+t.question+'\n助手：'+t.answer).join('\n\n')});
}
function listChoices(){
  const q=$('sourceFilter').value.toLowerCase().trim();
  const rows=sourceChoices.filter(r=>r.title.toLowerCase().includes(q));
  $('sourceRows').replaceChildren();
  for(const r of rows.slice(0,100))$('sourceRows').append(memoryButton(r.title,r.size.toLocaleString()+' 字',async()=>{
    const row=await request('memoryPreview',r.i);
    if(page==='memory'&&row)editMemory(row);
  }));
  if(rows.length>100)$('sourceRows').append(make('small','','仅显示前 100 条，请搜索标题缩小范围。'));
}
async function pickSource(kind){
  const token=++sourceJob;
  $('sourcePicker').hidden=true;
  $('memoryStatus').textContent='正在本机读取…';
  try{
    const rows=await request('memorySource',kind);
    if(token!==sourceJob)return;
    sourceChoices=rows;
    $('memoryStatus').textContent=rows.length?(kind==='browser'?'仅含浏览器已加载的消息。完整记录请用导出文件。':'请选择要导入的对话。'):kind==='local'?'暂无已保存的本机对话。':'';
    $('sourcePicker').hidden=!rows.length;
    $('sourceFilter').value='';
    listChoices();
  }catch(e){if(token===sourceJob)$('memoryStatus').textContent=e.message;}
}
$('memories').onclick=()=>openPage('memory');
$('fromCurrent').onclick=guarded(async()=>{
  const row=await request('memoryCurrent');
  if(page==='memory')editMemory(row);
});
$('fromFile').onclick=()=>pickSource('file');
$('fromLocal').onclick=()=>pickSource('local');
$('fromBrowser').onclick=()=>pickSource('browser');
$('fromText').onclick=()=>editMemory();
$('sourceFilter').oninput=listChoices;
$('memoryBody').oninput=()=>{$('memorySize').textContent=$('memoryBody').value.length.toLocaleString()+' 字';};
$('memoryBody').addEventListener('paste',guarded(async e=>{
  const raw=e.clipboardData?.getData('text/plain')||'';
  if($('memoryBody').value||editingMemory||!raw.trimStart().startsWith('<!-- Gembody memory v1 -->'))return;
  e.preventDefault();
  const token=++sourceJob;
  const row=await request('memoryParse',raw);
  if(token===sourceJob&&row)editMemory(row);
}));
$('memoryEnabled').onchange=()=>{$('resumeMemory').disabled=!$('memoryEnabled').checked;};
$('extractReport').onclick=guarded(()=>buildReport(false));
$('aiReport').onclick=guarded(()=>buildReport(true));
$('undoReport').onclick=()=>editMemory(originalDraft);
$('exportReport').onclick=guarded(async()=>{
  if(await request('memoryExport',draftFields()))notice('已导出明文报告，可从「导入报告或文件」重新打开。');
});
$('memoryBack').onclick=()=>loadMemories();
async function saveMemory(resume){
  const row={...draftFields(),continue:resume};
  await request('memorySave',row);
  if(resume){
    $('liveLabel').textContent='续聊 · '+row.title;
    $('live').title='当前只用「'+row.title+'」的记忆，新对话恢复自动匹配';
    openPage('chat');notice('本次只用「'+row.title+'」的记忆，直接接着聊吧。');return;
  }
  await loadMemories();notice(row.enabled?'记忆已启用':'记忆已保存，暂不使用');
}
$('memorySave').onclick=guarded(()=>saveMemory(false));
$('resumeMemory').onclick=guarded(()=>saveMemory(true));
confirmTwice($('memoryDelete'),async()=>{
  await request('memoryDelete',{id:editingMemory});await loadMemories();notice('已删除记忆');
});
