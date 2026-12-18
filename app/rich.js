'use strict';
function icon(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const use=document.createElementNS(svg.namespaceURI,'use');
  use.setAttribute('href','#i-'+name);svg.append(use);return svg;
}
function downloadLink(url,name){
  const link=make('a','download');
  link.download=name;
  link.href=url;
  link.title='保存 '+name;
  link.setAttribute('aria-label',link.title);
  link.append(icon('download'));
  return link;
}
function mediaView({url='',kind='image',alt=''}={}){
  const wrap=make('span','media');
  if(/^data:(audio|video)\/(mpeg|wav|ogg|mp4|webm);base64,/i.test(url)){
    const el=make(url.startsWith('data:audio/')?'audio':'video','');
    el.controls=true;el.src=url;el.preload='metadata';
    wrap.append(el);
    return wrap;
  }
  const local=/^data:image\/(png|jpeg|gif|webp);base64,/i.exec(url);
  let remote;
  if(!local) {
    try{remote=new URL(url);}catch{}
    if(!remote || remote.protocol!=='https:' || remote.username || remote.password){
      wrap.textContent=alt?'图片不可用 · '+alt:'图片地址不可用';return wrap;
    }
  }
  if(local){
    const img=make('img','');
    img.alt=alt||'回复图片';img.src=url;
    img.onclick=()=>preview(url);
    img.onerror=()=>wrap.replaceChildren(make('small','','图片加载失败'));
    wrap.append(img,downloadLink(url,'GameBuddy.'+local[1]));
  }else{
    const button=make('button','loadPicture','加载图片 · '+remote.hostname);
    button.title=alt||remote.hostname;
    wrap.dataset.remote=remote.href;
    wrap.dataset.alt=alt;
    button.onclick=()=>enqueuePicture(wrap,true);
    wrap.append(button);
  }
  return wrap;
}

