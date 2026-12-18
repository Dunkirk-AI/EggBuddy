'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs/promises');
const {identify,summary,createReader,gameFiles}=require('../app/reader.cjs');
const {Library}=require('../app/library.cjs');
test('standalone game, mod host, Steam games, no unrelated windows or paths',()=>{
  const results=identify([
    {name:'chrome',state:'foreground',title:'private'}, {name:'Terraria',state:'background',title:'private'},
    {name:'dotnet',folder:'tModLoader',state:'behindBuddy'}, {name:'game',folder:'Game X',state:'background'},
    {name:'Launcher',folder:'Game Z',state:'foreground'}, {name:'Terraria',state:'foreground',path:'private'}]);
  assert.deepEqual(results.map(r=>r.process),['Terraria.exe','dotnet.exe','game.exe']);
  assert.match(summary(results),/泰拉瑞亚.*前台.*tModLoader.*Game X.*后台/);
  assert.doesNotMatch(JSON.stringify(results),/private|chrome/);
  assert.match(summary([]),/未识别/);
});
test('failure to inspect a process does not interrupt regular chat',async()=>{
  const reader=createReader('',async()=>{throw Error('denied');});
  assert.match(await reader.context(),/不可用/);
  await assert.rejects(reader.call('game_files',{path:''}));
  assert.ok((await reader.call('local_clock',{})).time);
});
test('folder reads stay within the selected local directory and omit sensitive files',async t=>{
  const root=await fs.mkdtemp(path.join(__dirname,'gb-unit-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const selected=path.join(root,'mods');
  await fs.mkdir(selected);
  await fs.writeFile(path.join(selected,'client.log'),'mod example\npassword=private');
  await fs.writeFile(path.join(selected,'token.txt'),'private');
  await fs.writeFile(path.join(root,'outside.txt'),'private');
  await fs.link(path.join(root,'outside.txt'),path.join(selected,'hardlink.txt'));
  const reader=createReader(selected);
  const text=await reader.call('game_files',{path:'client.log'});
  assert.match(text.text,/mod example/);
  assert.doesNotMatch(text.text,/private/);
  assert.ok(!(await gameFiles(selected,'')).includes('token.txt'));
  for(const name of ['..\\outside.txt','../outside.txt','token.txt','hardlink.txt','C:\\settings.ini','client.log:stream','.. /outside.txt','.env','/outside.txt']){
    await assert.rejects(gameFiles(selected,name));
  }
});
test('old preferences default to game identification, folder access needs native selection',async t=>{
  const home=await fs.mkdtemp(path.join(__dirname,'gb-unit-'));
  t.after(()=>fs.rm(home,{recursive:true,force:true}));
  const crypto={encryptString:s=>Buffer.from(s),decryptString:b=>b.toString(),isEncryptionAvailable:()=>true};
  const lib=new Library(home,crypto);
  assert.equal(lib.public().reader,true);
  const settings={provider:'codex',gameFolder:'fake',reader:false};
  assert.equal(lib.configure(settings).gameFolder,'');
  lib.configure(settings,home);
  assert.equal(new Library(home,crypto).public().reader,false);
  assert.equal(lib.public().gameFolder,home);
  assert.equal(lib.configure(settings,'').gameFolder,'');
});
