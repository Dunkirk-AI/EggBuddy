'use strict';
const {contextBridge,ipcRenderer}=require('electron');
if(process.isMainFrame)contextBridge.exposeInMainWorld('buddy',{
  call:(action,data)=>ipcRenderer.invoke('library',action,data),
  act:(action,data)=>ipcRenderer.send('action',action,data),
  listen:fn=>ipcRenderer.on('update',(_,event)=>fn(event.kind,event.data))
});