// Wait for the final answer and for the picture to be near the viewport. Never
// fetch partial URLs during streaming or load an entire archive at once.
const pictureQueue=[];
let activePictures=0;
function enqueuePicture(slot,manual=false){
  if(slot.dataset.loading)return;
  slot.dataset.loading='1';
  slot.replaceChildren(make('small','waiting','正在加载图片…'));
  pictureQueue.push({slot,manual});
  drainPictures();
}
function drainPictures(){
  while(activePictures<3&&pictureQueue.length){
    const {slot,manual}=pictureQueue.shift();
    if(!slot.isConnected)continue;
    activePictures++;
    displayPicture(slot,manual).finally(()=>{activePictures--;drainPictures();});
  }
}
async function displayPicture(slot,manual){
  try{
    const {remote,alt}=slot.dataset;
    const item=slot.guide?await request('guide',slot.guide):
      {url:await request('picture',{url:remote,manual}),source:remote,alt};
    if(!item?.url)throw Error('no image');
    const img=make('img','');
    img.alt=item.alt||'回复图片';img.title='点击放大';
    img.src=item.url;
    await img.decode();
    if(!slot.isConnected)return;
    const scroll=slot.closest('#history,#archive');
    const follow=scroll&&scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<48;
    const largest=Math.max(img.naturalWidth,img.naturalHeight);
    const pixel=largest<=96;
    img.onclick=()=>preview(item.url,pixel);
    slot.className='guidePicture';
    if(pixel){
      slot.classList.add('pixelItem');
      img.style.width=img.naturalWidth*Math.max(1,Math.min(5,Math.floor(120/largest)))+'px';
    }
    const source=make('button','plain',new URL(item.source).hostname);
    source.onclick=()=>act('link',item.source);
    slot.replaceChildren(img,source);
    if(follow)scroll.scrollTop=scroll.scrollHeight;
  }catch{
    if(slot.guide){slot.remove();return;}
    const retry=make('button','loadPicture','重新加载图片');
    retry.onclick=()=>enqueuePicture(slot,true);
    delete slot.dataset.loading;
    slot.replaceChildren(make('small','waiting',slot.dataset.alt||'图片暂不可用'),retry);
  }
}
function observePicture(slot){
  slot.replaceChildren(make('small','waiting','正在加载图片…'));
  const observer=new IntersectionObserver(entries=>{
    if(!slot.isConnected){observer.disconnect();return;}
    if(!entries.some(e=>e.isIntersecting))return;
    observer.disconnect();
    enqueuePicture(slot);
  },{rootMargin:'100px'});
  observer.observe(slot);
}
function activatePictures(target,options){
  if(!options?.auto)return;
  // A plain link to an image is common in search replies.
  for(const a of target.querySelectorAll('a[href]')){
    if(!/^https:/.test(a.href)||!/\.(png|jpe?g|gif|webp|avif)$/i.test(a.pathname)||a.querySelector('.media'))continue;
    if([...target.querySelectorAll('[data-remote]')].some(el=>el.dataset.remote===a.href))continue;
    a.replaceWith(mediaView({url:a.href,alt:a.textContent}));
  }
  const slots=target.querySelectorAll('.media[data-remote]');
  for(const slot of [...slots].slice(0,4)){
    const link=slot.closest('a');
    if(link)link.replaceWith(slot);
    observePicture(slot);
  }
  if(!options.guide||target.querySelector('.media,.gameDiagram,.mapCard'))return;
  const slot=make('span','media');
  slot.guide=options.guide;
  if(target.firstElementChild?.tagName==='P')target.firstElementChild.after(slot);
  else target.prepend(slot);
  observePicture(slot);
}
// Bind only to the original images in this turn. Never accept SVG or a URL from the reply.
function photoOverlay(source,photos,drawn){
  const invalid=()=>make('small','waiting','标记数据不完整，请重新标注。');
  if(source.length>16000)return invalid();
  let data;
  try{data=JSON.parse(source);}catch{return invalid();}
  const {image,lines}=data||{};
  const colors=['#ffda55','#4df3ea','#ff8ba7','#ac99ff','#94ef72'];
  const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=1000);
  if(!Number.isInteger(image)||image<1||!Array.isArray(lines)||!lines.length||lines.length>colors.length||
    !lines.every(l=>typeof l?.label==='string'&&Array.isArray(l.points)&&l.points.length>=2&&l.points.length<=48&&l.points.every(validPoint)))return invalid();
  const src=photos?.querySelectorAll('img')[image-1]?.src;
  if(!src)return make('small','waiting','图 '+image+' · 需要重新附上原截图才能标注。');
  if(drawn.has(image))return document.createTextNode('');
  drawn.add(image);
  const card=make('figure','mapCard'),stage=make('div','mapStage'),img=make('img','');
  const caption=make('figcaption',''),toggle=make('button','','看原图');
  const vector=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
  const svg=vector('svg');
  svg.classList.add('mapOverlay');
  svg.setAttribute('viewBox','0 0 1000 1000');
  svg.setAttribute('preserveAspectRatio','none');
  svg.setAttribute('aria-hidden','true');
  img.src=src;img.alt='图 '+image+' · 点击放大';
  img.onclick=()=>preview(src,false,stage.classList.contains('original')?null:svg);
  caption.append(make('span','','图 '+image));
  lines.forEach(({label,points},i)=>{
    for(const outline of [true,false]){
      const line=vector('polyline');
      line.setAttribute('points',points.map(p=>p.join(',')).join(' '));
      line.setAttribute('stroke',outline?'#000b':colors[i]);
      line.setAttribute('stroke-width',outline?'6':'3');
      line.setAttribute('vector-effect','non-scaling-stroke');
      svg.append(line);
    }
    const item=make('span','',label.trim().slice(0,32)||'标记 '+(i+1));
    const dot=make('i','','●');dot.style.color=colors[i];item.prepend(dot);
    caption.append(item);
  });
  toggle.onclick=()=>{toggle.textContent=stage.classList.toggle('original')?'显示标注':'看原图';};
  caption.append(toggle);stage.append(img,svg);card.append(stage,caption);
  return card;
}
// Only inert content. No scripts, links, styles or remote resources in diagrams.
function staticDiagram(source,lang){
  if(!['gb-diagram','html','htm','svg'].includes(lang)||source.length>16000)return;
  if(/<(?:script|iframe|object|button|input|form|select|embed|video|audio|canvas|style|link|meta)\b|\son\w+\s*=/i.test(source))return;
  const image=source.trim().match(/^<img\b[^>]*?\ssrc=["'](https:\/\/[^"']+)["'][^>]*>$/i);
  if(image)return mediaView({url:image[1]});
  if(lang!=='gb-diagram'&&!/<(?:svg|figure|table|ol|ul)\b/i.test(source))return;
  const content=DOMPurify.sanitize(source,{
    ALLOWED_TAGS:['figure','figcaption','div','span','p','strong','b','em','small','ol','ul','li','br',
      'table','thead','tbody','tr','td','th','svg','rect','line','polyline','polygon','circle','ellipse','path','g','text'],
    ALLOWED_ATTR:['viewBox','viewbox','x','y','x1','y1','x2','y2','cx','cy','r','rx','ry','d','width','height',
      'points','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','text-anchor','font-size','transform'],
    ALLOW_DATA_ATTR:false,ALLOW_ARIA_ATTR:false,RETURN_DOM_FRAGMENT:true
  });
  if(!content.children.length||content.querySelectorAll('*').length>220)return;
  for(const el of content.querySelectorAll('*')){
    for(const attr of [...el.attributes]){
      if(['fill','stroke'].includes(attr.name)&&!/^(?:#[\da-f]{3,8}|[a-z]+)$/i.test(attr.value))el.removeAttribute(attr.name);
      if(el.namespaceURI==='http://www.w3.org/1999/xhtml')el.removeAttribute(attr.name);
    }
  }
  const card=make('figure','gameDiagram');
  card.append(make('figcaption','','示意图'),content);
  return card;
}
function decorateCode(pre){
  const code=pre.querySelector('code');
  if(!code)return;
  const source=code.textContent;
  const lang=(code.className.match(/language-([\w+-]+)/)?.[1]||'text').toLowerCase();
  const diagram=staticDiagram(source,lang);
  if(diagram){
    if(lang==='gb-diagram'){pre.replaceWith(diagram);return;}
    const details=make('details','diagramSource');
    details.append(make('summary','','查看代码'));
    pre.replaceWith(diagram,details);details.append(pre);
  }
  const head=make('div','codeTools');
  const ext=({javascript:'js',python:'py',text:'txt'})[lang]||lang;
  const copy=copyButton(source,true);
  head.append(make('span','',lang),downloadLink('data:text/plain;charset=utf-8,'+encodeURIComponent(source),'snippet.'+ext),copy);
  const shell=make('div','snippet');
  pre.replaceWith(shell);shell.append(head,pre);
  if(['html','htm','svg','javascript','js'].includes(lang)){
    const run=make('button','run','预览');
    run.prepend(icon('player-play'));
    head.insertBefore(run,copy);
    run.onclick=()=>{
      const old=shell.querySelector('iframe');
      if(old){old.remove();pre.hidden=false;run.lastChild.textContent='预览';updateComposerState();return;}
      const frame=document.createElement('iframe');
      frame.setAttribute('sandbox','allow-scripts');
      frame.referrerPolicy='no-referrer';
      frame.title='离线交互预览';
      frame.onload=()=>frame.contentWindow.postMessage({source,lang},'*');
      frame.src='widget.html';
      pre.hidden=true;run.lastChild.textContent='代码';
      shell.append(frame);
      updateComposerState();
    };
  }
}
