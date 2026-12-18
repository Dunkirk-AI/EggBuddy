'use strict';

// Only describe the renderer for a request to mark the current screenshots.
function annotationHint(text,count){
  if(!count||/(?:不用|不要|别|无需).{0,5}(?:画|标注|标记|圈)|只(?:要|用)文字/.test(text))return '';
  if(!/画(?:个|一下|出|条|上|下|到|在|一|图|路线)|标(?:一下|出|到|在|记|注|上|个|下)|圈(?:一下|出|上|起|个)|划(?:一下|出|条)|(?:截图|图上|图里).{0,12}[画圈标]|annotate|draw (?:on|a line)|mark (?:it|on)/i.test(text))return '';
  return '仅在用户明确要求在本轮所附截图上画线或标记时，客户端支持直接叠加矢量线段。先给简短文字结论。每张要标的图各附一个标记为 gb-overlay 的 Markdown 围栏，内部为 JSON，格式 {"image":1,"lines":[{"label":"路线","points":[[x,y],[x,y]]}]}。image 是本轮图片的序号，从 1 起，本轮共 '+count+' 张。按各图原始内容独立定位，左上角为 [0,0]，右下为 [1000,1000]，x 向右、y 向下。每图最多 5 条折线，每条 2 到 48 个点，圈选请闭合。不生成新图片，不用表格代替原图标注。若图像不清或无法定位，请明确说明，不猜测坐标。';
}
module.exports={annotationHint};
