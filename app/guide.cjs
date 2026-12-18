'use strict';

function allowsPictures(question){
  const q=question.replace(/(?:不要|不用|别|禁止)(?:使用)?(?:AI)?生成图片/gi,'');
  return !/(?:不要|别|不用|不必|无需|不想|禁止).{0,8}(?:图|加载|联网|搜索)|仅文字|只(?:用|要)文字|text only|no (?:pictures|images)/i.test(q);
}
function wikiUrl(raw,kind){
  try{
    if(!raw||raw.length>480)return;
    const url=new URL(raw);
    if(url.protocol!=='https:'||url.port||url.username||url.password||
      !/^[a-z0-9][a-z0-9-]{0,48}\.wiki\.gg$/i.test(url.hostname))return;
    const path=decodeURIComponent(url.pathname);
    if(!/^\/(?:[a-z-]{2,10}\/)?(?:wiki|images)\/[\p{L}\p{N} _.,'()!-]+$/u.test(path))return;
    if(kind==='article'&&(!path.includes('/wiki/')||url.search))return;
    if(kind==='image'&&(!path.startsWith('/images/')||!/\.(png|webp|jpe?g)$/i.test(path)||!/^(\?[0-9a-f]{4,16})?$/i.test(url.search)))return;
    url.hash='';
    return url;
  }catch{return;}
}
function findGuide(question,text){
  if(!allowsPictures(question))return;
  let article;
  for(const match of text.replace(/\x60{3}[\s\S]*?(?:\x60{3}|$)/g,'').matchAll(/(!?)\[([^\]\n]{0,110})\]\((https:\/\/[^\s)]+)\)/gi)){
    const [,image,label,href]=match;
    const url=wikiUrl(href,image?'image':'article');
    if(!url)continue;
    const ref={image:!!image,label:label||'游戏图鉴',url:url.href};
    if(image)return ref;
    article??=ref;
  }
  return article;
}
async function read(url,mime,limit,fetcher,signal){
  const response=await fetcher(url,{signal,redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
  const type=(response.headers.get('content-type')||'').split(';')[0].toLowerCase();
  if(!response.ok||!mime.test(type)||Number(response.headers.get('content-length'))>limit){
    await response.body?.cancel();
    throw Error('No preview');
  }
  let length=0;
  const chunks=[];
  for await(const chunk of response.body){
    length+=chunk.length;
    if(length>limit)throw Error('Preview too large');
    chunks.push(chunk);
  }
  return {type,data:Buffer.concat(chunks)};
}
async function loadGuide(ref,fetcher=fetch){
  const signal=AbortSignal.timeout(7500);
  let image=wikiUrl(ref.url,'image');
  if(!ref.image){
    const page=wikiUrl(ref.url,'article');
    if(!page)return;
    const {data}=await read(page,/^text\/html$/,2500000,fetcher,signal);
    const box=data.toString('utf8').match(/<(?:div|table)\b[^>]*class=["'][^"']*\binfobox\b[^"']*["'][^>]*>([\s\S]{0,16000})/i)?.[1];
    const src=box?.match(/<img\b[^>]*?\ssrc=["']([^"']+)["']/i)?.[1];
    if(!src)return;
    image=wikiUrl(new URL(src,page).href,'image');
    if(image?.origin!==page.origin)return;
    // Avoid showing generic badges, flags and navigation icons as the item.
    const filename=decodeURIComponent(image.pathname.split('/').pop()).replace(/\.[^.]+$/,'');
    const key=decodeURIComponent(page.pathname.split('/').pop());
    if(filename.toLowerCase()!==key.toLowerCase())return;
  }
  if(!image)return;
  const {type,data}=await read(image,/^image\/(?:png|jpeg|webp)$/,2048000,fetcher,signal);
  return {url:'data:'+type+';base64,'+data.toString('base64'),source:ref.url,alt:ref.label};
}
module.exports={allowsPictures,findGuide,loadGuide};
