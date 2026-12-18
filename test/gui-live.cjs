'use strict';
// Opt-in packaged test. Send a fixed image through the normal renderer, IPC, and Codex path.
const {app, BrowserWindow, screen, nativeImage, desktopCapturer, globalShortcut} = require('electron');
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const log=line=>fs.appendFileSync(path.join(root,'live-result.log'),line+'\n');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
if (!process.argv.includes('--send-fixture')) throw Error('Requires --send-fixture');
app.setPath('appData',root);
const {AppServerClient}=require('./app-server-client.cjs');
const call=AppServerClient.prototype.call;
AppServerClient.prototype.call=async function(method,params,timeout){
  if (method==='turn/start') {
    assert.equal(params.input[0].text,'只用一个阿拉伯数字回答图中蓝色方块的数量。');
    assert.equal(params.input[1].url,fixtureURL);
  }
  const result=await call.call(this,method,params,timeout);
  log(method+' '+(params.model || result.model || ''));
  return result;
};
let fixtureURL;
desktopCapturer.getSources=async()=>{
  const thumbnail=nativeImage.createFromPath(path.join(__dirname,'fixture.png'));
  fixtureURL='data:image/jpeg;base64,'+thumbnail.toJPEG(92).toString('base64');
  return screen.getAllDisplays().map(d=>({display_id:String(d.id),thumbnail}));
};
globalShortcut.register=()=>false;
require('./main.cjs');
async function until(condition,limit=5000) {
  for (const end=Date.now()+limit;Date.now()<end;) {
    if (await condition()) return;
    await sleep(100);
  }
  throw Error('timeout');
}
async function run(){
  await until(()=>BrowserWindow.getAllWindows().some(w=>w.isVisible()));
  const all=BrowserWindow.getAllWindows();
  const panel=all.find(w=>w.webContents.getURL().endsWith('panel.html'));
  const pet=all.find(w=>w.webContents.getURL().endsWith('pet.html'));
  const js=code=>panel.webContents.executeJavaScript(code);
  const toggle=()=>pet.webContents.executeJavaScript("buddy.act('begin');buddy.act('end')");
  await toggle();
  await until(()=>panel.isVisible());
  await js("document.querySelector('#capture').click()");
  await until(()=>js("document.querySelector('.zoom img')?.naturalWidth>0"));
  await js("const q=document.querySelector('#prompt');q.value='只用一个阿拉伯数字回答图中蓝色方块的数量。';q.dispatchEvent(new Event('input'));document.querySelector('#send').click()");
  await until(()=>js("document.querySelector('.answer')!==null && !document.body.classList.contains('busy')"),90000);
  if(!panel.isVisible()) await toggle();
  await until(()=>panel.isVisible());
  const error=await js("document.querySelector('.problem')?.textContent");
  if(error)throw Error(error.slice(0,180));
  const answer=await js("document.querySelector('.answer').textContent.trim()");
  assert.match(answer,/^2[。.]?$/);
  log('PASS synthetic screenshot -> turn -> visible answer 2');
}
app.whenReady().then(run).then(()=>app.quit(),err=>{log('ERROR '+err.message.slice(0,200));app.quit();});
