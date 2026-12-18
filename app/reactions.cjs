'use strict';
// Only the main process can select a bundled file. Model output never supplies a path.
const groups=require('./stickers.json');
// Keep references in old encrypted conversations readable without offering
// these variants as new reactions.
const archiveOnly={
  奶蛙胜利:'nw-0.png',
  奶蛙比心:'nw-4.png',
  奶蛙托腮:'nw-6.png',
  奶蛙疑惑:'nw-8.png',
  奶蛙蹲等:'nw-10.png',
  奶蛙欢呼:'nw-13.png'
};
const stickers=Object.assign({},archiveOnly,...Object.values(groups));
const isFrog=name=>stickers[name].startsWith('nw-');
const reactionPrompt='表情包只从本地选，通常不发，别连发。分享战果、意外翻车或闲聊时顺着玩家情绪来。玩家求助、沮丧或需要精确格式时默认不发。搞怪和调侃偶尔会配奶蛙，仅在玩家也在玩笑时用，吐槽离谱局面，不嘲笑玩家。若发，在正文最后另起一行写 [[gb:场合]]，否则省略。场合仅限 '+Object.keys(groups).join('、')+'。明确点名要奶蛙时选搞怪。';

class ReactionPicker {
  constructor(random=Math.random){
    this.random=random;
    this.recent=[];
  }
  choose(mood,question=''){
    if(!Object.hasOwn(groups,mood))return;
    const playful=mood==='调侃'||mood==='搞怪';
    const avoid=/不要|别发|不想|不发|不用|拒绝|禁止/.test(question);
    const requested=playful&&!avoid&&/(?:发|来|要|给|整|上|求|看看).{0,10}奶[蛙娃]|奶[蛙娃].{0,6}(?:来一|发一|表情包)/.test(question);
    // Consider the last five actual pictures, even across new threads.
    const canTease=playful&&!avoid&&!this.recent.slice(-5).some(isFrog);
    const frog=requested||(canTease&&this.random()<0.25);
    const pool=Object.keys(groups[mood]).filter(name=>isFrog(name)===frog);
    if(!pool.length)return;
    const available=pool.filter(name=>!this.recent.includes(name));
    const chosen=available.length
      ?available[Math.floor(this.random()*available.length)]
      :pool.reduce((a,b)=>this.recent.lastIndexOf(a)<this.recent.lastIndexOf(b)?a:b);
    this.recent.push(chosen);
    if(this.recent.length>10)this.recent.shift();
    return chosen;
  }
}

function parseReaction(raw='',partial=false){
  const text=raw.trimEnd();
  const i=text.lastIndexOf('\n')+1;
  const tail=text.slice(i).trimStart();
  if(!tail || !(tail.startsWith('[[gb:')||partial&&'[[gb:'.startsWith(tail)))return {text:raw};
  const body=text.slice(0,i).trimEnd();
  // Preserve literal examples in Markdown fences.
  if((body.match(/^ {0,3}(?:\x60{3,}|~{3,})/gm)||[]).length%2)return {text:raw};
  const key=/^\[\[gb:([^\]\n]{1,32})\]\]$/u.exec(tail)?.[1]?.trim();
  if(key&&Object.hasOwn(groups,key))return {text:body,mood:key};
  return partial||key?{text:body}:{text:raw};
}
function stickerFile(name){
  return Object.hasOwn(stickers,name)?stickers[name]:undefined;
}
module.exports={parseReaction,reactionPrompt,stickerFile,ReactionPicker,archiveOnly};
