'use strict';
// Render the existing desktop companion once, at large scale, into Windows icon frames.
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'build');
const sizes=[16,20,24,32,40,48,64,96,128,256];
app.setPath('userData',path.join(root,'dist','icon-profile'));
app.whenReady().then(async()=>{
  const window=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true}});
  await window.loadURL('about:blank');
  await window.webContents.executeJavaScript(fs.readFileSync(path.join(root,'app','agent-ball.js'),'utf8'));
  const frames=await window.webContents.executeJavaScript('('+render.toString()+')('+JSON.stringify(sizes)+')');
  const pngs=frames.map(src=>Buffer.from(src.split(',')[1],'base64'));
  const head=Buffer.alloc(6+16*pngs.length);
  head.writeUInt16LE(1,2);
  head.writeUInt16LE(pngs.length,4);
  let offset=head.length;
  pngs.forEach((png,i)=>{
    const pos=6+i*16;
    head[pos]=head[pos+1]=sizes[i]%256;
    head.writeUInt16LE(1,pos+4);
    head.writeUInt16LE(32,pos+6);
    head.writeUInt32LE(png.length,pos+8);
    head.writeUInt32LE(offset,pos+12);
    offset+=png.length;
  });
  fs.mkdirSync(output,{recursive:true});
  fs.writeFileSync(path.join(output,'icon.ico'),Buffer.concat([head,...pngs]));
  fs.writeFileSync(path.join(output,'icon.png'),pngs.at(-1));
  app.exit(0);
}).catch(err=>{console.error(err);app.exit(1);});

async function render(sizes){
  const pet=document.createElement('agent-ball');
  pet.setAttribute('paused','');
  pet.setAttribute('state','idle');
  pet.setAttribute('skin','openai');
  pet.style.width='600px';
  document.body.append(pet);
  await pet.logo.decode();
  pet.phase=0;
  pet.draw();
  const source=pet.shadowRoot.querySelector('canvas');
  return sizes.map(size=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const context=canvas.getContext('2d');
    context.imageSmoothingQuality='high';
    context.filter='grayscale(1)';
    context.drawImage(source,(source.width-source.height)/2,0,source.height,source.height,0,0,size,size);
    return canvas.toDataURL('image/png');
  });
}
