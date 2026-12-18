'use strict';
// Keep the base64 payload well below the app-server frame limit, including IPC overhead.
const maxImages=10, maxLength=24*1024*1024;
class Attachments{
  items=[];
  previous=[];
  sequence=0;
  append(url){
    if(this.items.length>=maxImages)throw Error('每轮最多添加 10 张图片，请先移除一张。');
    if(typeof url!=='string'||url.length>maxLength||this.items.reduce((sum,i)=>sum+i.url.length,url.length)>maxLength)
      throw Error('图片总量过大，请减少图片或关闭高清截图。');
    if(!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(url))throw Error('图片格式无法识别。');
    this.items.push({id:++this.sequence,url});
  }
  remove(id){this.items=this.items.filter(item=>item.id!==id);}
  take(){
    this.previous=this.items;
    this.items=[];
    return this.previous.map(item=>item.url);
  }
  restore(){
    if(!this.items.length){this.items=this.previous;this.previous=[];}
  }
  clear(){this.items=[];this.previous=[];}
}
module.exports={Attachments};
