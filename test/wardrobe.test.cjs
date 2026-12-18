'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {defaults,hatFor,validateCloset,Headwear,loadCloset}=require('../app/headwear.cjs');
const {identify}=require('../app/reader.cjs');
const fg=(name,state='foreground')=>({name,state});
test('wardrobe chooses foreground, then window behind pet and supports custom standalone titles',()=>{
  const data=defaults('miner');
  data.rows.push({name:'我的游戏',enabled:true,processes:['my.game.exe'],size:95,offset:-3,hat:'miner'});
  const closet=validateCloset(data);
  const match=(...rows)=>hatFor(identify(rows,closet.rows),closet);
  for(const [exe,hat] of Object.entries({Terraria:'wizard',tModLoader:'wizard',Hoi4:'marshal',AoE2DE_s:'crest',RelicCardinal:'crest','my.GAME':'miner'})){
    assert.equal(match(fg('Terraria','background'),fg(exe)).hat,hat);
  }
  assert.equal(match(fg('hoi4','background'),fg('Terraria','behindBuddy')).hat,'wizard');
  assert.equal(match(fg('hoi4','background'),fg('minecraft')),'');
  assert.equal(match({name:'dotnet',state:'foreground',folder:'tModLoader'}).hat,'wizard');
  closet.rows[0].hat='miningHelmet';
  assert.equal(match(fg('Terraria')).hat,'miningHelmet');
  assert.equal(match(),'');
  closet.rows[1].enabled=false;
  assert.equal(match(fg('hoi4'),fg('Terraria','background')),'');
  assert.equal(defaults('off').auto,false);
  assert.equal(defaults('crown').rows[0].hat,'crown');
});
test('rejects process collisions, paths, external resources and invalid scale',()=>{
  for(const bad of [{processes:['HOI4.exe']},{processes:['C:\\g.exe']},{image:'https://image.invalid'},{hat:'custom'},{hat:'fake'},{size:400}]){
    const c=defaults();
    Object.assign(c.rows[0],bad);assert.throws(()=>validateCloset(c));
  }
});
test('watcher switches and stops with process reading disabled',async()=>{
  const closet=defaults(),hats=[];
  let exe='hoi4';
  const worker=new Headwear(async rows=>identify([fg(exe)],rows),h=>hats.push(h?.hat||''));
  worker.configure({reader:true,closet});
  await new Promise(r=>setImmediate(r));exe='AoE2DE_s';
  await worker.check();exe='Terraria';await worker.check();exe='nothing';await worker.check();
  worker.configure({reader:false,closet});
  assert.deepEqual(hats,['marshal','crest','wizard','','']);
});
test('upgrade changes only legacy Terraria presets and respects later choices',()=>{
  const {rows}=defaults();
  rows[0].hat='grove';rows[0].size=90;rows[1].hat='grove';
  const read=()=>loadCloset({load:()=>structuredClone({auto:false,rows})});
  const upgrade=read();
  assert.deepEqual(upgrade.rows.map(r=>r.hat),['wizard','grove','crest']);
  assert.equal(upgrade.auto,false);
  assert.equal(upgrade.rows[0].size,90);
  rows[0].hat='miner';assert.equal(read().rows[0].hat,'miningHelmet');
  rows[0].hat='custom';assert.equal(read().rows[0].hat,'custom');
  upgrade.rows[0].hat='grove';
  assert.equal(loadCloset({load:()=>validateCloset(upgrade)}).rows[0].hat,'grove');
});
