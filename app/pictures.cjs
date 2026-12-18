'use strict';
const https=require('node:https'),dns=require('node:dns'),net=require('node:net');

// Filter the DNS answers passed to the actual socket, also on redirects.
const reserved=new net.BlockList();
for(const cidr of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16',
  '172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16',
  '198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3']){
  const [address,bits]=cidr.split('/');
  reserved.addSubnet(address,Number(bits));
}
const globalV6=new net.BlockList();
globalV6.addSubnet('2000::',3,'ipv6');
for(const [prefix,bits] of [['2001::',23],['2001:db8::',32],['2002::',16],['3fff::',20]])
  reserved.addSubnet(prefix,bits,'ipv6');
function publicAddress(ip){
  if(net.isIPv4(ip))return !reserved.check(ip);
  return net.isIPv6(ip)&&globalV6.check(ip,'ipv6')&&!reserved.check(ip,'ipv6');
}
function lookup(host,opts,done){
  dns.lookup(host,{all:true,family:opts.family||0},(error,records)=>{
    if(error)return done(error);
    const allowed=records.filter(r=>publicAddress(r.address));
    if(!allowed.length)return done(Error('非公网地址'));
    if(opts.all)return done(null,allowed);
    done(null,allowed[0].address,allowed[0].family);
  });
}
function pictureURL(raw){
  if(typeof raw!=='string'||raw.length>4096)throw Error('无效的图片链接');
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.port||net.isIP(u.hostname)||
    !/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(u.hostname)||/\.(localhost|local|internal|lan|home|onion)$/i.test(u.hostname))
    throw Error('只支持公开 HTTPS 图片');
  u.hash='';
  return u;
}
function open(url,signal){
  return new Promise((resolve,reject)=>{
    https.get(url,{lookup,agent:false,signal,headers:{'User-Agent':'Gembody/'+require('./package.json').version,Accept:'image/*'}},resolve)
      .on('error',reject);
  });
}
async function loadPicture(raw,get=open){
  const limit=8*1024*1024,signal=AbortSignal.timeout(10000);
  let url=pictureURL(raw);
  for(let i=0;i<=3;i++){
    const res=await get(url,signal);
    try{
      if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){
        url=pictureURL(new URL(res.headers.location,url).href);
        continue;
      }
      const type=(res.headers['content-type']||'').split(';')[0].trim().toLowerCase();
      if(res.statusCode!==200||!/^image\/(jpeg|png|webp|gif|avif)$/.test(type)||
        Number(res.headers['content-length'])>limit)throw Error('图片不可用');
      let size=0;
      const buffers=[];
      for await(const chunk of res){
        size+=chunk.length;
        if(size>limit)throw Error('图片太大');
        buffers.push(chunk);
      }
      if(!size)throw Error('空图片');
      return 'data:'+type+';base64,'+Buffer.concat(buffers).toString('base64');
    }finally{res.destroy();}
  }
  throw Error('图片跳转过多');
}
module.exports={loadPicture,publicAddress,pictureURL};
