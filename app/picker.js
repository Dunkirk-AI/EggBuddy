'use strict';
(()=>{
  const trigger=$('pickModel'),menu=$('modelMenu');
  let revision=0;
  function close(focus=false){
    if(menu.hidden)return;
    revision++;
    menu.hidden=true;
    trigger.setAttribute('aria-expanded','false');
    act('picking',false);
    if(focus)promptBox.focus({preventScroll:true});
  }
  async function pick(provider,id){
    if(switching||busy||capturing||importing||voicing)return;
    switching=true;
    close();controls();
    try{
      prefs=await request('pick',{provider,id});
      applyPrefs();
    }catch(err){notice(err.message);}
    finally{switching=false;controls();promptBox.focus({preventScroll:true});}
  }
  function choice(provider,id,title,hint='',disabled=false){
    const current=prefs.provider===provider && (provider!=='codex'||prefs.codexModel===id);
    const button=make('button',''),copy=make('span','',title);
    button.setAttribute('role','menuitemradio');
    button.setAttribute('aria-checked',String(current));
    button.disabled=disabled;
    button.dataset.model=id;button.dataset.service=provider;
    if(provider!==prefs.provider)hint=[hint,'切换服务会新建对话'].filter(Boolean).join(' · ');
    if(hint)copy.append(make('small','',hint));
    button.append(copy);
    if(current)button.append(icon('check'));
    button.onclick=()=>current?close(true):pick(provider,id);
    return button;
  }
  function draw(models,error=false){
    const entries=[make('div','group','Codex'),choice('codex','','自动','最高 GPT-6.1 · 优先低推理强度')];
    for(const m of models||[]){
      const hint=[!m.vision?'仅文字':'',m.higher?'高于默认上限':''].filter(Boolean).join(' · ');
      entries.push(choice('codex',m.id,modelName(m.id),hint,!m.vision&&!$('attachment').hidden));
    }
    if(!models?.length)entries.push(make('div','group',error?'暂时无法读取模型，下次打开将重试':models?'暂无可用模型':'正在读取账号模型…'));
    const apis=['deepseek','custom'].filter(key=>prefs[key].configured);
    if(apis.length)entries.push(make('div','group','已配置的 API'));
    for(const key of apis)entries.push(choice(key,prefs[key].model,prefs[key].model,key==='deepseek'?'DeepSeek':'自定义'));
    const focused=menu.contains(document.activeElement)?document.activeElement.dataset.model:null;
    menu.replaceChildren(...entries);
    if(focused!==null)Array.from(menu.querySelectorAll('button')).find(b=>b.dataset.model===focused)?.focus({preventScroll:true});
    else menu.querySelector('[aria-checked=true]')?.scrollIntoView({block:'nearest'});
  }
  async function open(){
    if(trigger.disabled||!menu.hidden)return;
    const now=++revision;
    act('picking',true);
    menu.hidden=false;trigger.setAttribute('aria-expanded','true');
    draw(null);
    try{
      const models=await request('catalog');
      if(now===revision)draw(models);
    }catch{if(now===revision)draw([],true);}
  }
  trigger.onclick=()=>menu.hidden?open():close(true);
  document.addEventListener('pointerdown',e=>{if(!$('picker').contains(e.target))close();},true);
  document.addEventListener('focusin',e=>{if(!$('picker').contains(e.target))close();});
  document.addEventListener('keydown',e=>{
    if(menu.hidden)return;
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return;}
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
    const choices=[...menu.querySelectorAll('button:enabled')];
    const index=choices.indexOf(document.activeElement);
    e.preventDefault();
    const next=e.key==='Home'?0:e.key==='End'?choices.length-1:e.key==='ArrowDown'?index+1:index<0?-1:index-1;
    choices[(next+choices.length)%choices.length]?.focus();
  },true);
  listen((kind,data)=>{
    if(['hidden','wide','sent','clear','shots'].includes(kind)||kind==='capturing'&&data)close();
  });
})();
