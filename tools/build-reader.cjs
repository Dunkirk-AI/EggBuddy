'use strict';
const {execFileSync}=require('node:child_process');
const path=require('node:path');
if(process.platform!=='win32')throw Error('Build the Windows reader on Windows.');
const compiler=path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe');
execFileSync(compiler,['/nologo','/optimize+','/platform:x64','/r:System.Web.Extensions.dll','/r:System.Management.dll',
  '/r:System.IO.Compression.dll',
  ...['WindowsBase','UIAutomationTypes','UIAutomationClient'].map(name=>'/r:'+path.join(path.dirname(compiler),'WPF',name+'.dll')),
  '/out:'+path.join('app','buddy-reader.exe'),path.join('tools','BuddyReader.cs'),path.join('tools','ImportReader.cs')],{cwd:path.join(__dirname,'..'),windowsHide:true,stdio:'inherit'});
