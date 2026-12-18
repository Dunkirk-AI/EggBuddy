'use strict';
const MAX=12*1024*1024;
function mediaUrl(value) {
  if (typeof value!=='string'||!value||value.length>MAX*1.4) return '';
  if (/^https:\/\//i.test(value) && value.length<8192) return value;
  if (/^data:(?:image\/(?:png|webp|jpeg|gif)|audio\/(?:wav|mpeg|ogg|mp4)|video\/(?:mp4|webm));base64,[a-z0-9+/=\s]+$/i.test(value)) return value;
  const type=value.startsWith('iVBOR')?'png':value.startsWith('/9j/')?'jpeg':value.startsWith('R0lGOD')?'gif':value.startsWith('UklGR')?'webp':'';
  return type && /^[a-z0-9+/=\s]+$/i.test(value)?'data:image/'+type+';base64,'+value:'';
}
function collect(media,part) {
  if(!part||media.length>=8||part.type==='imageGeneration'||part.type==='image_generation_call')return;
  let value=part.image_url?.url || part.image_url || part.imageUrl || part.audioUrl || part.url || part.b64_json;
  if(part.data && /^(audio|video|image)\//.test(part.mimeType))value='data:'+part.mimeType+';base64,'+part.data;
  const url=mediaUrl(value);
  if(!url||media.some(m=>m.url===url)||media.reduce((n,m)=>n+m.url.length,url.length)>24*1024*1024)return;
  const kind=url.startsWith('data:audio/')?'audio':url.startsWith('data:video/')?'video':'image';
  media.push({kind,url});
}
function itemMedia(list,item) {
  if(item.type==='mcpToolCall'||item.type==='dynamicToolCall'){
    const parts=item.result?.content||item.contentItems;
    if(Array.isArray(parts))for(const p of parts)collect(list,p);
  }
}
module.exports={collect,itemMedia};
