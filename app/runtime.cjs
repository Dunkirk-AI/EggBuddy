'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawn,execFile} = require('node:child_process');
const {promisify}=require('node:util');

function resolveRuntime(env=process.env,installed='',exists=p=>fs.statSync(p,{throwIfNoEntry:false})?.isFile()) {
  const dirs=(env.PATH||'').split(path.delimiter);
  const desktop=dirs.filter(dir=>/[\\/]OpenAI\.Codex_[^\\/]+[\\/]app[\\/]resources[\\/]?$/i.test(dir));
  const paths = [
    env.CODEX_BIN, env.CODEX_APP_RUNTIME_CLI_PATH,
    installed && path.join(installed,'app/resources/codex.exe'),
    ...desktop.map(dir=>path.join(dir,'codex.exe')),
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs/OpenAI/Codex/bin/codex.exe'),
    ...dirs.map(dir => path.join(dir, 'codex.exe'))
  ];
  const file = paths.find(p => p && path.isAbsolute(p) && exists(p));
  return {found:!!file, file};
}
// A normal Start menu launch may have only the older standalone CLI in PATH.
async function desktopRuntime(){
  const local=resolveRuntime();
  if(process.platform!=='win32'||local.file && [process.env.CODEX_BIN,process.env.CODEX_APP_RUNTIME_CLI_PATH].includes(local.file))return local;
  try{
    const ps=path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe');
    const {stdout}=await promisify(execFile)(ps,['-NoProfile','-NonInteractive','-Command',
      '[Console]::OutputEncoding=[Text.Encoding]::UTF8; (Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation'],
      {windowsHide:true,encoding:'utf8',timeout:5500});
    if(stdout.trim())return resolveRuntime(process.env,stdout.trim());
  }catch{}
  return local;
}

function launch(runtime, cwd) {
  if (!runtime.found) throw Error('找不到 Codex。请安装并登录 Codex，或把 CODEX_BIN 指向 codex.exe。');
  // Bound this app-server process only. Keep desktop integrations and hooks outside the agent sandbox.
  return spawn(runtime.file, ['app-server','--listen','stdio://',
    '-c','sandbox_mode="read-only"','-c','approval_policy="never"','-c','mcp_servers={}',
    '-c','features.image_generation=false',
    '--disable','hooks','--disable','plugins','--disable','apps','--disable','computer_use'], {
    windowsHide:true, cwd, stdio:'pipe', env:{...process.env,NO_COLOR:'1'}
  });
}
module.exports = {resolveRuntime,desktopRuntime,launch};
