'use strict';
const fs=require('node:fs'),path=require('node:path');
const {baseURL}=require('./api.cjs');
const deepseek={base:'https://api.deepseek.com',model:'deepseek-flash'};
const empty={provider:'codex',codexModel:'',webSearch:true,history:true,detail:false,deepseek,custom:{base:'https://api.openai.com/v1',model:''}};
class Library {
  constructor(home,crypto) {
    this.home=home;
    this.crypto=crypto;
    this.settings={reader:true,autoPictures:true,gameFolder:'',headwear:'miner',...this.load('connections',structuredClone(empty))};
    // Earlier builds saved the old unchecked default on every settings change.
    if(!this.settings.searchPreferenceSet)this.settings.webSearch=true;
    this.entries=this.load('conversations',[]);
  }
  load(name,fallback){
    const file=path.join(this.home,name+'.bin');
    if(!fs.existsSync(file))return fallback;
    try{return JSON.parse(this.crypto.decryptString(fs.readFileSync(file)));}
    catch{this.locked=true;return fallback;}
  }
  store(name,value){
    if(this.locked||!this.crypto.isEncryptionAvailable())throw Error('本机加密存储不可用，无法保存。');
    const file=path.join(this.home,name+'.bin');
    fs.writeFileSync(file+'.tmp',this.crypto.encryptString(JSON.stringify(value)));
    fs.renameSync(file+'.tmp',file);
  }
  public(){
    const {provider,codexModel,history,detail,custom,deepseek}=this.settings;
    const summary=p=>({base:p.base,model:p.model,configured:!!p.key});
    return {provider,codexModel,webSearch:!!this.settings.webSearch,reader:this.settings.reader,gameFolder:this.settings.gameFolder,headwear:this.settings.headwear,
      history,detail,project:this.settings.project||null,autoPictures:this.settings.autoPictures,custom:summary(custom),deepseek:summary(deepseek),locked:!!this.locked};
  }
  configure(input,chosenFolder,project){
    const {provider}=input;
    if(!['codex','deepseek','custom'].includes(provider))throw Error('请选择支持的连接。');
    const next={...this.settings,provider,history:input.history!==false,detail:!!input.detail};
    if(typeof input.autoPictures==='boolean')next.autoPictures=input.autoPictures;
    if(provider==='codex'){
      if(project!==undefined)next.project=project;
      const id=String(input.codexModel||'').trim();
      if(id && !/^[\w./:-]{1,100}$/.test(id))throw Error('无效的模型名。');
      next.codexModel=id;
      if(typeof input.webSearch==='boolean'){
        next.webSearch=input.webSearch;
        next.searchPreferenceSet=true;
      }
      if(typeof input.reader==='boolean')next.reader=input.reader;
      if(['off','miner','crown'].includes(input.headwear))next.headwear=input.headwear;
      if(typeof chosenFolder==='string')next.gameFolder=chosenFolder;
    }else{
      const base=provider==='deepseek'?deepseek.base:baseURL(input.base);
      const model=String(input.model||'').trim();
      if(!/^[\w./:-]{1,140}$/.test(model))throw Error('请填写模型名。');
      const old=next[provider];
      const key=String(input.key||'').trim() || (old.base===base?old.key:'');
      if(!key||key.length>4096||/[\r\n]/.test(key))throw Error('请为该地址填写 API Key。');
      next[provider]={base,model,key};
    }
    this.store('connections',next);
    this.settings=next;
    return this.public();
  }
  pick(provider,id){
    const next={...this.settings,provider};
    if(provider==='codex' && typeof id==='string' && /^[\w./:-]{0,100}$/.test(id))next.codexModel=id;
    else if(!['deepseek','custom'].includes(provider)||!next[provider].key||next[provider].model!==id)
      throw Error('请先在设置中配置此模型。');
    this.store('connections',next);
    this.settings=next;
    return this.public();
  }
  forget(provider){
    if(!['custom','deepseek'].includes(provider))throw Error('此连接不保存在 Gembody。');
    const next=structuredClone(this.settings);
    delete next[provider].key;
    if(next.provider===provider)next.provider='codex';
    this.store('connections',next);this.settings=next;
    return this.public();
  }
  connection(){
    const {provider,custom}=this.settings;
    return provider==='custom'?'custom@'+custom.base:provider;
  }
  canResume(entry){
    if(!this.settings.history||this.locked||!entry?.turns?.length)return false;
    if(this.settings.provider==='codex'&&this.settings.project)return false;
    const provider=this.settings.provider;
    // Old custom conversations did not store the API address. Never infer it from today's settings.
    if(entry.connection?entry.connection!==this.connection():provider==='custom')return false;
    return entry.turns.every(t=>t.provider===provider);
  }
  latest(){
    return this.entries.find(e=>this.canResume(e));
  }
  select(entry){
    if(!this.entries.includes(entry)||!this.canResume(entry))throw Error('当前连接无法继续这段对话。');
    if(this.entries[0]===entry)return;
    // Keep the last opened conversation first, even before another question is sent.
    const entries=[entry,...this.entries.filter(e=>e!==entry)];
    this.store('conversations',entries);
    this.entries=entries;
  }
  record(id,round,pin){
    if(!this.settings.history||this.settings.provider==='codex'&&this.settings.project)return;
    const existing=this.entries.find(e=>e.id===id);
    if(existing&&!this.canResume(existing))throw Error('对话连接已更改。');
    const entry={id,updated:Date.now(),connection:this.connection(),pin,
      turns:[...(existing?.turns||[]),{...round,provider:this.settings.provider}].slice(-60)};
    const entries=[entry,...this.entries.filter(e=>e.id!==id)].slice(0,40);
    // Only retain bounded text. Screenshots, embedded images and binary attachments stay in memory.
    while(entries.length>1 && Buffer.byteLength(JSON.stringify(entries))>8*1024*1024)entries.pop();
    this.store('conversations',entries);this.entries=entries;
  }
  list(){
    return this.entries.map(e=>({id:e.id,updated:e.updated,title:e.turns[0].question.slice(0,60)||'截图提问',count:e.turns.length}));
  }
  remove(id){
    const next=id==='all'?[]:this.entries.filter(e=>e.id!==id);
    this.store('conversations',next);this.entries=next;
  }
}
module.exports={Library};
