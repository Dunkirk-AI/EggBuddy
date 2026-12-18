'use strict';
// Only direct local clock questions qualify. Keep screenshots and in-game time queries on the agent path.
function clockReply(text,image,now=new Date()){
  if(image)return null;
  const q=text.trim().replace(/[\s，,？?！!。]+/gu,'');
  if(!/^(?:Gembody|小蛋)?(?:请问|告诉我|帮我看(?:一下|看)|你知道)?(?:现在|当前|本地|电脑上)?(?:是)?(?:几点(?:钟)?(?:了)?|时间是?多少|时间|什么时间)(?:吗|呢|啊|呀)?$/iu.test(q))return null;
  const stamp=new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(now);
  return {kind:'done',text:'现在是 **'+stamp+'**（本机时间）。',model:'本机时钟',usage:0,local:true};
}
module.exports={clockReply};
