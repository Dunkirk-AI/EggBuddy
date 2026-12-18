'use strict';
(()=>{
  const bar=$('dictation'),canvas=$('wave'),ctx=canvas.getContext('2d');
  const status=$('voiceStatus'),finish=$('finishVoice'),send=$('sendVoice'),retry=$('retryVoice');
  let active;

  function phase(message='',action=''){
    status.textContent=message;
    canvas.hidden=!!message;
    retry.hidden=!action;
    retry.textContent=action;
    finish.hidden=send.hidden=!!action;
    finish.disabled=send.disabled=!!message;
  }
  function draw(session){
    const width=canvas.clientWidth,height=canvas.clientHeight,dpr=window.devicePixelRatio;
    const w=Math.round(width*dpr),h=Math.round(height*dpr);
    if(!w||!h)return;
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    const n=Math.max(1,Math.floor(width/5)),step=width/n;
    const levels=session.levels;
    const first=Math.max(0,levels.length-n);
    ctx.lineWidth=2.3;ctx.lineCap='round';
    for(let i=0;i<n;i++){
      const sample=levels[first+i];
      const size=sample==null?0:Math.min(1,Math.sqrt(Math.max(0,sample-.003)*5.2));
      const x=step*(i+.5),r=(height/2-2)*size;
      ctx.strokeStyle=sample==null?'#656565':'#e3e3e3';
      ctx.beginPath();ctx.moveTo(x,height/2-r);ctx.lineTo(x,height/2+r+.1);ctx.stroke();
    }
  }
  function release(session){
    clearTimeout(session.timer);
    clearTimeout(session.deadline);
    if(session.node){session.node.port.onmessage=null;session.node.disconnect();}
    session.source?.disconnect();
    for(const track of session.stream?.getTracks()||[]){track.onended=null;track.stop();}
    if(session.context?.state && session.context.state!=='closed')void session.context.close().catch(()=>{});
  }
  function cancel(focus=true){
    if(!active)return;
    const session=active;active=null;
    release(session);
    session.parts.length=0;
    session.pcm=null;
    act('voiceEnd');
    voicing=false;
    bar.hidden=true;
    $('composer').classList.remove('voice-active');
    controls();
    if(focus)promptBox.focus({preventScroll:true});
  }
  function fail(session,message){
    if(active!==session)return;
    cancel();notice(message);
  }
  function stop(submit,limit=false){
    const session=active;
    if(!session?.recording)return;
    session.recording=false;
    release(session);
    if(session.parts.length<5||!session.levels.some(v=>v>.003))return fail(session,'没有听清，请重试。');
    session.pcm=new Uint8Array(session.parts.length*1280);
    session.parts.forEach((part,i)=>session.pcm.set(new Uint8Array(part.buffer),i*1280));
    session.parts.length=0;
    if(limit)return phase('已录满两分钟','转成文字');
    void decode(session,submit);
  }
  async function decode(session,submit){
    if(!session?.pcm||session.pending)return;
    session.pending=true;
    phase('Codex 正在转写…');
    try{
      const text=await request('voiceText',session.pcm);
      if(session!==active)return;
      const pos=session.position;
      if(promptBox.value.length+text.length>promptBox.maxLength)return fail(session,'文字超出输入框长度，请缩短草稿。');
      promptBox.setRangeText(text,pos,pos,'end');
      cancel();
      promptBox.dispatchEvent(new Event('input',{bubbles:true}));
      if(submit)$('send').click();
    }catch(e){
      if(active!==session)return;
      session.pending=false;
      phase('转写未完成','重试转写');
      notice(e.message);
    }
  }
  async function start(){
    if(active||$('mic').disabled)return;
    const session=active={parts:[],levels:[],position:promptBox.selectionEnd,recording:false};
    voicing=true;controls();
    $('composer').classList.add('voice-active');bar.hidden=false;
    phase('正在打开麦克风…');
    session.deadline=setTimeout(()=>fail(session,'麦克风启动超时，请检查 Windows 麦克风权限。'),15000);
    try{
      await request('voiceBegin');
      if(active!==session)return;
      const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
      if(active!==session){stream.getTracks().forEach(t=>t.stop());return;}
      session.stream=stream;
      stream.getAudioTracks()[0].onended=()=>fail(session,'麦克风连接已断开。');
      const audio=session.context=new AudioContext({sampleRate:16000});
      await audio.audioWorklet.addModule('voice-worklet.js');
      if(active!==session)return;
      const node=session.node=new AudioWorkletNode(audio,'voice-input',{channelCount:1,channelCountMode:'explicit'});
      const source=session.source=audio.createMediaStreamSource(stream);
      source.connect(node);node.connect(audio.destination);
      await audio.resume();
      if(active!==session)return;
      clearTimeout(session.deadline);
      session.recording=true;
      phase();draw(session);
      node.port.onmessage=({data})=>{
        if(active!==session||!session.recording)return;
        session.parts.push(data.pcm);
        session.levels.push(data.rms);
        draw(session);
        if(session.parts.length>=3000)stop(false,true);
      };
      session.timer=setTimeout(()=>stop(false,true),120000);
    }catch(e){
      const msg={NotAllowedError:'请在 Windows 隐私设置中允许桌面应用访问麦克风。',NotFoundError:'没有找到麦克风。',NotReadableError:'麦克风不可用，请检查设备。'};
      fail(session,msg[e.name]||'无法启动听写，请检查麦克风后重试。');
    }
  }
  $('mic').onclick=start;
  $('cancelVoice').onclick=()=>cancel();
  finish.onclick=()=>stop(false);
  send.onclick=()=>stop(true);
  retry.onclick=()=>decode(active,false);
  document.addEventListener('keydown',e=>{
    if(!active||e.key!=='Escape')return;
    e.stopPropagation();e.preventDefault();cancel();
  },true);
  window.addEventListener('pagehide',()=>cancel(false));
  listen(kind=>{if(kind==='hidden'||kind==='clear')cancel(false);});
})();
