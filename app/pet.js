'use strict';
const btn=document.querySelector('button'),ball=document.querySelector('agent-ball');
const {act,listen}=window.buddy;
listen((kind,state)=>{
  if(kind==='headwear'){
    ball.wear(state);
    return;
  }
  if(kind==='skin'){
    ball.setAttribute('skin',state);
    return;
  }
  if (kind!=='mood') return;
  btn.dataset.state=state;
  ball.state=state==='ASK'?'idle':state;
  btn.title=({idle:'点击提问，拖动换位置，右键打开菜单',listening:'正在倾听',reasoning:'正在思考，点击查看进度',
    webSearch:'正在查资料',mcpToolCall:'正在调用工具',completed:'收到回复，点击查看',ASK:'点击查看连接提示'})[state];
});
btn.onpointerdown=e=>{
  if (e.button!==0) return;
  btn.setPointerCapture(e.pointerId);
  act('begin');
};
btn.onpointermove=e=>{if (btn.hasPointerCapture(e.pointerId)) act('drag');};
btn.onpointerup=e=>{if (e.button===0) act('end');};
btn.onpointercancel=()=>act('cancel');
btn.oncontextmenu=e=>{e.preventDefault();act('menu');};
window.addEventListener('load',()=>{
  const canvas=ball.shadowRoot.querySelector('canvas');
  const icon=document.createElement('canvas');
  icon.width=icon.height=144;
  const ctx=icon.getContext('2d');
  ctx.filter='grayscale(1)';
  ball.draw();
  ctx.drawImage(canvas,(canvas.width-canvas.height)/2,0,canvas.height,canvas.height,0,0,icon.width,icon.height);
  act('icon',icon.toDataURL());
});
