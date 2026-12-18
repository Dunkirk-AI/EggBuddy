'use strict';
const {gameInstructions}=require('./chat.cjs');
const {annotationHint}=require('./annotation.cjs');
const {collect}=require('./media.cjs');

function baseURL(value) {
  let url;
  try {url=new URL(value);} catch {throw Error('请填写有效的 API 地址。');}
  if(url.username || url.password || url.search || url.hash ||
    !(url.protocol==='https:' || (url.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname))))
    throw Error('请使用 HTTPS 地址或本机服务，不要在地址里填写密钥。');
  return url.href.replace(/\/+$/,'').replace(/\/chat\/completions$/,'');
}

async function readResponse(response,update) {
  const media=[];
  let text='',usage,finished=false,bytes=0;
  function read(packet) {
    if(packet.error) throw Error('服务商返回错误，请检查模型、密钥及账户余额。');
    if(packet.usage)usage=packet.usage.total_tokens;
    const choice=packet.choices?.[0];
    const msg=choice?.delta||choice?.message||{};
    if(choice?.finish_reason)finished=true;
    const before=text.length;
    if(typeof msg.content==='string')text+=msg.content;
    if(Array.isArray(msg.content))for(const part of msg.content){
      if(typeof part.text==='string')text+=part.text;
      else collect(media,part);
    }
    for(const part of msg.images||[])collect(media,part);
    if(msg.audio?.data)collect(media,{data:msg.audio.data,mimeType:'audio/wav'});
    if(msg.audio?.transcript&&!text)text=msg.audio.transcript;
    if(text.length!==before)update({kind:'text',text});
  }
  const stream=response.headers.get('content-type')?.includes('text/event-stream');
  let buffer='';
  function line(s) {
    if (!s.startsWith('data:'))return;
    const data=s.slice(5).trim();
    if (data==='[DONE]'){finished=true;return;}
    if (data)read(JSON.parse(data));
  }
  const decoder=new TextDecoder();
  for await(const chunk of response.body){
    bytes+=chunk.length;
    if(bytes>32*1024*1024)throw Error('回复过大，请缩短输出。');
    buffer+=decoder.decode(chunk,{stream:true});
    if(stream){
      const lines=buffer.split('\n');buffer=lines.pop();
      for(const s of lines)line(s);
    }
  }
  buffer+=decoder.decode();
  if(stream) {
    line(buffer);
    if(!finished)throw Error('回复连接中断，已保留收到的内容。');
  } else read(JSON.parse(buffer));
  if(!text && !media.length)throw Error('没有收到可显示的内容，请检查模型的返回格式。');
  return {kind:'done',text,media,usage};
}

class ApiChat {
  constructor(emit,fetcher=globalThis.fetch) {
    this.emit=emit;
    this.fetcher=fetcher;
    this.context=[];
  }
  async send(text,image,profile) {
    if(this.active)throw Error('请等待本轮完成。');
    const controller=this.active=new AbortController();
    let timeout=false;
    const timer=setTimeout(()=>{timeout=true;controller.abort();},120000);
    const prompt=text||'请按顺序结合所附图片说明当前情况和下一步建议。';
    const images=Array.isArray(image)?image:image?[image]:[];
    try{
      const content=images.length?[{type:'text',text:prompt},...images.map(url=>({type:'image_url',image_url:{url,detail:'auto'}}))]:prompt;
      const instructions=[gameInstructions(false,false,profile.autoPictures),annotationHint(text,images.length)].filter(Boolean).join('\n');
      const messages=[{role:'system',content:instructions},...(profile.memory?[{role:'user',content:profile.memory}]:[]),...this.context,{role:'user',content}];
      const body={model:profile.model,messages,stream:true};
      if(profile.provider==='deepseek'){
        body.thinking={type:'disabled'};
        body.max_tokens=2048;
        body.stream_options={include_usage:true};
      }
      const response=await this.fetcher(baseURL(profile.base)+'/chat/completions',{
        method:'POST',redirect:'error',signal:controller.signal,
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+profile.key},
        body:JSON.stringify(body)
      });
      if(!response.ok){
        await response.body?.cancel();
        throw Error(({401:'密钥无效，请在设置中更新。',402:'API 账户余额不足。',403:'该账号无权使用当前模型。',404:'请检查 API 地址和模型名。',429:'请求过于频繁或额度不足。',400:images.length?'模型拒绝了图片，请减少图片或换用支持图片的模型。':'请检查 API 模型和参数。'})[response.status]||'API 请求失败（'+response.status+'）。');
      }
      const result=await readResponse(response,e=>{if(this.active===controller)this.emit(e);});
      if(this.active!==controller)return;
      this.context.push({role:'user',content:prompt.slice(0,1000)},{role:'assistant',content:result.text.slice(0,1800)||'[图片]'});
      this.context=this.context.slice(-6);
      this.active=null;
      this.emit(result);
    }catch(err){
      if(this.active!==controller)return;
      this.active=null;
      const reason=timeout?'API 响应超时。':err instanceof SyntaxError?'API 未返回有效的对话数据。':
        /[\u4e00-\u9fff]/.test(err.message)?err.message:'无法连接 API，请检查网络和接口地址。';
      this.emit({kind:'error',text:reason});
    }finally{clearTimeout(timer);}
  }
  stop(){
    if(!this.active)return;
    this.active.abort();this.active=null;
    this.emit({kind:'stopped',text:''});
  }
  reset(){this.stop();this.context=[];}
}
module.exports={ApiChat,baseURL,readResponse};
