'use strict';
// Isolated local integration. No account, no real provider, no user's project.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {desktopRuntime,launch}=require('../app/runtime.cjs');
const {AppServerClient}=require('../app/app-server-client.cjs');
const {Projects}=require('../app/projects.cjs');
const {Chat}=require('../app/chat.cjs');
const requests=[];
const server=http.createServer(async(req,res)=>{
  if(req.method!=='POST'||!req.url.startsWith('/v1/responses'))return res.writeHead(404).end();
  let raw='';for await(const chunk of req)raw+=chunk;
  requests.push(raw);
  const id=randomUUID(),body='fixture reply '+requests.length;
  const item={type:'message',id:randomUUID(),role:'assistant',content:[],status:'in_progress'};
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const event=(type,fields)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...fields})+'\n\n');
  event('response.created',{response:{id,model:'gpt-5.4-mini'}});
  event('response.output_item.added',{item,output_index:0});
  event('response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:body});
  event('response.output_item.done',{item:{...item,status:'completed',content:[{type:'output_text',text:body,annotations:[]}]},output_index:0});
  event('response.completed',{response:{id,usage:{input_tokens:1,output_tokens:1,total_tokens:2}}});res.end();
});
async function run(){
  const runtime=await desktopRuntime();
  const base=fs.mkdtempSync(path.join(__dirname,'../qa-project-'));
  console.log('Isolated test',path.basename(base));
  const cwd=path.join(base,'game');fs.mkdirSync(cwd);
  process.env.CODEX_HOME=base;
  for(const name of Object.keys(process.env))if(/^(OPENAI_|CODEX_)/.test(name)&&name!=='CODEX_HOME')delete process.env[name];
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  fs.writeFileSync(path.join(base,'config.toml'),[
    'model="gpt-5.4-mini"','model_provider="game_fixture"','approval_policy="never"','sandbox_mode="read-only"',
    '[model_providers.game_fixture]','name="Local test"','base_url="http://127.0.0.1:'+server.address().port+'/v1"',
    'wire_api="responses"','request_max_retries=0','stream_max_retries=0','requires_openai_auth=false','supports_websockets=false'
  ].join('\n'));
  const create=()=>new AppServerClient({runtime,spawn:r=>launch(r,cwd)});
  const owner=create();
  try{
    await owner.connect();
    const {project}=await owner.request('project/create',{name:'Game fixture',roots:[{path:cwd}],idempotencyKey:randomUUID()});
    const official=new Projects(owner);
    assert.equal((await official.list()).length,1);
    let threadId;
    for(const question of ['first question','请在截图上画一下路线']){
      const client=create();
      try{
        const event=await new Promise((resolve,reject)=>{
          const chat=new Chat(cwd,e=>{
            if(e.kind==='done')resolve(e);
            if(e.kind==='error')reject(Error(e.text));
          },client);
          chat.model={id:'gpt-5.4-mini',vision:true,low:true};
          chat.webSearch=false;
          const images=threadId?['data:image/png;base64,'+fs.readFileSync(path.join(__dirname,'fixture.png')).toString('base64')]:[];
          chat.send(question,images,null,null,{id:project.id,threadId,reader:true,bound:id=>{
            if(threadId)assert.equal(id,threadId);
            threadId=id;
          }}).catch(reject);
        });
        assert.match(event.text,/fixture reply/);
        // Do not manually close the client to make cross-client resume work.
        for(let n=0;client.child&&n<70;n++)await new Promise(r=>setTimeout(r,100));
        assert.equal(client.child,null,'Gembody retained the project writer after the reply');
      }finally{client.close();}
      const list=await official.threads(project.id);
      assert.equal(list.length,1);
      assert.equal(list[0].id,threadId);
      const loaded=await official.history(project.id,threadId);
      assert.equal(loaded.turns.at(-1)?.question,question);
      assert.equal(loaded.turns.length,requests.length);
      assert.equal(loaded.turns.at(-1).answer,'fixture reply '+requests.length);
      console.log('Verified persistent project and thread, turns',loaded.turns.length);
    }
    assert.equal(requests.length,2);
    assert.ok(requests[1].includes('first question'));
    assert.ok(!requests[0].includes('gb-overlay')&&requests[1].includes('gb-overlay'));
    assert.ok(!requests.some(body=>body.includes('你叫 Gembody')||body.includes('"type":"image_generation"')));
    console.log('PASS native history, same official thread, independent clients, no custom prompt or generator');
  }finally{owner.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>{server.closeAllConnections();server.close()});
