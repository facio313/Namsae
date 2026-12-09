/** Paint one smoothly scaled colour sample per ground cell beneath the contour ink. */
export function terrainWash(ctx,{left,top,width,height,step,colorAt}){
  const swatch=document.createElement('canvas');
  swatch.width=Math.ceil(width/step);swatch.height=Math.ceil(height/step);
  const pen=swatch.getContext('2d');
  for(let j=0;j<swatch.height;j++)for(let i=0;i<swatch.width;i++){
    pen.fillStyle=colorAt(left+(i+.5)*step,top+(j+.5)*step);
    pen.fillRect(i,j,1,1);
  }
  ctx.save();ctx.imageSmoothingEnabled=true;
  ctx.drawImage(swatch,left,top,width,height);ctx.restore();
}

/** Draw elevation contours in the map's existing ground-coordinate transform. */
export function terrainContours(ctx,{left,top,width,height,step,levels,elevation,ink,lineWidth=.075,opacity=.55}){
  const columns=Math.ceil(width/step)+1,rows=Math.ceil(height/step)+1;
  const heights=Array.from({length:rows},(_,j)=>
    Array.from({length:columns},(_,i)=>elevation(left+i*step,top+j*step)));
  ctx.save();
  ctx.strokeStyle=ink;ctx.lineWidth=lineWidth;ctx.globalAlpha=opacity;
  for(const level of levels){
    ctx.beginPath();
    for(let j=0;j<rows-1;j++)for(let i=0;i<columns-1;i++){
      const topLeft=heights[j][i],topRight=heights[j][i+1];
      const bottomRight=heights[j+1][i+1],bottomLeft=heights[j+1][i];
      if((topLeft<level&&topRight<level&&bottomRight<level&&bottomLeft<level)||
        (topLeft>=level&&topRight>=level&&bottomRight>=level&&bottomLeft>=level))continue;
      const values=[topLeft,topRight,bottomRight,bottomLeft];
      const x=left+i*step,z=top+j*step;
      const corners=[[x,z],[x+step,z],[x+step,z+step],[x,z+step]];
      let entering=true;
      for(let k=0;k<4;k++){
        const next=(k+1)%4;
        if((values[k]<level)===(values[next]<level))continue;
        const t=(level-values[k])/(values[next]-values[k]);
        const xx=corners[k][0]+(corners[next][0]-corners[k][0])*t;
        const zz=corners[k][1]+(corners[next][1]-corners[k][1])*t;
        if(entering)ctx.moveTo(xx,zz);else ctx.lineTo(xx,zz);
        entering=!entering;
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}
