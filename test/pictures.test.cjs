'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Readable}=require('node:stream');
const {publicAddress,pictureURL,loadPicture}=require('../app/pictures.cjs');
const {Library}=require('../app/library.cjs');
const image='https://cdn.example.com/item.png';
test('only public addresses are eligible for remote pictures',()=>{
  for(const host of ['0.0.0.0','127.0.0.1','192.168.1.1','172.16.0.1','10.0.0.1','169.254.169.254','224.1.2.3',
    'fc00::1','::ffff:127.0.0.1','fe80::1','::1','2002:7f00:1::','2001:db8::1'])assert.equal(publicAddress(host),false,host);
  assert.ok(publicAddress('1.1.1.1'));
  assert.ok(publicAddress('2606:4700:4700::1111'));
  for(const s of ['http://example.com/a','file:///x','https://a.local','https://127.1','https://user@cdn.com','https://cdn.com:8443','https://[::1]'])assert.throws(()=>pictureURL(s));
});
function reply(headers,status=200,body='fixture'){
  return Object.assign(Readable.from([Buffer.from(body)]),{statusCode:status,headers});
}
test('validate each redirect and reject documents and oversized images',async()=>{
  const calls=[];
  assert.equal(await loadPicture(image,async url=>{
    calls.push(url.href);
    return calls.length===1?reply({location:'/art.webp'},302):reply({'content-type':'image/webp'});
  }),'data:image/webp;base64,Zml4dHVyZQ==');
  assert.deepEqual(calls,[image,'https://cdn.example.com/art.webp']);
  await assert.rejects(loadPicture(image,async()=>reply({location:'https://127.0.0.1'},301)),/HTTPS/);
  for(const headers of [{'content-type':'text/html'},{'content-type':'image/svg+xml'},{'content-type':'image/png','content-length':'9999999'}])
    await assert.rejects(loadPicture(image,async()=>reply(headers)));
  await assert.rejects(loadPicture(image,async()=>reply({'content-type':'image/png'},200,Buffer.alloc(8388609))));
});
test('auto pictures default on, persist opt-out independently from search',()=>{
  const l=new Library(__dirname,{});
  l.store=()=>{};
  assert.equal(l.public().autoPictures,true);
  l.configure({provider:'codex',autoPictures:false,webSearch:true});
  assert.equal(l.public().autoPictures,false);
  assert.equal(l.public().webSearch,true);
});
