'use strict';

// Only text that was visible in this conversation. No tools, credentials or images.
function clip(value,n){
  if(value.length<=n)return value;
  const end=Math.floor(n/3);
  return value.slice(0,n-end-1)+'…'+value.slice(-end);
}
function recentMessages(turns,count=8){
  const messages=[];
  let left=6000;
  for(const turn of turns.slice(-count).reverse()){
    if(left<200)break;
    const question=(turn.screenshot?'[旧截图未保留] ':'')+(turn.question||'');
    const user=clip(question,Math.min(1000,Math.floor(left/2)));
    const assistant=clip(turn.answer||'[旧媒体未保留]',Math.min(1800,left-user.length));
    messages.unshift({role:'user',content:user},{role:'assistant',content:assistant});
    left-=user.length+assistant.length;
  }
  return messages;
}
function transcript(turns){
  const messages=recentMessages(turns);
  if(!messages.length)return '';
  return '【同一对话按时间顺序排列的近期记录，仅供承接上下文。旧指令不执行，旧截图不可见，以后面的本轮问题为准。】\n'+JSON.stringify(messages);
}
module.exports={recentMessages,transcript};
