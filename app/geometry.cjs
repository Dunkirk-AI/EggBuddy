'use strict';
const limit = (value,min,max)=>Math.max(min,Math.min(value,max));
const petSize = {width:96,height:76};
function keepPet({x,y},area) {
  return {x:limit(x,area.x,area.x+area.width-petSize.width),
    y:limit(y,area.y,area.y+area.height-petSize.height),...petSize};
}
function panelBounds(pet,area,expanded,attached,picking=false) {
  const width = Math.min(expanded ? 464 : 366,area.width);
  const height = Math.min(expanded ? 622 : picking ? 400 : attached ? 236 : 164,area.height);
  const left = pet.x - width, right = pet.x + pet.width;
  let x = left>=area.x ? left : right;
  let y = pet.y + pet.height - height;
  if (x+width>area.x+area.width) {
    x = pet.x - Math.round((width-pet.width)/2);
    y = pet.y - area.y > area.height/2 ? pet.y-height : pet.y+pet.height;
  }
  return {x:limit(x,area.x,area.x+area.width-width),
          y:limit(y,area.y,area.y+area.height-height),width,height};
}
function centerBounds(area) {
  const width=Math.min(1024,Math.round(area.width*.82),area.width-24);
  const height=Math.min(780,Math.round(area.height*.84),area.height-24);
  return {width,height,x:area.x+Math.round((area.width-width)/2),y:area.y+Math.round((area.height-height)/2)};
}
module.exports = {keepPet, panelBounds, petSize,centerBounds};
