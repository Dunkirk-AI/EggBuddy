'use strict';
// Explicit integration probe. Only a synthetic test image and a fixed prompt leave this process.
const {Chat,threadOptions} = require('../app/chat.cjs');
const {createReader}=require('../app/reader.cjs');
const fs = require('node:fs'),path = require('node:path'),os = require('node:os');
const cwd = fs.mkdtempSync(path.join(os.tmpdir(),'buddy-probe-'));
const chat = new Chat(cwd,event=>{
  if (event.kind === 'text'||event.kind==='activity') return;
  console.log(event.kind,event.text?.slice(0,150));
  chat.reset();
  process.exitCode = event.kind==='done' ? 0 : 1;
});
(async()=>{
  try {
    const {account} = await chat.client.call('account/read',{refreshToken:false});
    console.log('Account:',account?.type || 'none');
    if (!process.argv.includes('--send')) {
      const opts=threadOptions(cwd,undefined,false,createReader(cwd));
      const result = await chat.client.call('thread/start',opts,45000);
      console.log('Ephemeral:',result.thread.ephemeral,'sandbox:',result.sandbox?.type,'tools:',opts.dynamicTools.map(t=>t.name));
      chat.reset();
      return;
    }
    const testImage = fs.readFileSync(path.join(__dirname,'fixture.png')).toString('base64');
    await chat.send('只回答图中有几个蓝色方块。','data:image/png;base64,'+testImage);
  } catch (err) {
    console.error(err.message.slice(0,200));
    chat.reset();
    process.exitCode = 1;
  }
})();
