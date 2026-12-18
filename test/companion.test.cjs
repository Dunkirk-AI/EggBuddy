'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {Quota,weekly}=require('../app/quota.cjs');
const {parseReaction,stickerFile,reactionPrompt,ReactionPicker,archiveOnly}=require('../app/reactions.cjs');
const groups=require('../app/stickers.json');
const {Library}=require('../app/library.cjs');
const {clockReply}=require('../app/clock.cjs');
const reset=Math.ceil(Date.now()/1000)+3600;
function windowAt(usedPercent,resetsAt=reset){
  return {usedPercent,resetsAt,windowDurationMins:10080};
}
test('weekly meter accepts either slot for Codex, excludes other buckets',()=>{
  assert.equal(weekly({rateLimits:{primary:{...windowAt(5),windowDurationMins:300}}}),null);
  assert.equal(weekly({rateLimits:{limitId:'other',secondary:windowAt(3)}}),null);
  assert.deepEqual(weekly({rateLimitsByLimitId:{codex:{secondary:windowAt(0)}}}),{used:0,reset});
});
test('only count in-turn changes, exclude idle use, failed reads, reset and account switches',async()=>{
  let email='a',w,stat;
  const library={load:()=>stat,store:(_,s)=>{stat=s;}};
  const client={async call(m){
    if(m==='account/read')return {account:{email,type:'chatgpt'}};
    if(!w)throw Error('offline');
    return {rateLimits:{primary:w}};
  }};
  const q=new Quota(client,library);
  w=windowAt(3);q.begin();w=windowAt(5);
  assert.deepEqual(await q.end(),{used:5,reset,points:2,rounds:1});
  w=windowAt(10);q.begin();
  assert.deepEqual(await q.end(),{used:10,reset,points:2,rounds:2});
  q.begin();w=null;assert.equal(await q.end(),null);
  w=windowAt(10);q.begin();w=windowAt(12,reset+3600);
  assert.equal((await q.end()).rounds,0);
  w=windowAt(12);q.begin();email='b';
  assert.equal((await q.end()).rounds,0);
  email='a';assert.equal(new Quota(client,library).view(await q.read()).points,2);
});
test('sticker tail is hidden during streaming, paths restricted, fenced examples preserved',()=>{
  const text='过了！\n[[gb:庆祝]]';
  for(let i=5;i<text.length;i++)assert.equal(parseReaction(text.slice(0,i),true).text,'过了！');
  assert.deepEqual(parseReaction(text),{text:'过了！',mood:'庆祝'});
  assert.equal(parseReaction('hi\n[[gb:../../bad]]').sticker,undefined);
  assert.equal(stickerFile('constructor'),undefined);
  const code='~~~\n[[gb:庆祝]]';
  assert.equal(parseReaction(code,true).text,code);
  const files=fs.readdirSync(path.join(__dirname,'../app/stickers'));
  const moods=reactionPrompt.split('场合仅限 ')[1].split('。')[0].split('、');
  assert.deepEqual(moods,Object.keys(groups));
  const labels=[...Object.keys(archiveOnly),...Object.values(groups).flatMap(g=>Object.keys(g))];
  assert.equal(labels.length,new Set(labels).size);
  assert.deepEqual(labels.map(stickerFile).sort(),files.sort());
  assert.equal(stickerFile('奶蛙胜利'),'nw-0.png');
  assert.equal(parseReaction('过了！\n[[gb:奶蛙胜利]]').mood,undefined);
});
test('ordinary moods rotate local stickers, never select a frog, and cover the full pool',()=>{
  const picker=new ReactionPicker(()=>0.8);
  for(const [mood,items] of Object.entries(groups)){
    const available=Object.keys(items).filter(k=>!k.startsWith('奶蛙'));
    assert.ok(available.length>=2);
    const picks=Array.from({length:available.length*3},()=>picker.choose(mood));
    assert.deepEqual([...new Set(picks)].sort(),available.sort());
    assert.ok(picks.every((k,i)=>!i||picks[i-1]!==k));
  }
});
test('even maximum frog draws only affect playful turns and respect the rolling cooldown',()=>{
  const picker=new ReactionPicker(()=>0);
  for(const mood of Object.keys(groups)){
    if(!['搞怪','调侃'].includes(mood))assert.doesNotMatch(picker.choose(mood),/^奶蛙/);
  }
  const picks=Array.from({length:32},(_,i)=>picker.choose(i%2?'调侃':'搞怪'));
  assert.equal(picks.filter(k=>k.startsWith('奶蛙')).length,6);
  for(let i=0;i<picks.length;i++)assert.ok(picks.slice(i,i+6).filter(k=>k.startsWith('奶蛙')).length<=1);
  assert.match(picker.choose('搞怪','给我来张奶蛙'),/^奶蛙/);
  assert.doesNotMatch(new ReactionPicker(()=>0).choose('搞怪','不要奶蛙'),/^奶蛙/);
  assert.equal(picker.choose('constructor'),undefined);
});
test('retired stickers are hidden in history and new messages retain their text',()=>{
  for(const name of ['奶龙愣住','奶龙搓手','企鹅开黑','粉狗疑惑']){
    assert.equal(stickerFile(name),undefined);
    assert.deepEqual(parseReaction('过了！\n[[gb:'+name+']]'),{text:'过了！'});
  }
});
test('search upgrade enables legacy default, subsequent opt-out persists',t=>{
  const home=fs.mkdtempSync(path.join(__dirname,'gb-unit-'));
  t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
  const crypto={encryptString:s=>Buffer.from(s),decryptString:b=>b.toString(),isEncryptionAvailable:()=>true};
  const open=()=>new Library(home,crypto);
  const l=open();
  assert.equal(l.public().webSearch,true);
  l.store('connections',{...l.settings,webSearch:false});
  assert.equal(open().public().webSearch,true);
  open().configure({provider:'codex',webSearch:false});
  assert.equal(open().public().webSearch,false);
  assert.ok(clockReply('Gembody，现在几点？',false)?.local);
});
