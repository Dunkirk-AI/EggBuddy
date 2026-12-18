'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {formatReport,parseReport,condense,reportInput}=require('../app/report.cjs');
const {Memories,parseSources}=require('../app/memory.cjs');
const {threadOptions}=require('../app/chat.cjs');
test('markdown round-trips reviewed content, not identifiers, permissions or the raw transcript',()=>{
  for(const note of ['','第一行\n第二行']){
    const fields={title:'海港',game:note?'泰拉瑞亚':'',text:'### 里程碑\n\n- 船坞建成\n- 出海',note};
    const md=formatReport({...fields,provider:'custom@private',id:'secret',enabled:true,original:'private'});
    assert.doesNotMatch(md,/private|secret|enabled/);
    const expected={...fields,report:true};
    assert.deepEqual(parseReport(md),expected);
    assert.deepEqual(parseSources('\ufeff'+md.replaceAll('\n','\r\n'),'text'),[expected]);
  }
  assert.deepEqual(parseSources('# 笔记','text','普通'),[{title:'普通',text:'# 笔记'}]);
  assert.throws(()=>parseReport('<!-- Gembody memory v1 -->\n## 错误'));
});
test('offline recap separates speakers, keeps early milestones and recent words, and limits long prompts',()=>{
  const input='玩家：我把主城叫做三月\n助手：建议先建城墙\n'+'玩家：等待\n助手：继续\n'.repeat(3000)+'玩家：终于建成码头了';
  const report=condense(input);
  assert.match(report,/玩家原话[\s\S]*三月[\s\S]*建成码头[\s\S]*旧助手[\s\S]*建议先建城墙/);
  assert.ok(report.length<300);
  const {excerpts}=JSON.parse(reportInput({text:input}));
  assert.equal(excerpts.length,3);
  assert.ok(excerpts.join('').length<24000);
  assert.match(condense('地名叫海港。明天探险。'),/原文摘录/);
  assert.throws(()=>condense(' '));
});
test('scope cannot be changed by tool input, pin is exclusive and memory-only access keeps shell off',async()=>{
  const m=new Memories({load:()=>[],store(){}});
  const add=(game,text,provider='codex',enabled=true)=>m.change({title:game,game,text,enabled},provider);
  const id=add('甲','海港A');
  add('甲','海港B');add('乙','海港C');add('甲','海港D','deepseek');add('甲','海港E','codex',false);
  assert.equal(m.list('港A').length,1);
  assert.match(m.recall('继续','','codex',id),/海港A/);
  assert.doesNotMatch(m.recall('甲','','codex',id),/海港B/);
  assert.equal(m.recall('甲','','deepseek',id),'');
  const reader=m.withSearch(null,'甲',null);
  const o=threadOptions('cwd','model',false,reader);
  assert.equal(o.config.features.shell_tool,false);
  const find=(keyword)=>reader.call('search_game_memory',{keyword});
  assert.deepEqual((await find('海港')).results.map(x=>x.excerpt.slice(-1)),['B','A']);
  assert.deepEqual((await find('乙')).results,[]);
  await assert.rejects(find(' '));
  const pinned=m.withSearch(null,'继续',id);
  assert.equal((await pinned.call('search_game_memory',{keyword:'海港'})).results.length,1);
});
