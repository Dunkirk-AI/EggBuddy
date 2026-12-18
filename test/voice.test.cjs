'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {resolveRuntime}=require('../app/runtime.cjs');
const {transcribe,wave}=require('../app/dictation.cjs');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('desktop app server precedes the CLI on ordinary desktop launches; explicit paths win',()=>{
  const base=path.resolve('example'),desktop=path.join(base,'OpenAI.Codex_1','app','resources');
  const standalone=path.join(base,'Programs/OpenAI/Codex/bin/codex.exe');
  const bundled=path.join(desktop,'codex.exe');
  const env={PATH:[path.dirname(standalone),desktop].join(path.delimiter),LOCALAPPDATA:base};
  const all=p=>[standalone,bundled].includes(p);
  assert.equal(resolveRuntime(env,'',all).file,bundled);
  assert.equal(resolveRuntime({...env,PATH:''},path.dirname(path.dirname(desktop)),all).file,bundled);
  assert.equal(resolveRuntime({...env,CODEX_BIN:standalone},'',all).file,standalone);
  assert.equal(resolveRuntime(env,'',p=>p===standalone).file,standalone);
});
test('dictation rejects malformed or oversized streams before starting the recognizer',async()=>{
  for(const pcm of ['audio',new Uint8Array(100),new Uint8Array(6401),new Uint8Array(3840002)])
    await assert.rejects(transcribe(pcm),/录音/);
});
const samples=new Uint8Array(32000);
samples[0]=17;samples[31999]=23;
function login(calls=[]){
  return {async call(method,params){
    calls.push({method,params});
    if(method==='account/read')return {account:{type:'chatgpt'}};
    assert.equal(method,'getAuthStatus');
    return {authMethod:'chatgpt',authToken:params.refreshToken?'renewed':'mock'};
  }};
}
test('Codex receives a single PCM16 WAV part, with no game context, selected API or model',async()=>{
  const actual=wave(samples);
  assert.equal(actual.toString('ascii',0,4),'RIFF');
  assert.equal(actual.readUInt32LE(4),actual.length-8);
  assert.equal(actual.toString('ascii',8,16),'WAVEfmt ');
  assert.equal(actual.readUInt16LE(22),1);
  assert.equal(actual.readUInt32LE(24),16000);
  assert.equal(actual.readUInt16LE(34),16);
  assert.equal(actual.readUInt32LE(40),samples.byteLength);
  assert.ok(actual.subarray(44).equals(samples));
  const calls=[],requests=[];
  const text=await transcribe(samples,null,login(calls),async(url,options)=>{
    requests.push({url,...options});
    return Response.json({text:'  泰拉瑞亚  '});
  });
  assert.equal(text,'泰拉瑞亚');
  assert.equal(requests.length,1);
  const {url,body,headers,method,redirect,credentials}=requests[0];
  assert.equal(url,'https://chatgpt.com/backend-api/transcribe');
  assert.equal(method,'POST');assert.equal(redirect,'error');assert.equal(credentials,'omit');
  assert.equal(headers.Authorization,'Bearer mock');
  const form=await new Response(body,{headers:{'Content-Type':headers['Content-Type']}}).formData();
  assert.deepEqual([...form.keys()],['file']);
  assert.equal(form.get('file').name,'audio.wav');
  assert.equal(form.get('file').type,'audio/wav');
  assert.ok(Buffer.from(await form.get('file').arrayBuffer()).equals(actual));
});
test('unauthorized dictation refreshes the session once, other failures do not replay audio',async()=>{
  const tokens=[];
  await assert.rejects(transcribe(samples,null,login(),async(url,o)=>{
    tokens.push(o.headers.Authorization);
    return new Response('secret response',{status:401});
  }),/登录/);
  assert.deepEqual(tokens,['Bearer mock','Bearer renewed']);
  for(const code of [403,429,500]){
    let attempts=0;
    await assert.rejects(transcribe(samples,null,login(),async()=>{
      attempts++;return new Response('private body',{status:code});
    }),e=>!e.message.includes('private body'));
    assert.equal(attempts,1);
  }
  await assert.rejects(transcribe(samples,null,login(),async()=>Response.json({text:' '})),/没.*听清/);
});
test('no upload after cancellation or without the Codex ChatGPT session',async()=>{
  let posted=false;
  const upload=()=>{posted=true;};
  const ctrl=new AbortController();
  const missing={call:async()=>({account:{type:'apiKey'}})};
  await assert.rejects(transcribe(samples,null,missing,upload),/登录/);
  const client=login();
  const call=client.call;
  client.call=async(...args)=>{ctrl.abort();return call(...args);};
  await assert.rejects(transcribe(samples,ctrl.signal,client,upload),{name:'AbortError'});
  assert.equal(posted,false);
});
test('waveform energy and PCM come from the same microphone samples',()=>{
  const received=[];
  class Processor { port={postMessage:item=>received.push(item)}; }
  let Recorder;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../app/voice-worklet.js'),'utf8'),
    {AudioWorkletProcessor:Processor,registerProcessor:(name,cls)=>Recorder=cls});
  const mic=new Recorder();
  for(const level of [0,0.5,-0.25])for(let i=0;i<5;i++)mic.process([[new Float32Array(128).fill(level)]]);
  assert.deepEqual(received.map(item=>item.rms),[0,0.5,0.25]);
  assert.deepEqual(received.map(item=>item.pcm[0]),[0,16383,-8191]);
});
