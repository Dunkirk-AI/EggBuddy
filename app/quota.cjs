'use strict';
const {createHash}=require('node:crypto');

// Either window may be the weekly one. Do not substitute a model-specific bucket.
function weekly(data){
  const bucket=data?.rateLimitsByLimitId?.codex??data?.rateLimits;
  if(!bucket || bucket.limitId && bucket.limitId!=='codex')return null;
  const w=[bucket.primary,bucket.secondary].find(v=>v?.windowDurationMins===10080);
  if(!w || !Number.isFinite(w.usedPercent) || w.usedPercent<0 || w.usedPercent>100)return null;
  return {used:w.usedPercent,reset:Number.isSafeInteger(w.resetsAt)&&w.resetsAt>0?w.resetsAt:null};
}

class Quota {
  constructor(client,library){
    this.client=client;
    this.library=library;
    this.stat=library.load('weekly',null);
  }
  async read(account){
    try{
      const [identity,data]=await Promise.all([
        account?{account}:this.client.call('account/read',{refreshToken:false},4500),
        this.client.call('account/rateLimits/read',{excludeResetCreditDetails:true},4500)
      ]);
      const a=identity.account;
      const w=weekly(data);
      if(a?.type!=='chatgpt'||!w)return null;
      const key=a.email&&w.reset?createHash('sha256').update(JSON.stringify([a.email,a.workspaceName,a.planType,w.reset])).digest('hex'):null;
      return {...w,key};
    }catch{return null;}
  }
  view(snapshot){
    if(!snapshot)return null;
    const {used,reset,key}=snapshot;
    const match=key && this.stat?.key===key;
    return {used,reset,points:match?this.stat.points:0,rounds:match?this.stat.rounds:0};
  }
  begin(){
    // Collect concurrently with inference. Adjacent turns share a boundary when
    // the previous post-turn read is still pending.
    this.before=this.pending||this.read();
  }
  async end(){
    const before=this.before;
    this.before=null;
    if(!before)return null;
    const after=this.pending=this.read();
    const [a,b]=await Promise.all([before,after]);
    if(this.pending===after)this.pending=null;
    if(!a?.key || a.key!==b?.key || b.used<a.used || b.reset*1000<=Date.now())return this.view(b);
    if(this.stat?.key!==b.key)this.stat={key:b.key,points:0,rounds:0};
    this.stat.points+=b.used-a.used;
    this.stat.rounds++;
    try{this.library.store('weekly',this.stat);}catch{/* Continue in memory. */}
    return this.view(b);
  }
}
module.exports={Quota,weekly};
