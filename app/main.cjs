'use strict';
const {app,BrowserWindow,Menu,ipcMain,screen,globalShortcut,desktopCapturer,shell,Tray,nativeImage,safeStorage,session} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const {Chat} = require('./chat.cjs');
const {Projects}=require('./projects.cjs');
const {findGuide,loadGuide,allowsPictures}=require('./guide.cjs');
const {loadPicture}=require('./pictures.cjs');
const {keepPet,panelBounds,petSize,centerBounds} = require('./geometry.cjs');
const {Library}=require('./library.cjs');
const {Memories,importSources,conversation}=require('./memory.cjs');
const {formatReport,parseReport,condense,reportInput}=require('./report.cjs');
let liveTurns=[],memoryPin,reportChat;
async function summarize(data){
  if(reportChat||busy)throw Error('请先等待当前任务结束。');
  if(connectionKey()!=='codex'||data.provider!=='codex')throw Error('请先切换到 Codex。');
  const prompt=reportInput(data);
  quota.begin();
  let job;
  try{
    return await new Promise((resolve,reject)=>{
      job=reportChat=new Chat(chat.cwd,event=>{
        if(event.kind==='done'&&event.text?.trim())resolve(event.text.trim());
        if(['error','stopped','done'].includes(event.kind))reject(Error(event.text||'已停止整理，原文保留。'));
      });
      job.reportMode=true;
      void job.send(prompt,[]).catch(reject);
    });
  }finally{
    void quota.end().then(value=>{
      if(!app.isQuitting&&!panel.isDestroyed())tell(panel,'quota',value);
    });
    reportChat=null;
    job?.reset();
  }
}
async function saveReport(data){
  const body=formatReport(data);
  const name=data.title.replace(/[\\/:*?"<>|\x00-\x1F]/g,'-').slice(0,65);
  const picked=await dialog.showSaveDialog(panel,{title:'导出明文记忆报告',defaultPath:name+'-记忆报告.md',
    filters:[{name:'Markdown',extensions:['md']}],properties:['dontAddToRecent','showOverwriteConfirmation']});
  if(picked.canceled)return false;
  if(!/\.md$/i.test(picked.filePath))throw Error('请选择 .md 文件。');
  await fs.promises.writeFile(picked.filePath,body,'utf8');
  return true;
}
const {Headwear,loadCloset,designs,validateCloset,selectGame}=require('./headwear.cjs');
let headwear,closet;
function refreshHats(){
  headwear.configure({reader:library.settings.reader,closet});
}
let memories,candidates=[],importGeneration=0;
function connectionKey(){return library.connection();}
const {recentMessages,transcript}=require('./continuation.cjs');
const {Quota}=require('./quota.cjs');
const {parseReaction,stickerFile,ReactionPicker}=require('./reactions.cjs');
const reactions=new ReactionPicker();
let quota;
const {ApiChat}=require('./api.cjs');
const {clockReply}=require('./clock.cjs');
const {createReader,runningGames,summary,validateRoot}=require('./reader.cjs');
const {transcribe}=require('./dictation.cjs');
const {dialog}=require('electron');
let chosenFolder;
let dictating=false,decoder;
function endVoice(){
  dictating=false;
  decoder?.abort();
  decoder=null;
}
const {randomUUID}=require('node:crypto');
const {pathToFileURL}=require('node:url');

const productName='Gembody';
app.setName(productName);
if(process.platform==='win32')app.setAppUserModelId('com.eggist.gamebuddy');
// Keep the original data path for DPAPI keys, chat history, position and the single-instance lock.
const home = path.join(app.getPath('appData'),'GameBuddy');
app.setPath('userData',home);
const position = path.join(home,'position.json');
let pet, panel, chat, tray, drag;
let api,library,wide=false,sessionId=randomUUID(),round,service;
let projects,link,projectChat,projectTimer;
let avatar;
let expanded=false, pinned=false, busy=false, capturing=false, preview=false;
const {Attachments}=require('./attachments.cjs');
const shots=new Attachments();
let mood='idle',ready=false,picking=false,models=[];
let completionTimer;
const hotkeys = {};
const tell = (win,kind,data)=>win.webContents.send('update',{kind,data});

function makeWindow(name,options) {
  const win = new BrowserWindow({
    show:false,frame:false,transparent:true,resizable:false,skipTaskbar:true,hasShadow:false,
    maximizable:false,fullscreenable:false,minimizable:false,backgroundColor:'#00000000',
    webPreferences:{preload:path.join(__dirname,'bridge.cjs'),contextIsolation:true,sandbox:true,
      nodeIntegration:false,spellcheck:false}, ...options
  });
  win.setAlwaysOnTop(true,'screen-saver');
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  const widgetURL=pathToFileURL(path.join(__dirname,'widget.html')).href;
  win.webContents.on('will-frame-navigate',(e,details)=>{
    const info=details?.url?details:e;
    if(info.url!==widgetURL || info.isMainFrame) e.preventDefault();
  });
  win.webContents.on('render-process-gone',()=>app.quit());
  win.webContents.on('before-input-event',(event,input)=>{
    if (input.control && ['r','R'].includes(input.key) || input.key==='F5') event.preventDefault();
  });
  win.on('close',event=>{
    if (!app.isQuitting) {
      event.preventDefault();
      if (name==='panel') hide(); else app.quit();
    }
  });
  return win;
}
function place({center=false}={}) {
  // Only center on entry or a display change. Normal chat updates must respect native drags.
  if (wide && !center) return;
  const rect = pet.getBounds();
  const area = screen.getDisplayMatching(rect).workArea;
  panel.setBounds(wide?centerBounds(area):panelBounds(rect,area,expanded||preview,!!shots.items.length,picking));
}
function setMood(value) {
  clearTimeout(completionTimer);
  mood=value;
  tell(pet,'mood',value);
  tray?.setToolTip(productName+' · '+({idle:'游戏伴侣',listening:'正在倾听',reasoning:'正在思考',webSearch:'正在查资料',
    mcpToolCall:'正在调用工具',completed:'有新回复',ASK:'需要查看'}[value]));
  if(value==='completed' && panel.isVisible()){
    completionTimer=setTimeout(()=>setMood('idle'),2200);
  }
}
function syncPetSkin(){
  tell(pet,'skin',library.settings.provider==='deepseek'?'deepseek':'openai');
}
function show() {
  if (!ready || capturing) return;
  headwear?.refreshOnOpen();
  if (!pet.isVisible()) pet.showInactive();
  place();
  panel.show();
  panel.focus();
  if (!busy) setMood('idle');
  tell(panel,'focus');
  if(link&&!busy&&!link.loading)void syncProject();
}
function hide() {
  if (!panel.isVisible()) return;
  endVoice();
  panel.hide();
  if(!busy)setMood('idle');
  if(wide){wide=false;tell(panel,'wide',false);}
  preview=picking=false;
  tell(panel,'hidden');
}
function toggle() {
  if (!ready || capturing) return;
  if (panel.isVisible()) hide(); else show();
}
function moveTo(point,area) {
  pet.setBounds(keepPet(point,area));
  if (panel.isVisible()) place();
}
function defaultPosition() {
  const area=screen.getPrimaryDisplay().workArea;
  return {x:area.x+area.width-122,y:area.y+area.height-174};
}
function restore() {
  let p=defaultPosition();
  try {
    const saved=JSON.parse(fs.readFileSync(position,'utf8'));
    if (Number.isSafeInteger(saved.x) && Number.isSafeInteger(saved.y)) p=saved;
  } catch {}
  moveTo(p,screen.getDisplayNearestPoint(p).workArea);
}
function menu() {
  const toggleKey=hotkeys.toggle?'    Ctrl+Alt+Q':'';
  const snapKey=hotkeys.capture?'    Ctrl+Alt+S':'';
  return Menu.buildFromTemplate([
    {label:productName+'  ·  游戏伴侣',enabled:false},
    {label:'查看对话'+toggleKey,click:show},
    {label:'截取所在屏幕'+snapKey,enabled:!busy && !capturing,click:capture},
    {type:'separator'},
    {label:pet.isVisible()?'隐藏桌宠':'显示桌宠',click:()=>{
      if (pet.isVisible()) { hide();pet.hide(); } else pet.showInactive();
    }},
    {label:'回到主屏幕',click:()=>{moveTo(defaultPosition(),screen.getPrimaryDisplay().workArea);pet.showInactive();}},
    {type:'separator'},{label:'退出 '+productName,click:()=>app.quit()}
  ]);
}
function refreshShots(){
  tell(panel,'shots',shots.items);
  place();
}
async function capture() {
  if (capturing || busy || !ready || preview || dictating) return;
  capturing=true;
  const display=screen.getDisplayMatching(pet.getBounds());
  pet.setOpacity(0);
  panel.setOpacity(0);
  tell(panel,'capturing',true);
  try {
    await new Promise(resolve=>setTimeout(resolve,130));
    const {width,height}=display.size;
    const factor=Math.min(display.scaleFactor,(library.settings.detail?2560:1536)/Math.max(width,height));
    const sources=await desktopCapturer.getSources({types:['screen'],thumbnailSize:{
      width:Math.round(width*factor),height:Math.round(height*factor)
    }});
    const match=sources.find(s=>s.display_id===String(display.id)) ||
      (sources.length===1 && screen.getAllDisplays().length===1 ? sources[0] : null);
    if (!match || match.thumbnail.isEmpty()) throw Error('没有取得游戏画面，请尝试无边框窗口模式。');
    try{
      shots.append('data:image/jpeg;base64,'+match.thumbnail.toJPEG(92).toString('base64'));
      refreshShots();
    }catch(err){tell(panel,'notice',err.message);}
  } catch (err) {
    tell(panel,'notice','截图失败。请切换到窗口或无边框模式后重试。');
  } finally {
    capturing=false;
    if (!app.isQuitting) {
      pet.setOpacity(1); panel.setOpacity(1);
      tell(panel,'capturing',false);
      show();
    }
  }
}
function onReply(event) {
  if (app.isQuitting) return;
  if(event.kind==='text'||event.kind==='done'){
    const {text,mood}=parseReaction(event.text,event.kind==='text');
    event.text=text;
    if(mood&&event.kind==='done'){
      const sticker=reactions.choose(mood,round?.question);
      event.sticker=sticker;
      event.stickerFile=stickerFile(sticker);
    }
  }
  if(event.kind==='activity'){
    if(busy){setMood(event.state);tell(panel,'activity',event.state);}
    return;
  }
  if (event.kind==='done') shots.previous=[];
  if (['done','error','stopped'].includes(event.kind)) {
    const {provider}=library.settings;
    if(provider==='codex'&&!event.local){
      void quota.end().then(value=>{
        if(!app.isQuitting&&!panel.isDestroyed())tell(panel,'quota',value);
      });
    }
    if(!event.local)event.model=provider==='codex'?service.model?.id||event.model:library.settings[provider].model;
    if(round && event.kind==='done'){
      const answer=String(event.text||'').replace(/data:(?:image|audio|video)\/[^\s)]+/gi,'[媒体]').slice(0,48000);
      if(!event.local)event.pictures=pictureOptions(round,answer);
      liveTurns=[...liveTurns,{question:round.question,answer,screenshot:round.screenshot}].slice(-60);
      if(link){
        link.title ||= round.question.slice(0,60)||'截图提问';
        link.lastAnswer=answer;
        link.confirmed=true;
        projectStatus();
      }else try{
        library.record(sessionId,{...round,answer,sticker:event.sticker,model:event.model,usage:event.usage,mediaCount:event.media?.length||0},memoryPin);
        if(library.settings.history)tell(panel,'saved',library.list()[0]);
        tell(panel,'entries',archiveList());
      }catch{tell(panel,'notice','本轮未能加密保存，仍可在当前对话查看。');}
    }
    if(link&&event.kind==='error'){
      link.confirmed=false;
      projectStatus('上轮失败，请刷新核对连接。');
    }
    round=null;
    busy=false;
    setMood(event.kind==='done'?'completed':event.kind==='error'?'ASK':'idle');
  }
  tell(panel,'reply',event);
}
function send(text) {
  const target=library.settings.provider==='codex'?library.settings.project?.id:undefined;
  if(target!==link?.id)return tell(panel,'notice','发送目标与设置不一致，请重新连接项目。');
  if(link?.blocked)return tell(panel,'notice','请先刷新 Codex 项目或选择一条会话。');
  if(reportChat)return tell(panel,'notice','请等待报告整理结束或先取消整理。');
  if (busy || capturing || preview || picking || dictating || typeof text!=='string' || text.length>16000 || (!text.trim()&&!shots.items.length)) return;
  const images=shots.take();
  expanded=true;
  busy=true;
  tell(panel,'sent',{text:text.trim(),images});
  if (!pinned && !wide) hide(); else place();
  setMood('reasoning');
  const settings=library.settings;
  const provider=settings.provider;
  round={question:text.trim(),screenshot:!!images.length,imageCount:images.length,provider};
  if(link){
    const state=link;
    state.revision++;state.loading=false;
    // A separate transport keeps thread/list fresh even after editing the thread in Codex.
    projectChat?.reset();
    service=projectChat=new Chat(chat.cwd,onReply);
    service.webSearch=settings.webSearch;
    service.preferred=settings.codexModel;
    quota.begin();
    void service.send(text.trim(),images,null,null,{
      id:state.id,threadId:state.threadId,reader:settings.reader,
      bound:id=>{
        if(state!==link)throw Error('项目已切换，本次未发送。');
        state.threadId=id;
        rememberThread();
        projectStatus();
      }
    });
    return;
  }
  const local=clockReply(text,images.length);
  if(local){onReply(local);return;}
  service=provider==='codex'?chat:api;
  if(service===chat){
    quota.begin();
    chat.preferred=settings.codexModel;
    chat.webSearch=!!settings.webSearch;
    chat.autoPictures=settings.autoPictures;
    chat.reader=memories.withSearch(settings.reader?createReader(settings.gameFolder):null,text,memoryPin);
    void chat.send(text.trim(),images,(query,context)=>memories.recall(query,context,'codex',memoryPin,liveTurns.at(-1)),()=>transcript(liveTurns));
  }else void api.send(text.trim(),images,{provider,...settings[provider],autoPictures:settings.autoPictures,memory:memories.recall(text,'',connectionKey(),memoryPin,liveTurns.at(-1))});
}
function pictureOptions(turn,answer){
  if(!library.settings.autoPictures||!allowsPictures(turn.question))return;
  const guide=turn.provider==='codex'&&library.settings.webSearch?findGuide(turn.question,answer):undefined;
  return {auto:true,guide};
}
function archiveList(){
  return link?link.rows.filter(e=>e.id!==link.threadId):library.list().filter(e=>e.id!==sessionId);
}
function rememberThread(){
  try{library.store('codex-thread',{projectId:link.id,threadId:link.threadId});}
  catch{tell(panel,'notice','无法保存上次打开的项目会话。');}
}
function projectSnapshot(message=''){
  if(!link)return null;
  return {id:link.id,name:link.name,title:link.title,blocked:link.blocked,loading:link.loading,
    checkedAt:link.checkedAt,threadId:link.threadId,confirmed:link.confirmed,
    message:message||(link.blocked&&!link.loading?link.error:'')};
}
function projectStatus(message=''){
  tell(panel,'projectStatus',projectSnapshot(message));
}
function enterProject(restore){
  const project=library.settings.provider==='codex'&&library.settings.project;
  link=null;
  if(!project){projectStatus();return;}
  const saved=restore&&library.load('codex-thread',null);
  const threadId=restore?(saved?.projectId===project.id?saved.threadId:undefined):'';
  link={...project,threadId,rows:[],revision:0,blocked:true,loading:false};
  if(!restore)rememberThread();
  expanded=true;
  void syncProject();
}
async function syncProject(selected,force=false,poll=false){
  const state=link;
  if(!state||busy)return;
  const revision=++state.revision;
  const valid=()=>!app.isQuitting&&state===link&&revision===state.revision&&!busy;
  state.loading=true;
  if(!poll)projectStatus();
  try{
    const {project,rows}=await projects.inspect(state.id);
    if(!valid())return;
    state.name=project.name;
    state.rows=rows;
    const id=selected??state.threadId??rows[0]?.id??'';
    const stamp=rows.find(t=>t.id===id)?.updated;
    if(poll&&!state.blocked&&(!id||(stamp&&state.stamp===stamp))){
      state.checkedAt=Date.now();
      return;
    }
    const entry=id?await projects.history(state.id,id):null;
    if(!valid())return;
    const changed=id!==state.threadId;
    state.threadId=id;
    state.stamp=stamp;
    state.title=entry?.title||'';
    state.checkedAt=Date.now();
    state.error='';
    state.confirmed=!!entry?.turns.length;
    state.blocked=false;
    if(changed)rememberThread();
    const last=entry?.turns.at(-1);
    if(entry&&(changed||force||last?.answer!==state.lastAnswer||entry.turns.length!==liveTurns.length)){
      state.lastAnswer=last?.answer;
      liveTurns=entry.turns.map(({question,answer,screenshot})=>({question,answer,screenshot}));
      if(changed)shots.previous=[];
      if(entry.turns.length)tell(panel,'resume',{...viewEntry(entry),project:true,title:entry.title,background:selected===undefined&&!force});
      else tell(panel,'clear',{keepDraft:true});
    }
  }catch(error){
    if(!valid())return;
    state.blocked=true;
    state.checkedAt=null;
    state.error=error.message.slice(0,130);
  }finally{
    if(valid()){
      state.loading=false;
      tell(panel,'entries',archiveList());
      projectStatus(state.blocked?state.error:'');
    }
  }
}
function viewEntry(entry){
  return {id:entry.id,updated:entry.updated,turns:entry.turns.map(t=>({...t,stickerFile:stickerFile(t.sticker),pictures:pictureOptions(t,t.answer)}))};
}
function resume(entry){
  sessionId=entry.id;
  liveTurns=entry.turns.map(({question,answer,screenshot})=>({question,answer,screenshot}));
  memoryPin=entry.pin;
  if(library.settings.provider!=='codex')api.context=recentMessages(liveTurns,3);
  expanded=true;
  tell(panel,'resume',viewEntry(entry));
  tell(panel,'entries',archiveList());
  place();
}
function fresh(keepDraft=false,restoreProject=false){
  chat.reset();api.reset();
  projectChat?.reset();projectChat=null;
  sessionId=randomUUID();
  liveTurns=[];memoryPin=undefined;
  if(keepDraft)shots.previous=[];else shots.clear();
  expanded=preview=picking=false;
  tell(panel,'clear',{keepDraft});enterProject(restoreProject);
  tell(panel,'entries',archiveList());place();setMood('idle');
}
async function libraryAction(action,data){
  if(action==='connectionCheck'){
    if(!panel.isVisible()||!wide)throw Error('请先打开设置。');
    const id=data?.projectId;
    if(!id){
      await projects.signedIn();
      return {direct:true,active:library.settings.provider==='codex'&&!link,checkedAt:Date.now()};
    }
    if(id!==link?.id){
      const {project}=await projects.inspect(id);
      return {id:project.id,name:project.name,active:false,checkedAt:Date.now()};
    }
    if(busy)throw Error('本轮正在回复，请稍后检测。');
    const state=link;
    await syncProject();
    if(link!==state||state.loading||busy)throw Error('连接正在使用或切换，请稍后重新检测。');
    return {...projectSnapshot(),active:library.settings.provider==='codex'&&library.settings.project?.id===id};
  }
  if(action==='projects'){
    if(!panel.isVisible()||!wide)throw Error('请先打开完整窗口。');
    return projects.list();
  }
  if(action==='syncProject'){
    if(!link||busy||capturing||dictating||preview)throw Error('请先结束当前操作。');
    return syncProject(undefined,true);
  }
  if(action==='picture'){
    if(!data.manual&&!library.settings.autoPictures)return;
    return loadPicture(data.url);
  }
  if(action==='guide'){
    if(!library.settings.autoPictures||!library.settings.webSearch)return;
    return loadGuide(data);
  }
  if(action.startsWith('closet')){
    if(!wide||!panel.isVisible())throw Error('请打开完整窗口。');
    if(action==='closetRead')return {closet,designs,reader:library.settings.reader};
    if(action==='closetSave'){
      const next=validateCloset(data);
      library.store('wardrobe',next);
      closet=next;refreshHats();
      return true;
    }
    if(action==='closetExe'){
      const result=await dialog.showOpenDialog(panel,{title:'选择游戏主程序（只取文件名）',properties:['openFile','dontAddToRecent'],filters:[{name:'游戏程序',extensions:['exe']}]});
      return result.canceled?'':path.basename(result.filePaths[0]).replace(/\.exe$/i,'');
    }
    if(action==='closetDetect'){
      if(!library.settings.reader)throw Error('请先在设置中启用本机读取并保存。');
      const draft=validateCloset(data);
      const games=await runningGames(draft.rows);
      const match=selectGame(games,draft.rows);
      if(closet.auto)void headwear.check().catch(()=>{});
      return {game:match?.name,summary:summary(games)};
    }
    throw Error('不支持的头饰操作。');
  }
  if(action==='memoryClose'){importGeneration++;candidates=[];reportChat?.reset();return;}
  if(action.startsWith('memory')){
    if(link)throw Error('Codex 项目使用官方会话历史，请切回直连模式管理本地记忆。');
    if(!wide||!panel.isVisible())throw Error('请在完整窗口打开记忆库。');
    const provider=connectionKey();
    if(action==='memoryList')return {rows:memories.list(typeof data==='string'?data:''),provider,live:liveTurns.length,pin:memoryPin};
    if(action==='memoryCurrent'){
      if(!liveTurns.length)throw Error('当前还没有已完成的对话。');
      const prior=memories.rows.find(r=>r.id===memoryPin&&r.provider===provider);
      const text=conversation({turns:liveTurns});
      return {title:prior?.title||liveTurns[0].question.slice(0,70)||'截图提问',game:prior?.game,note:prior?.note,
        text:prior?prior.text+'\n\n'+text:text};
    }
    if(action==='memoryExtract')return condense(data.text);
    if(action==='memoryParse')return parseReport(data);
    if(action==='memorySummarize')return summarize(data);
    if(action==='memoryExport')return saveReport(data);
    if(action==='memoryRead')return memories.rows.find(r=>r.id===data);
    if(action==='memorySource'){
      const generation=++importGeneration;
      candidates=[];
      let rows;
      if(data==='local'){
        rows=library.entries.map(e=>({title:e.turns[0].question.slice(0,70)||'截图提问',text:conversation(e)}));
      }else if(data==='browser')rows=await importSources();
      else if(data==='file'){
        const picked=await dialog.showOpenDialog(panel,{title:'选择 ChatGPT 导出包或文字记录',properties:['openFile','dontAddToRecent'],
          filters:[{name:'聊天记录',extensions:['zip','json','md','txt']}]});
        if(picked.canceled)return [];
        rows=await importSources(picked.filePaths[0]);
      }else throw Error('请选择来源。');
      if(generation!==importGeneration)return [];
      candidates=rows;
      return rows.map((row,i)=>({i,title:row.title,size:row.text.length}));
    }
    if(action==='memoryPreview'&&Number.isInteger(data))return candidates[data];
    if(action==='memorySave'||action==='memoryDelete'){
      if(busy||capturing||dictating)throw Error('请等待本轮结束后再修改记忆。');
      if(action==='memorySave'&&data.provider!==provider)throw Error('连接已变化，请重新打开记忆库。');
      const previous=memories.rows.find(r=>r.id===data.id);
      // Saving to another service makes a copy so the original keeps its privacy settings.
      const copy=action==='memorySave'&&previous&&previous.provider!==provider;
      const id=memories.change(copy?{...data,id:undefined}:data,provider,action==='memoryDelete');
      candidates=[];importGeneration++;
      if(expanded||chat.thread||api.context.length||memoryPin||data.continue)fresh(true);
      if(id&&data.continue&&data.enabled===true)memoryPin=id;
      return memories.list();
    }
    throw Error('不支持的记忆操作。');
  }
  if(action==='voiceBegin'){
    if(busy||capturing||preview||picking||dictating||!panel.isVisible())throw Error('当前无法开始录音。');
    dictating=true;
    return true;
  }
  if(action==='voiceText'){
    if(!dictating||decoder||!panel.isVisible())throw Error('录音已取消。');
    const job=decoder=new AbortController();
    try{return await transcribe(data,job.signal,chat.client);}
    finally{if(decoder===job)decoder=null;}
  }
  if(action==='detect'){
    if(!library.settings.reader)throw Error('请先启用本机读取并保存设置。');
    return summary(await headwear.check().catch(()=>{throw Error('游戏检测不可用，请检查安装或稍后重试。');}));
  }
  if(action==='folder' && wide && panel.isVisible()){
    const result=await dialog.showOpenDialog(panel,{title:'选择常用游戏目录',properties:['openDirectory','dontAddToRecent']});
    if(result.canceled)return null;
    chosenFolder=await validateRoot(result.filePaths[0]);
    return chosenFolder;
  }
  if(action==='state')return {prefs:library.public(),entries:archiveList()};
  if(action==='catalog'){
    models=await chat.catalog();
    return models.map(({id,vision,rank})=>({id,vision,higher:rank>6001}));
  }
  if(action==='resume'){
    if(!wide||!panel.isVisible()||busy||capturing||preview||picking||dictating||reportChat)throw Error('请先结束当前操作。');
    if(link){
      if(!link.rows.some(e=>e.id===data))throw Error('请先刷新项目会话。');
      return syncProject(data,true);
    }
    const entry=library.entries.find(e=>e.id===data);
    if(!entry)throw Error('找不到这段对话。');
    if(!library.canResume(entry))return {...viewEntry(entry),readOnly:true};
    if(entry.id===sessionId)return;
    library.select(entry);
    chat.reset();api.reset();shots.previous=[];
    resume(entry);setMood('idle');
    return;
  }
  if(action==='read'){
    const entry=library.entries.find(e=>e.id===data);
    return entry&&viewEntry(entry);
  }
  if(action==='remove'){
    if(link)throw Error('请在 Codex 中管理项目对话。');
    const active=data===sessionId||data==='all';
    if(active&&(busy||capturing||dictating||reportChat))throw Error('请先结束当前操作。');
    library.remove(data);
    if(active)fresh(true);
    return archiveList();
  }
  if(action==='account'){
    const {account}=await chat.client.call('account/read',{refreshToken:false});
    const [catalog,snapshot]=await Promise.all([chat.catalog().catch(()=>[]),account?.type==='chatgpt'?quota.read(account):null]);
    return {type:account?.type||'',plan:account?.planType||'',weekly:quota.view(snapshot),
      email:account?.email?.replace(/^(.).*@/,'$1•••@')||'',
      models:catalog.map(m=>m.id)};
  }
  if (busy || capturing) throw Error('请先等待回复或截图完成。');
  if(action==='paste'){
    if(preview||!panel.isVisible())throw Error('请在输入框中粘贴图片。');
    shots.append(data);refreshShots();return true;
  }
  if(action==='pick'){
    const before=library.settings.provider;
    const {provider,id}=data;
    if(provider==='codex' && id){
      const model=models.find(m=>m.id===id);
      if(!model)throw Error('模型列表已更新，请重新选择。');
      if(shots.items.length && !model.vision)throw Error('此模型不支持图片。');
    }
    const prefs=library.pick(provider,id);
    if(before!==provider){syncPetSkin();fresh(true,true);}
    else chat.model=null;
    return prefs;
  }
  if(action==='save'||action==='forget'){
    const before=library.settings;
    let project;
    if(action==='save'&&data.provider==='codex'){
      project=null;
      if(data.projectMode){
        if(!data.projectId)throw Error('请选择一个 Codex 项目。');
        const {project:found}=await projects.inspect(data.projectId);
        if(busy||capturing||dictating||library.settings!==before)throw Error('操作状态已变化，请重新保存。');
        project={id:found.id,name:found.name};
      }
    }
    const selection=data?.gameFolder===''?'':chosenFolder && data?.gameFolder===chosenFolder?chosenFolder:undefined;
    const prefs=action==='save'?library.configure(data,selection,project):library.forget(data);
    chosenFolder=undefined;
    const old=before[prefs.provider],next=library.settings[prefs.provider];
    if(before.reader!==prefs.reader)refreshHats();
    if(before.provider!==prefs.provider)syncPetSkin();
    if(before.provider!==prefs.provider || before.project?.id!==prefs.project?.id || !!before.webSearch!==prefs.webSearch ||
      before.reader!==prefs.reader || before.gameFolder!==prefs.gameFolder ||
      (prefs.provider!=='codex' && (old.base!==next.base || old.model!==next.model || old.key!==next.key))) fresh(true,true);
    else if(before.autoPictures!==prefs.autoPictures)chat.reset();
    else if(before.codexModel!==prefs.codexModel)chat.model=null;
    return prefs;
  }
  throw Error('不支持的请求。');
}
function petAction(action,value) {
  const cursor=screen.getCursorScreenPoint();
  if (action==='icon' && !tray && typeof value==='string' && value.startsWith('data:image/png;')) {
    const icon=nativeImage.createFromDataURL(value);
    if (icon.isEmpty()) return;
    avatar=value;
    if (ready) tell(panel,'avatar',avatar);
    tray=new Tray(icon.resize({width:32,height:32}));
    tray.on('click',toggle);
    tray.on('right-click',()=>tray.popUpContextMenu(menu()));
    setMood(mood);
  }
  if (capturing || !ready) return;
  if (action==='menu') menu().popup({window:pet});
  if (action==='begin') drag={cursor,bounds:pet.getBounds(),moved:false};
  if (!drag || !['drag','end','cancel'].includes(action)) return;
  const dx=cursor.x-drag.cursor.x,dy=cursor.y-drag.cursor.y;
  if (Math.hypot(dx,dy)>4) drag.moved=true;
  if (drag.moved) moveTo({x:drag.bounds.x+dx,y:drag.bounds.y+dy},screen.getDisplayNearestPoint(cursor).workArea);
  if (action!=='drag') {
    const click=!drag.moved && action==='end';
    drag=null;
    if (click) toggle();
  }
}
function panelAction(action,value) {
  if(action==='voiceEnd')endVoice();
  if(action==='picking'){picking=!!value;place();}
  if(action==='composer' && !busy && panel.isVisible() && ['idle','listening','mcpToolCall'].includes(value)){
    if(value!=='idle'||mood==='listening'||mood==='mcpToolCall')setMood(value);
  }
  if(action==='wide' && !preview){wide=!!value;place({center:true});tell(panel,'wide',wide);}
  if (action==='hide') hide();
  if (action==='pin') { pinned=!pinned;tell(panel,'pin',pinned); }
  if (action==='capture') void capture();
  if (action==='send') send(value);
  if (action==='stop' && busy) void service.stop();
  if (action==='preview') { preview=!!value;place(); }
  if (action==='remove' && !busy && !capturing) { shots.remove(value);refreshShots(); }
  if (action==='restore' && !busy && !capturing && !shots.items.length) {
    shots.restore();refreshShots();
  }
  if (action==='new' && !busy && !capturing) {
    fresh();
  }
  if (action==='link' && typeof value==='string' && /^https?:\/\//i.test(value) && value.length<4096) {
    shell.openExternal(value).catch(()=>tell(panel,'notice','无法打开链接。'));
  }
}
async function start() {
  Menu.setApplicationMenu(null);
  const panelURL=pathToFileURL(path.join(__dirname,'panel.html')).href;
  const canRecord=(wc,permission)=>dictating && !decoder && permission==='media' &&
    panel?.isVisible() && wc===panel.webContents && wc.getURL()===panelURL;
  session.defaultSession.setPermissionRequestHandler((wc,permission,cb,d)=>{
    cb(!!(canRecord(wc,permission) && d.isMainFrame && d.mediaTypes?.length===1 && d.mediaTypes[0]==='audio'));
  });
  session.defaultSession.setPermissionCheckHandler((wc,permission,origin,d)=>
    !!(canRecord(wc,permission) && d.mediaType==='audio' && d.isMainFrame!==false));
  const cwd=path.join(home,'session');
  fs.mkdirSync(cwd,{recursive:true});
  chat=new Chat(cwd,onReply);
  projects=new Projects(chat.client);
  api=new ApiChat(onReply);
  library=new Library(home,safeStorage);
  memories=new Memories(library);
  quota=new Quota(chat.client,library);
  pet=makeWindow('pet',{...petSize,focusable:false});
  panel=makeWindow('panel',{width:366,height:164});
  restore();
  panel.on('blur',()=>{if (!pinned && !capturing && !wide) hide();});
  ipcMain.handle('library',async(e,action,data)=>{
    if(e.sender!==panel.webContents||e.senderFrame!==panel.webContents.mainFrame)return {error:'不可用'};
    try{return {value:await libraryAction(action,data)};}
    catch(err){return {error:err.message.slice(0,160)};}
  });
  ipcMain.on('action',(e,action,value)=>{
    if(e.senderFrame!==e.sender.mainFrame)return;
    if (e.sender===pet.webContents) petAction(action,value);
    if (e.sender===panel.webContents) panelAction(action,value);
  });
  await Promise.all([pet.loadFile(path.join(__dirname,'pet.html')),panel.loadFile(path.join(__dirname,'panel.html'))]);
  ready=true;
  enterProject(true);
  projectTimer=setInterval(()=>{
    if(link&&!link.loading&&panel.isVisible()&&!busy&&!preview&&!dictating&&!capturing&&!picking)
      void syncProject(undefined,false,true);
  },15000);
  const latest=library.latest();
  if(latest)resume(latest);
  headwear=new Headwear(runningGames,hat=>{if(!app.isQuitting&&!pet.isDestroyed())tell(pet,'headwear',hat);});
  closet=loadCloset(library);
  refreshHats();
  syncPetSkin();
  if (avatar) tell(panel,'avatar',avatar);
  hotkeys.toggle=globalShortcut.register('Control+Alt+Q',toggle);
  hotkeys.capture=globalShortcut.register('Control+Alt+S',capture);
  tell(panel,'keys',hotkeys);
  pet.showInactive();
  for (const event of ['display-removed','display-metrics-changed']) screen.on(event,()=>{
    const rect=pet.getBounds();
    moveTo(rect,screen.getDisplayMatching(rect).workArea);
    if (wide) place({center:true});
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance',show);
  app.on('before-quit',()=>{
    app.isQuitting=true;
    clearInterval(projectTimer);
    headwear?.stop();
    reportChat?.reset();
    endVoice();
    clearTimeout(completionTimer);
    globalShortcut.unregisterAll();
    chat?.reset();
    projectChat?.reset();
    api?.reset();
    if (pet && !pet.isDestroyed()) {
      try {fs.writeFileSync(position,JSON.stringify(pet.getBounds()));} catch {}
    }
    tray?.destroy();
  });
  app.whenReady().then(start).catch(error=>{console.error(error);app.quit();});
}
