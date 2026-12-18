'use strict';
const $ = id=>document.getElementById(id);
const {act,listen}=window.buddy;
const promptBox=$('prompt'), historyBox=$('history'), viewer=$('viewer');
const idleStatus=$('status').textContent;
const activityLabels={reasoning:'思考中…',webSearch:'查资料中…',mcpToolCall:'调用工具中…'};
let activity='reasoning',composing=false,lastComposerState;
function updateComposerState(force=false){
  let state='idle';
  if(!busy&&!viewer.open){
    const reading=document.body.classList.contains('reading');
    if(!reading && (voicing||composing||promptBox.value.trim()))state='listening';
    else if(document.querySelector((reading?'#archive:not([hidden])':'#history:not([hidden])')+' .snippet iframe'))state='mcpToolCall';
  }
  if(force||state!==lastComposerState)act('composer',state);
  lastComposerState=state;
}
let busy=false, capturing=false, noticeTimer, current, renderTimer, projectBlocked=false;
let importing=0,pasteQueue=Promise.resolve(),switching=false,voicing=false;
const make=(tag,cls,text='')=>{
  const e=document.createElement(tag);
  e.className=cls;
  e.textContent=text;
  return e;
};
function notice(text) {
  clearTimeout(noticeTimer);
  $('notice').textContent=text;
  $('notice').hidden=false;
  noticeTimer=setTimeout(()=>$('notice').hidden=true,3600);
}
function controls() {
  const locked=busy||capturing||!!importing||switching||voicing;
  $('send').disabled=locked||projectBlocked||(!promptBox.value.trim() && $('attachment').hidden);
  $('send').hidden=busy;
  $('stop').hidden=!busy;
  $('capture').disabled=locked;
  $('mic').disabled=locked;
  $('mic').hidden=busy;
  document.querySelectorAll('.removeShot').forEach(b=>b.disabled=locked);
  $('new').disabled=locked;
  $('picker').hidden=busy;
  $('pickModel').disabled=locked||!$('pickModel').dataset.ready;
  $('status').textContent=busy?activityLabels[activity]:idleStatus;
  updateComposerState();
  document.body.classList.toggle('busy',busy);
  promptBox.style.height='';
  if (!historyBox.hidden) promptBox.style.height=Math.min(promptBox.scrollHeight,88)+'px';
}
function setShots(items) {
  const strip=$('attachment'),added=items.length>strip.childElementCount;
  strip.hidden=!items.length;
  strip.replaceChildren(...items.map(({id,url},i)=>{
    const item=make('div','shot'),zoom=make('button','zoom'),img=make('img','');
    item.setAttribute('role','listitem');
    img.src=url;img.alt='待发送图片 '+(i+1);
    zoom.title='放大查看图片 '+(i+1);
    zoom.onclick=()=>preview(url);zoom.append(img);
    const remove=make('button','removeShot');
    remove.title='移除图片 '+(i+1);
    remove.setAttribute('aria-label',remove.title);
    remove.append($('removeIcon').content.cloneNode(true));
    remove.onclick=()=>{act('remove',id);promptBox.focus();};
    item.append(zoom,remove);
    return item;
  }));
  if(added)strip.scrollLeft=strip.scrollWidth;
  controls();
}
$('attachment').onwheel=e=>{
  if(!e.deltaX && e.currentTarget.scrollWidth>e.currentTarget.clientWidth){
    e.preventDefault();e.currentTarget.scrollLeft+=e.deltaY;
  }
};
async function pasteImage(file){
  if(file.size>48*1024*1024)throw Error('单张图片过大，请先缩小后再粘贴。');
  const bitmap=await createImageBitmap(file).catch(()=>null);
  if(!bitmap)throw Error('无法读取粘贴的图片，请尝试 PNG 或 JPEG。');
  try{
    const scale=Math.min(1,(prefs?.detail?2560:1536)/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    await request('paste',canvas.toDataURL('image/jpeg',.92));
  }finally{bitmap.close();}
}
document.addEventListener('paste',event=>{
  if(viewer.open||document.body.classList.contains('reading')||event.target.closest?.('#rail'))return;
  const files=Array.from(event.clipboardData?.files||[]).filter(f=>f.type.startsWith('image/'));
  if(!files.length)return;
  event.preventDefault();
  if(busy||capturing||switching||voicing)return notice('请稍后再粘贴图片。');
  promptBox.focus();
  for(const file of files){
    if(importing+$('attachment').childElementCount>=10){notice('每轮最多添加 10 张图片。');break;}
    importing++;
    pasteQueue=pasteQueue.then(()=>pasteImage(file)).catch(e=>notice(e.message))
      .finally(()=>{importing--;controls();});
  }
  controls();
});
function preview(url,pixel=false,overlay) {
  const img=viewer.querySelector('img');
  const frame=img.parentElement;
  frame.querySelector('.mapOverlay')?.remove();
  if(overlay)frame.append(overlay.cloneNode(true));
  img.className=pixel?'pixelItem':'';
  img.src=url;
  img.onclick=()=>img.classList.toggle('large');
  act('preview',true);
  viewer.showModal();
  updateComposerState();
}
viewer.onclose=()=>{
  viewer.querySelector('img').removeAttribute('src');
  viewer.querySelector('.mapOverlay')?.remove();
  act('preview',false);
  updateComposerState();
};
function copyButton(text,short=false) {
  const button=make('button','','');
  button.title=short?'复制代码':'复制回复';
  button.append($('copyIcon').content.cloneNode(true));
  if (!short) button.append('复制');
  button.onclick=async()=>{
    try {await navigator.clipboard.writeText(text);notice('已复制');}
    catch {notice('复制失败，请选中文字后按 Ctrl+C');}
  };
  return button;
}
function markdown(target,text,photos,streaming=false) {
  try {
    const images=[];
    const renderer=new marked.Renderer();
    renderer.image=({href,text})=>'<span data-picture="'+(images.push({url:href,alt:text})-1)+'"></span>';
    renderer.html=({text})=>{
      // Extract only the image URL. Never insert model HTML in the chat document.
      const tags=[...text.matchAll(/<img\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/gi)];
      if(tags.length)return tags.filter(m=>/^(https:\/\/|data:image\/)/i.test(m[1])).map(m=>renderer.image({href:m[1],text:''})).join('');
      return '';
    };
    const html=marked.parse(text,{gfm:true,breaks:true,renderer});
    const fragment=DOMPurify.sanitize(html,{
      ALLOWED_TAGS:['p','br','b','i','strong','em','del','s','hr','blockquote','h1','h2','h3','h4','h5','h6',
        'a','ul','ol','li','pre','code','table','thead','tbody','tr','th','td','kbd','sub','sup'],
      ADD_TAGS:['span'],ALLOWED_ATTR:['href','start','class','data-picture'],ALLOW_DATA_ATTR:false,RETURN_DOM_FRAGMENT:true
    });
    fragment.querySelectorAll('a').forEach(a=>{
      const url=a.getAttribute('href')||'';
      a.removeAttribute('href');
      if (/^https?:\/\//i.test(url)) {
        a.href=url;a.title=url;
        a.onclick=event=>{event.preventDefault();act('link',url);};
      }
    });
    fragment.querySelectorAll('table').forEach(table=>{
      const scroll=make('div','scroll');
      table.replaceWith(scroll);scroll.append(table);
    });
    fragment.querySelectorAll('[data-picture]').forEach(s=>s.replaceWith(mediaView(images[Number(s.dataset.picture)])));
    const drawn=new Set();
    fragment.querySelectorAll('pre').forEach(pre=>{
      const overlay=pre.querySelector('code.language-gb-overlay');
      if(!overlay)return decorateCode(pre);
      if(streaming)pre.replaceWith(make('small','waiting','正在定位截图…'));
      else pre.replaceWith(photoOverlay(overlay.textContent,photos,drawn));
    });
    target.replaceChildren(fragment);
  } catch { target.textContent=text; }
}
function startRound({text,images}) {
  if(document.body.classList.contains('wide'))openPage('chat');
  busy=true;composing=false;activity='reasoning';
  historyBox.hidden=false;
  $('new').hidden=false;
  $('notice').hidden=true;
  if (current) {
    current.retry?.remove();
  }
  const q=make('div','question');
  if(text)q.append(make('div','questionText',text));
  if (images.length) {
    const group=make('div',images.length>1?'gallery':'');
    group.dataset.photos='';
    images.forEach((url,i)=>{
      const img=make('img','');
      img.alt='本轮图片 '+(i+1);img.src=url;
      img.onclick=()=>preview(url);
      group.append(img);
    });
    q.prepend(group);
    let count=images.length;
    for(const older of [...historyBox.querySelectorAll('[data-photos]')].reverse()){
      count+=older.childElementCount;
      if(count>12){
        const answer=older.parentElement.nextElementSibling?.nextElementSibling;
        answer?.querySelectorAll('.mapCard').forEach(card=>card.replaceWith(make('small','waiting','[此前标注已释放]')));
        older.replaceWith(make('small','','[此前图片已释放] '));
      }
    }
  }
  const byline=make('div','byline','Gembody');
  byline.prepend($('messageIcon').content.cloneNode(true));
  const body=make('div','answer waiting','正在思考…'),tools=make('div','tools');
  historyBox.append(q,byline,body,tools);
  current={body,tools,text,reply:'',byline,photos:q.querySelector('[data-photos]')};
  promptBox.value='';
  setShots([]);
  historyBox.scrollTop=historyBox.scrollHeight;
}
function appendSticker(body,{sticker,stickerFile}){
  if(!sticker||!stickerFile||!/^[a-z0-9-]+\.(webp|png|jpg)$/.test(stickerFile))return;
  const image=make('img','reaction');
  image.alt=image.title=sticker;
  image.onclick=()=>preview(image.src);
  image.src='stickers/'+stickerFile;
  body.append(image);
}
function updateReply({kind,text,media,usage,model,sticker,stickerFile,pictures,restored}) {
  if (!current || !busy) return;
  const round=current;
  if (kind==='reconnected') {
    round.byline.append(restored?'  ·  已重连，带入近期对话':'  ·  已重新连接，前文未带入');
    return;
  }
  if (kind==='text' || kind==='done') round.reply=text;
  const paint=()=>{
    const follow=historyBox.scrollHeight-historyBox.scrollTop-historyBox.clientHeight<64;
    round.body.classList.remove('waiting');
    markdown(round.body,round.reply,round.photos,kind==='text');
    if (follow) historyBox.scrollTop=historyBox.scrollHeight;
    renderTimer=null;
  };
  if (kind==='text') {
    if (!renderTimer) renderTimer=setTimeout(paint,80);
    return;
  }
  clearTimeout(renderTimer);
  paint();
  busy=false;
  if(kind==='done'){
    const follow=historyBox.scrollHeight-historyBox.scrollTop-historyBox.clientHeight<64;
    for(const item of media||[]) round.body.append(mediaView(item));
    activatePictures(round.body,pictures);
    appendSticker(round.body,{sticker,stickerFile});
    if(follow)historyBox.scrollTop=historyBox.scrollHeight;
  }
  if (round.reply) round.tools.append(copyButton(round.reply));
  if(kind==='done')showUsage(round.tools,model,usage);
  if (kind!=='done') {
    const message=kind==='error'?text:'已停止生成';
    round.tools.before(make('div','problem',message));
    round.retry=make('button','','重新提问');
    round.retry.onclick=()=>{
      if (busy || capturing) return;
      if (promptBox.value || !$('attachment').hidden) return notice('请先处理当前草稿。');
      promptBox.value=round.text;
      act('restore');
      controls();
      promptBox.focus();
    };
    round.tools.append(round.retry);
  }
  controls();
  if (!document.hasFocus()) round.byline.scrollIntoView({block:'start'});
}
listen((kind,data)=>{
  if(['wide','entries','avatar','shots'].includes(kind))studioEvent(kind,data);
  switch(kind) {
    case 'projectStatus': updateProjectStatus(data);break;
    case 'activity':
      if(busy && Object.hasOwn(activityLabels,data)){
        activity=data;
        $('status').textContent=activityLabels[data];
        if(current?.body.classList.contains('waiting'))current.body.textContent=activityLabels[data];
      }
      break;
    case 'avatar':
      $('avatar').src=data;
      $('avatar').hidden=false;
      break;
    case 'saved': sessionTools(data);break;
    case 'resume': resumeConversation(data);break;
    case 'sent': startRound(data); break;
    case 'reply': updateReply(data); break;
    case 'quota': showWeekly(data); break;
    case 'shots': setShots(data);break;
    case 'capturing': capturing=data;controls();break;
    case 'notice': notice(data);break;
    case 'focus':
      updateComposerState(true);
      if (current && !busy) current.byline.scrollIntoView({block:'start'});
      if(!current&&!historyBox.hidden)historyBox.scrollTop=historyBox.scrollHeight;
      if(!document.body.classList.contains('reading'))promptBox.focus({preventScroll:true});break;
    case 'hidden':
      composing=false;
      if (viewer.open) viewer.close();
      document.querySelectorAll('.snippet:has(iframe) .run').forEach(button=>button.click());
      document.querySelectorAll('video,audio').forEach(player=>player.pause());
      break;
    case 'keys':
      if (data.capture) $('capture').title+=' (Ctrl+Alt+S)';
      if (data.toggle) $('close').title='收起 (Esc / Ctrl+Alt+Q)';
      break;
    case 'pin':
      $('pin').setAttribute('aria-pressed',String(data));
      $('pin').title=data?'取消固定':'固定窗口，切回游戏时保留';
      break;
    case 'clear':
      $('sessionTools').hidden=true;
      $('sessionTools').replaceChildren();
      $('liveLabel').textContent='当前对话';
      $('live').removeAttribute('title');
      historyBox.replaceChildren();
      historyBox.hidden=$('new').hidden=true;
      current=null;
      if(!data?.keepDraft){promptBox.value='';setShots([]);}
      else controls();
      promptBox.focus();
      break;
  }
});
$('close').onclick=()=>act('hide');
$('capture').onclick=()=>act('capture');
$('back').onclick=()=>viewer.close();
$('send').onclick=()=>{if (!$('send').disabled) act('send',promptBox.value);};
$('stop').onclick=()=>act('stop');
$('pin').onclick=()=>act('pin');
$('new').onclick=()=>act('new');
promptBox.oninput=controls;
promptBox.oncompositionstart=()=>{composing=true;updateComposerState()};
promptBox.oncompositionend=()=>{composing=false;updateComposerState()};
promptBox.onkeydown=e=>{
  if (e.key==='Enter' && !e.shiftKey && !e.isComposing && e.keyCode!==229) {
    e.preventDefault();
    if (!e.repeat && !busy) $('send').click();
  }
};
document.addEventListener('keydown',e=>{
  if (e.key==='Escape' && !document.querySelector('dialog[open]') && !e.isComposing) {
    if(document.body.classList.contains('wide'))act('wide',false);else act('hide');
  }
});
document.querySelectorAll('button[title]').forEach(b=>b.setAttribute('aria-label',b.title));
