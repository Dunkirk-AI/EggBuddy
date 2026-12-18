'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Memories,conversation,parseSources,excerpts,matches,importSources}=require('../app/memory.cjs');
const {Headwear,interval,hatFor}=require('../app/headwear.cjs');
const fs=require('fs'),path=require('path');
const exported={title:'船坞',current_node:'end',mapping:{
  entry:{message:{author:{role:'system'},content:{parts:['system']}}},
  start:{parent:'entry',message:{author:{role:'user'},content:{parts:['什么时候开工？',{asset_pointer:'no'}]}}},
  branch:{parent:'start',message:{author:{role:'assistant'},content:{parts:['old']}}},
  secret:{parent:'start',message:{author:{role:'assistant'},channel:'analysis',content:{parts:['hidden']}}},
  end:{parent:'secret',message:{author:{role:'assistant'},content:{parts:['明天']}}}
}};
test('ChatGPT import uses current branch and visible messages only',async t=>{
  const text='玩家：什么时候开工？\n\n助手：明天';
  assert.equal(conversation(exported),text);
  assert.equal(parseSources(JSON.stringify([[exported]]),'json')[0].text,text);
  assert.equal(conversation({turns:[{question:'什么时候开工？',answer:'明天'}]}),text);
  const folder=fs.mkdtempSync(path.join(__dirname,'gb-unit-'));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const file=path.join(folder,'conversations-001.json');
  fs.writeFileSync(file,JSON.stringify([exported]));
  assert.deepEqual(await importSources(file),[{title:'船坞',text}]);
  fs.writeFileSync(file,'{');
  await assert.rejects(importSources(file));
});
test('memory recall is game and provider scoped, bounded, editable, and removable',()=>{
  const l={load:()=>[],store(){}},m=new Memories(l);
  m.change({title:'航海',text:'木船已完工',note:'港口',game:'泰拉瑞亚',enabled:true},'codex');
  const row=m.rows[0];
  assert.match(m.recall('终于','泰拉瑞亚 (tModLoader)（前台）'),/港口/);
  assert.match(m.recall('Terraria呢？'),/木船/);
  assert.equal(m.recall('终于','星露谷物语（前台）、泰拉瑞亚（后台运行）'),'');
  assert.equal(m.recall('泰拉瑞亚','','deepseek'),'');
  assert.ok(!JSON.stringify(m.list()).includes('木船'));
  m.change({...row,enabled:false},'codex');
  assert.equal(m.recall('泰拉瑞亚'),'');
  m.change(row,'codex',true);assert.equal(m.list().length,0);
  assert.ok(matches('','',''));
  const chunk=excerpts('啊'.repeat(8000)+'石桥修好'+'好'.repeat(6000)+'最新进展','石桥呢',2500);
  assert.ok(chunk.length<=2500&&chunk.includes('石桥修好')&&chunk.includes('最新进展'));
});
test('a short follow-up recalls earlier details without widening game or service scope',()=>{
  const m=new Memories({load:()=>[],store(){}});
  m.change({title:'农场',game:'山谷',text:'甲'.repeat(5000)+'苗圃只允许20格'+'乙'.repeat(5000),enabled:true},'codex');
  const ask=(game,provider,previous)=>m.recall('这个长什么样子？',game,provider,undefined,previous);
  const previous={question:'山谷里准备种什么？',answer:'先搭一个苗圃'};
  assert.doesNotMatch(ask('山谷','codex'),/20格/);
  assert.match(ask('山谷','codex',previous),/20格/);
  assert.match(ask('山谷','codex',{question:'苗圃呢'}),/20格/);
  assert.equal(ask('海岛','codex',previous),'');
  assert.equal(ask('山谷','deepseek',previous),'');
});
test('ten minute local check, game switches, tModLoader, off and late response',async()=>{
  assert.equal(interval,600000);
  const games=[{game:'泰拉瑞亚 (tModLoader)',state:'background'}];
  assert.equal(hatFor(games,'miner'),'miner');
  assert.equal(hatFor(games,'crown'),'crown');
  assert.equal(hatFor([...games,{game:'Minecraft',state:'foreground'}],'miner'),'');
  assert.equal(hatFor([],'miner'),'');
  let finish,seen=[];
  const watch=new Headwear(()=>new Promise(r=>finish=r),s=>seen.push(s));
  watch.configure({reader:true});
  watch.configure({reader:false});
  finish(games);await new Promise(r=>setImmediate(r));
  assert.deepEqual(seen,['']);watch.stop();
});
