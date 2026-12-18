'use strict';
(()=>{
  const modal=$('closet');
  let draft,selected,designs,reader,removeTarget;
  const skin=()=>prefs.provider==='deepseek'?'deepseek':'openai';
  const status=text=>$('hatStatus').textContent=text;
  const message=()=>status(!reader?'本机读取已关闭，仍可试戴。启用读取后才会自动切换。':
    draft.auto?'启动、打开桌宠和每 10 分钟本机检测，优先前台游戏。':'自动换装已关闭，保存后将摘下头饰。');
  function handle(fn){
    return async()=>{try{await fn();}catch(e){status(e.message);}};
  }
  function thumbnail(row){
    const el=document.createElement('agent-ball');
    el.setAttribute('paused','');
    el.setAttribute('skin',skin());
    el.state='idle';
    el.wear(row);
    return el;
  }
  function drawList(){
    const list=$('hatGames');
    list.replaceChildren();
    for(const r of draft.rows){
      const btn=make('button',''),name=make('span','',r.name||'新游戏');
      name.append(make('small','',r.enabled?designs[r.hat]:'已停用'));
      btn.append(thumbnail(r.enabled?r:null),name);
      btn.setAttribute('aria-pressed',String(r===selected));
      btn.onclick=()=>edit(r);
      list.append(btn);
    }
  }
  function preview(){
    $('tryBall').wear(selected);
    $('designName').textContent=designs[selected.hat]+' · '+selected.size+'%';
    $('hatSize').value=selected.size;
    $('hatY').value=selected.offset;
    const card=$('hatGames').querySelector('[aria-pressed=true] agent-ball');
    card?.wear(selected.enabled?selected:null);
  }
  function choose(hat){
    selected.hat=hat;
    for(const b of $('hatChoices').children)b.setAttribute('aria-pressed',String(b.dataset.hat===hat));
    drawList();preview();
  }
  function edit(row){
    selected=row;
    removeTarget=null;
    $('dropGame').textContent='移除游戏';
    $('hatDetail').hidden=!row;
    $('emptyGames').hidden=!!row;
    drawList();message();
    if(!row)return;
    $('hatName').value=row.name;
    $('hatExe').value=row.processes.join(', ');
    $('hatEnabled').checked=row.enabled;
    $('hatChoices').replaceChildren();
    for(const [hat,label] of Object.entries(designs)){
      if(hat==='custom'&&!row.image)continue;
      const b=make('button','');
      b.dataset.hat=hat;
      b.append(thumbnail({hat,image:hat==='custom'?row.image:''}),make('span','',label));
      b.setAttribute('aria-pressed',String(row.hat===hat));
      b.onclick=()=>choose(hat);
      $('hatChoices').append(b);
    }
    preview();
    $('hatDetail').scrollTop=0;
    $('hatGames').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  }
  $('openCloset').onclick=guarded(async()=>{
    const info=await request('closetRead');
    if(page!=='settings')return;
    draft=info.closet;designs={...info.designs,custom:'自定义'};reader=info.reader;
    $('tryBall').setAttribute('skin',skin());
    $('autoHats').checked=draft.auto;
    $('scanHats').disabled=!reader;
    modal.showModal();edit(draft.rows[0]);
  });
  $('autoHats').onchange=()=>{draft.auto=$('autoHats').checked;message();};
  $('hatEnabled').onchange=()=>{selected.enabled=$('hatEnabled').checked;drawList();};
  $('hatName').oninput=()=>{selected.name=$('hatName').value;drawList();};
  $('hatExe').oninput=()=>{selected.processes=$('hatExe').value.split(/[,，、;；]/).map(s=>s.trim()).filter(Boolean);};
  $('hatSize').oninput=$('hatY').oninput=()=>{
    selected.size=Number($('hatSize').value);selected.offset=Number($('hatY').value);preview();
  };
  $('resetFit').onclick=()=>{selected.size=100;selected.offset=0;preview();};
  $('addGame').onclick=()=>{
    if(draft.rows.length>=60)return status('最多添加 60 款游戏。');
    const row={name:'',processes:[],hat:'crown',enabled:true,size:100,offset:0};
    draft.rows.push(row);edit(row);$('hatName').focus();
    status('选择游戏主程序或填写进程名。只取文件名，不运行程序。');
  };
  $('pickExe').onclick=handle(async()=>{
    const row=selected,exe=await request('closetExe');
    if(!exe||row!==selected)return;
    if(!row.name.trim())$('hatName').value=row.name=exe;
    if(!row.processes.some(p=>p.replace(/\.exe$/i,'').toLowerCase()===exe.toLowerCase()))row.processes.push(exe);
    $('hatExe').value=row.processes.join(', ');drawList();
  });
  $('pickHat').onclick=()=>{$('hatFile').value='';$('hatFile').click();};
  $('hatFile').onchange=handle(async()=>{
    const row=selected,file=$('hatFile').files[0];
    if(!file)return;
    if(file.type!=='image/png'||file.size>524288)throw Error('请选择 512 KB 以内的 PNG。');
    const bytes=new DataView(await file.slice(0,24).arrayBuffer());
    if(bytes.byteLength<24||bytes.getUint32(0)!==0x89504e47||Math.max(bytes.getUint32(16),bytes.getUint32(20))>2048)throw Error('请选择最大边长不超过 2048 像素的 PNG。');
    const url=await new Promise((resolve,reject)=>{
      const f=new FileReader();
      f.onload=()=>resolve(f.result);f.onerror=()=>reject(Error('无法读取图片。'));f.readAsDataURL(file);
    });
    const img=new Image();img.src=url;await img.decode();
    if(selected!==row)return;
    Object.assign(row,{image:url,hat:'custom',size:100,offset:0});
    edit(row);
    status('已原样载入 PNG，保存后无需保留源文件。');
  });
  $('dropGame').onclick=()=>{
    if(removeTarget!==selected){removeTarget=selected;$('dropGame').textContent='确认移除';return;}
    const i=draft.rows.indexOf(selected);
    draft.rows.splice(i,1);
    edit(draft.rows[i]||draft.rows.at(-1));
  };
  $('scanHats').onclick=handle(async()=>{
    const current=draft;
    status('正在检测游戏…');
    $('scanHats').disabled=true;
    try{
      const info=await request('closetDetect',draft);
      if(current!==draft)return;
      const match=draft.rows.find(r=>r.name===info.game);
      if(match)edit(match);
      status(match?'检测到 '+match.name+(!match.enabled?' · 该游戏已停用':!draft.auto?' · 自动换装已关闭':' · 保存后按此配置佩戴'):info.summary.slice(0,90));
    }finally{$('scanHats').disabled=false;}
  });
  $('hatCancel').onclick=()=>modal.close();
  $('hatSave').onclick=handle(async()=>{
    await request('closetSave',draft);
    modal.close();notice('游戏头饰已保存');
  });
  modal.onclose=()=>{
    draft=selected=removeTarget=null;
    $('hatGames').replaceChildren();$('hatChoices').replaceChildren();
    $('tryBall').wear(null);$('hatFile').value='';
  };
})();
