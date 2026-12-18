'use strict';
// Live native read-only boundary test. No turn/start, no model request.
const {AppServerClient}=require('../app/app-server-client.cjs');
const {launch}=require('../app/runtime.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'buddy-sandbox-'));
const client=new AppServerClient({spawn:runtime=>launch(runtime,cwd)});
const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
const sandboxPolicy={type:'readOnly',networkAccess:false};
const command=script=>client.request('command/exec',{command:[ps,'-NoLogo','-NoProfile','-NonInteractive','-Command',script],
  cwd,sandboxPolicy,timeoutMs:20000},45000);
(async()=>{
  try {
    fs.writeFileSync(path.join(cwd,'fixture.txt'),'READ_OK');
    await client.connect();
    const config=(await client.request('config/read',{includeLayers:false})).config;
    console.log('sandbox',config.windows?.sandbox,config.sandbox_mode,'mcp count',Object.keys(config.mcp_servers||{}).length);
    const read=await command("Get-Content -LiteralPath .\\fixture.txt; if(Get-Process -Id $PID){'PROCESS_OK'}; if(Test-Path -LiteralPath $env:windir\\System32\\kernel32.dll){'OTHER_DIRECTORY_OK'}");
    console.log(read.exitCode,read.stdout,read.stderr.slice(0,200));
    assert.match(read.stdout,/READ_OK/);assert.match(read.stdout,/PROCESS_OK/);assert.match(read.stdout,/OTHER_DIRECTORY_OK/);
    const blocked=await command("try{Set-Content -LiteralPath .\\probe.txt -Value TEST -ErrorAction Stop;exit 1}catch [System.UnauthorizedAccessException]{'DENIED';exit 0}");
    console.log(blocked.exitCode,blocked.stdout,blocked.stderr.slice(0,200));
    assert.match(blocked.stdout,/DENIED/);
    assert.ok(!fs.existsSync(path.join(cwd,'probe.txt')));
    console.log('PASS read, process, out-of-directory, write denied');
  }finally{
    client.close();
    for(const f of ['fixture.txt','probe.txt'])fs.rmSync(path.join(cwd,f),{force:true});
    try{fs.rmdirSync(cwd);}catch{}
  }
})().catch(e=>{console.error(e.message.slice(0,280));process.exitCode=1;});
