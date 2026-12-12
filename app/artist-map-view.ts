type Size={width:number;height:number};
type MapArea=Size&{regions:{left:number;right:number;bottom:number}[]};
type MapView={x:number;y:number;zoom:number};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));

// xMidYMid meet uses one scale on both axes, even when min-height adds space.
export function mapViewport(box:Size,rect:Size){
 if(!rect.width||!rect.height)return {...box,scale:1};
 const scale=Math.min(rect.width/box.width,rect.height/box.height);
 return {width:rect.width/scale,height:rect.height/scale,scale};
}

export function mapHome(area:Size){
 return {x:area.width/2,y:area.height/2,zoom:1};
}

// Store the point under the centre of the SVG in unscaled map coordinates.
export function boundMapView(area:MapArea,viewport:Size,view:MapView){
 const halfWidth=Math.min(viewport.width/view.zoom,area.width)/2;
 const halfHeight=Math.min(viewport.height/view.zoom,area.height)/2;
 const x=clamp(view.x,halfWidth,area.width-halfWidth);
 let maxY=halfHeight;
 // Short columns leave an empty lower corner. Ease out the extra travel from
 // taller sections as they leave the viewport, without snapping between columns.
 for(const region of area.regions){
  const overlap=Math.min(x+halfWidth,region.right)-Math.max(x-halfWidth,region.left);
  const weight=clamp(overlap/Math.min(halfWidth,(region.right-region.left)/2),0,1);
  maxY=Math.max(maxY,halfHeight+weight*(region.bottom-2*halfHeight));
 }
 const y=clamp(view.y,halfHeight,maxY);
 return x===view.x&&y===view.y?view:{x,y,zoom:view.zoom};
}

export function zoomMap(area:MapArea,viewport:Size,view:MapView,requested:number,offsetX=0,offsetY=0){
 const zoom=clamp(requested,.5,3);
 const delta=1/view.zoom-1/zoom;
 return boundMapView(area,viewport,{x:view.x+offsetX*delta,y:view.y+offsetY*delta,zoom});
}
