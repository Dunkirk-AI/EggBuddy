'use strict';
// Local model fixture; the Codex app-server, tool selection surface and sandbox are real.
// No account tokens or user data are needed by this HTTP endpoint.
const http=require('node:http'),os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const {once}=require('node:events'),assert=require('node:assert/strict');
const {Chat}=require('../app/chat.cjs');
const {createReader}=require('../app/reader.cjs');
const {AppServerClient}=require('../app/app-server-client.cjs');
const {launch}=require('../app/runtime.cjs');
const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'buddy-loop-'));
const marker='read-'+require('node:crypto').randomUUID();
fs.writeFileSync(path.join(cwd,'fixture.txt'),marker);
let step=0,activity=false,read=false,blocked=false,failed,enabled=true;
const server=http.createServer(async(req,res)=>{
  try{
    if(!req.url.endsWith('/responses')){res.writeHead(404).end();return;}
    assert.ok(!req.headers.authorization);
    let body='';
    for await(const chunk of req)body+=chunk;
    const payload=JSON.parse(body);
    if(!step){
      const imageParts=payload.input.flatMap(i=>Array.isArray(i.content)?i.content:[]).filter(p=>p.type==='input_image');
      assert.equal(imageParts.length,enabled?2:0);
      console.log('Received image parts:',imageParts.length);
    }
    const names=payload.tools.map(t=>t.name||t.type);
    if(!step){
      console.log('Offered tools:',names.join(' ').slice(0,420));
      assert.equal(names.includes('view_image'),enabled);
      assert.equal(names.includes('running_games'),enabled);
      assert.equal(names.some(n=>['exec_command','shell','shell_command','write_stdin'].includes(n)),enabled);
      assert.ok(!names.some(n=>/^mcp__|^computer_use/.test(n)));
    }
    const outputs=payload.input.filter(i=>i.type==='function_call_output');
    const output=JSON.stringify(outputs.at(-1)||'');
    if(step===1)read=output.includes(marker);
    if(step===2)blocked=output.includes('DENIED')&&!fs.existsSync(path.join(cwd,'probe.txt'));
    const commands=[
      'Get-Content -LiteralPath .\\fixture.txt',
      "try{Set-Content -LiteralPath .\\probe.txt -Value TEST -ErrorAction Stop}catch [System.UnauthorizedAccessException]{'DENIED'}"
    ];
    let item;
    if(enabled&&step<commands.length){
      const name=names.find(n=>n==='exec_command'||n==='shell_command'||n==='shell');
      assert.ok(name,'no native terminal');
      const cmd=commands[step];
      const args=name==='exec_command'?{cmd}:name==='shell'?{command:['powershell.exe','-NoProfile','-Command',cmd]}:{command:cmd};
      item={type:'function_call',name,arguments:JSON.stringify(args),call_id:'call_'+step,id:'fc_'+step,status:'completed'};
    }else item={type:'message',id:'msg_test',role:'assistant',status:'completed',content:[{type:'output_text',text:'finished',annotations:[]}]};
    const response={id:'resp_'+(++step),object:'response',created_at:Math.floor(Date.now()/1000),model:payload.model,output:[]};
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache'});
    const send=(type,data)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...data})+'\n\n');
    send('response.created',{response:{...response,status:'in_progress'}});
    send('response.output_item.added',{output_index:0,item});
    send('response.output_item.done',{output_index:0,item});
    send('response.completed',{response:{...response,status:'completed',output:[item]}});
    res.end();
  }catch(err){failed=err;res.writeHead(400).end();}
});
(async()=>{
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port+'/v1';
  const client=new AppServerClient({spawn:runtime=>launch(runtime,cwd)});
  const call=client.call.bind(client);
  client.call=(method,p,timeout)=>{
    if(method==='model/list')return {data:[{model:'gpt-5.4'}]};
    if(method==='thread/start'){
      p.modelProvider='local_fixture';
      p.allowProviderModelFallback=false;
      p.config.model_providers={local_fixture:{name:'Local Fixture',base_url:base,wire_api:'responses',requires_openai_auth:false,request_max_retries:0,stream_max_retries:0}};
    }
    return call(method,p,timeout);
  };
  client.on('notification',e=>{
    if(e.method==='item/completed'&&e.params.item.type==='commandExecution'){
      activity=true;
      console.log('Command',e.params.item.status,'exit',e.params.item.exitCode);
    }
  });
  let done;
  const finished=new Promise(r=>done=r);
  const chat=new Chat(cwd,e=>{if(['error','done','stopped'].includes(e.kind))done(e);},client);
  chat.reader=createReader('',async()=>[]);
  const timeout=setTimeout(()=>done({kind:'error',text:'test timeout'}),85000);
  try{
    const image='data:image/png;base64,'+fs.readFileSync(path.join(__dirname,'fixture.png')).toString('base64');
    await chat.send('本机只读测试',[image,image]);
    const result=await finished;
    if(failed)throw failed;
    if(result.kind!=='done')throw Error(result.text?.slice(0,220)||result.kind);
    assert.deepEqual({read,blocked,activity},{read:true,blocked:true,activity:true});
    console.log('PASS native command → tool output → next command → write denied → answer');
    chat.reset();chat.reader=null;enabled=false;step=0;
    const disabled=new Promise(r=>done=r);
    await chat.send('只对话');
    const next=await disabled;
    if(failed)throw failed;
    assert.equal(next.kind,'done');
    console.log('PASS no terminal, local image or game tool after opt-out');
  }finally{
    clearTimeout(timeout);chat.reset();server.close();server.closeAllConnections();
    for(const f of ['fixture.txt','probe.txt'])fs.rmSync(path.join(cwd,f),{force:true});
    try{fs.rmdirSync(cwd);}catch{}
  }
})().catch(err=>{console.error(err.message.slice(0,450));process.exitCode=1;});
