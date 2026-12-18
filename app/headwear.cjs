'use strict';
const interval=10*60*1000;
const designs={wizard:'巫师帽',miningHelmet:'挖矿头盔',marshal:'指挥官帽',crest:'蓝羽盔',miner:'矿灯帽',crown:'宝石王冠',grove:'浮岛树冠'};
const presetGames=[
  {name:'泰拉瑞亚',processes:['Terraria','Terraria64','tModLoader'],hat:'wizard'},
  {name:'钢铁雄心 IV',processes:['hoi4'],hat:'marshal'},
  {name:'帝国时代',processes:['AoEDE_s','AoE2DE_s','AoE2DE','AoE3DE_s','AoE3DE','RelicCardinal','AoE4','empires2','age2_x1','AoK HD','age3','age3y'],hat:'crest'}
];
function defaults(legacy){
  const rows=presetGames.map(r=>({...r,processes:[...r.processes],enabled:true,size:100,offset:0}));
  if(legacy==='crown')rows[0].hat=legacy;
  return {version:2,auto:legacy!=='off',rows};
}
function loadCloset(library){
  const closet=library.load('wardrobe',null);
  if(!closet)return defaults(library.settings.headwear);
  if(!closet.version){
    for(const row of closet.rows){
      if(!row.processes.some(p=>/^(terraria64|terraria|tmodloader)$/i.test(p)))continue;
      if(row.hat==='grove')row.hat='wizard';
      else if(row.hat==='miner')row.hat='miningHelmet';
    }
    closet.version=2;
  }
  return closet;
}
function validateCloset(value){
  if(!Array.isArray(value?.rows)||value.rows.length>60)throw Error('最多添加 60 款游戏。');
  const names=new Set(),processes=new Set();
  let bytes=0;
  const rows=value.rows.map(r=>{
    const name=String(r.name||'').trim();
    if(!name||name.length>48||names.has(name.toLowerCase()))throw Error('请填写不重复的游戏名。');
    names.add(name.toLowerCase());
    const list=[...new Set(r.processes.map(p=>p.trim().replace(/\.exe$/i,'')).filter(Boolean))];
    if(!list.length||list.length>32)throw Error(name+' 需要 1 到 32 个进程名。');
    for(const p of list){
      if(p.length>100||/[\\/:*?"<>|,\x00-\x1f]/.test(p))throw Error('请输入进程名，不含路径或通配符。');
      if(processes.has(p.toLowerCase()))throw Error(p+'.exe 已绑定，请检查重复项。');
      processes.add(p.toLowerCase());
    }
    if(!Object.hasOwn(designs,r.hat)&&r.hat!=='custom')throw Error('请选择有效头饰。');
    const image=r.image||'';
    if(r.hat==='custom'||image){
      if(typeof image!=='string'||image.length>715000||!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(image))throw Error('请选择 512 KB 以内的 PNG 图片。');
      const png=Buffer.from(image.slice(22),'base64');
      if(png.length<33||png.length>524288||[16,20].some(i=>!png.readUInt32BE(i)||png.readUInt32BE(i)>2048))throw Error('请选用不超过 2048 像素、512 KB 的 PNG 图片。');
      bytes+=png.length;
      if(bytes>4*1024*1024)throw Error('自定义头饰合计不能超过 4 MB。');
    }
    if(!Number.isInteger(r.size)||r.size<65||r.size>130||!Number.isInteger(r.offset)||Math.abs(r.offset)>22)throw Error('头饰位置超出范围。');
    return {name,processes:list,enabled:r.enabled===true,hat:r.hat,size:r.size,offset:r.offset,image};
  });
  return {version:2,auto:value.auto===true,rows};
}
function selectGame(games,rows){
  const active=games.find(g=>g.state==='foreground')||games.find(g=>g.state==='behindBuddy');
  for(const g of active?[active]:games){
    const proc=(g.process||'').replace(/\.exe$/i,'').toLowerCase();
    const match=rows.find(r=>r.processes.some(p=>p.toLowerCase()===proc))||
      (/tModLoader/i.test(g.game)&&rows.find(r=>r.processes.some(p=>p.toLowerCase()==='tmodloader')));
    if(match)return match;
  }
}
function hatFor(games,choice){
  if(choice?.rows){
    const row=choice.auto&&selectGame(games,choice.rows);
    if(!row?.enabled)return '';
    const {hat,size,offset,image}=row;
    return {hat,size,offset,...(hat==='custom'&&{image})};
  }
  const active=games.find(g=>g.state==='foreground'||g.state==='behindBuddy');
  const relevant=active?[active]:games;
  if(!relevant.some(g=>/泰拉瑞亚|\b(?:Terraria|tModLoader)\b/i.test(g.game)))return '';
  return choice==='off'?'':choice==='crown'?'crown':'miner';
}
class Headwear{
  constructor(read,show){
    this.read=read;this.show=show;this.generation=0;
  }
  refreshOnOpen(){
    if(this.choice&&this.choice!=='off'&&Date.now()-this.lastCheck>=15000)void this.check().catch(()=>{});
  }
  async check(){
    const gen=++this.generation;
    this.lastCheck=Date.now();
    const games=await this.read(this.choice?.rows);
    if(gen===this.generation)this.show(hatFor(games,this.choice));
    return games;
  }
  configure(settings){
    this.stop();
    this.choice=settings.reader?(settings.closet?.auto===false?'off':settings.closet||settings.headwear||'miner'):'off';
    if(this.choice==='off'){this.show('');return;}
    const tick=()=>this.check().catch(()=>{});
    void tick();
    this.timer=setInterval(tick,interval);
    this.timer.unref();
  }
  stop(){clearInterval(this.timer);this.choice='off';this.generation++;}
}
module.exports={interval,Headwear,hatFor,designs,defaults,loadCloset,validateCloset,selectGame};
