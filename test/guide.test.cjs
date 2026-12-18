'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {findGuide,loadGuide}=require('../app/guide.cjs');
const question='呃，给我看一眼这个药水长什么样子。';
const page='https://sandbox.wiki.gg/wiki/Mint';
const article='[薄荷]('+page+')';
const ref=findGuide(question,article);
test('show an item reference without needing an explicit picture request and honor opt-outs',()=>{
  for(const q of [question,'这个怎么拿？','薄荷在哪？','配方是什么','不要使用生成图片，给我原图'])assert.deepEqual(findGuide(q,article),ref,q);
  for(const q of ['只要文字','不要配图','不用图，描述下长什么样','别联网，来张图'])assert.equal(findGuide(q,article),undefined,q);
  assert.deepEqual(ref,{image:false,url:page,label:'薄荷'});
  assert.equal(findGuide(question,'\x60\x60\x60\n'+article+'\n\x60\x60\x60'),undefined);
  for(const url of [page+'?a=b','https://sandbox.wiki.gg.evil.org/wiki/A','https://127.0.0.1/wiki/A',
    'https://u@sandbox.wiki.gg/wiki/A','https://sandbox.wiki.gg:8443/wiki/A','https://sandbox.wiki.gg/wiki/A%2FB']){
    assert.equal(findGuide(question,'[薄荷]('+url+')'),undefined);
  }
});
const html=src=>new Response('<table class="item infobox"><img src="'+src+'"></table>',{headers:{'content-type':'text/html; charset=utf-8'}});
test('preview uses the matching item on the same host and no credentials',async()=>{
  const calls=[];
  const item=await loadGuide(ref,async(url,options)=>{
    calls.push(url.href);
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    assert.equal(options.referrerPolicy,'no-referrer');
    if(calls.length===1)return html('/images/Mint.png?ab12');
    return new Response(Buffer.from('sample'),{headers:{'content-type':'image/png'}});
  });
  assert.deepEqual(calls,[page,'https://sandbox.wiki.gg/images/Mint.png?ab12']);
  assert.equal(item.url,'data:image/png;base64,c2FtcGxl');
  assert.equal(item.source,page);
  for(const src of ['/images/Logo.png','https://other.wiki.gg/images/Mint.png','http://localhost/Mint.png','/images/Mint.svg']){
    assert.equal(await loadGuide(ref,async url=>{assert.equal(url.href,page);return html(src);}),undefined);
  }
});
test('one direct image takes precedence, oversized and non-image responses fail closed',async()=>{
  const image=findGuide(question,article+' ![图](https://sandbox.wiki.gg/images/Mint.png)');
  assert.equal(image.image,true);
  for(const headers of [{'content-type':'text/html'},{'content-type':'image/png','content-length':'9999999'}]){
    await assert.rejects(loadGuide(image,async()=>new Response('x',{headers})),/No preview/);
  }
});
