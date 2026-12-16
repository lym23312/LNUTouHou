import { bath, bathDoor, columns, exitDoor, galleryEdge, groveTrees, lowerFurniture, main, opening, outsideDoor, partition, porchGate, stairs, study, upper, upperFurniture } from './museum-plan';
import { alongBridge, bridgeEnd, bridgeLocal, bridgePoint, bridgeStart, garden, lanterns, outdoors, threshold, trailEnd, trailHalfWidth } from './museum-trail';

export type Foot = {x:number; y:number; z:number};
export type Pose = Foot & {yaw:number; pitch:number};

export const views: Pose[] = [
  {x:-3.12, y:0, z:2.06, yaw:1.045, pitch:.047},
  {x:7.83, y:upper, z:.85, yaw:2.915, pitch:-.073},
  {x:-10.32, y:0, z:-1.48, yaw:-.355, pitch:-.184},
  {x:-18.08,y:0,z:3.15,yaw:-1.72,pitch:-.068},
  {x:4.05,y:0,z:3.43,yaw:2.245,pitch:-.11},
  {x:.88,y:upper,z:4.43,yaw:-2.04,pitch:-.16},
  {x:-2.62,y:0,z:-4.72,yaw:-1.04,pitch:-.087},
  {x:-19.86,y:0,z:.82,yaw:-1.015,pitch:-.087},
  {x:-21.35,y:0,z:-4.13,yaw:0,pitch:-.20},
  {x:-13.43,y:0,z:-4.25,yaw:-.227,pitch:-.014},
  {x:-13.35,y:0,z:0,yaw:-Math.PI/2,pitch:-.055},
  {x:-10.29,y:0,z:1.34,yaw:.44,pitch:-.738},
  {x:-7.03,y:0,z:-9.26,yaw:-.28,pitch:-.032},
  {x:-10.7,y:0,z:-17.55,yaw:-.80,pitch:-.055},
  {...bridgePoint(-5.16),y:0,yaw:-2.08,pitch:-.056},
  {...bridgePoint(5.18),y:0,yaw:-2.17,pitch:-.24},
];
export function areaAt(p:Foot) {
  if(outdoors(p.x,p.z)) {
    if(alongBridge(p.x,p.z))return bridgeLocal(p.x,p.z).d>bridgeEnd-.42 ? 15 : 14;
    if(p.z < -21)return 14;
    return p.z<-15 && p.x<-7 ? 13 : 12;
  }
  if (p.x<study.west) return p.z<bath.north ? 8 : p.z<partition.z ? 7 : 3;
  if (p.x<main.west) {
    if(p.x<-12.8 && p.z<-3.6)return 9;
    if(p.x<-13 && Math.abs(p.z)<1.7)return 10;
    if(p.x>-11 && p.x<-9.1 && p.z>-.96 && p.z<1.57)return 11;
    return 2;
  }
  if (p.y>=upper/2) return p.x<2.25 && p.z>galleryEdge ? 5 : 1;
  if (p.x>3.85 && p.z>3.05) return 4;
  if (p.x<-2.4 && p.z<-3.28) return 6;
  return 0;
}

const { min, max, hypot, sin, cos, atan2 } = Math;
const clamp=(x:number,lo:number,hi:number)=>max(lo,min(hi,x));
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const distance=(a:Foot,b:Foot)=>hypot(a.x-b.x,a.y-b.y,a.z-b.z);
type Bounds = {west:number;east:number;north:number;south:number};
const inset=(r:Bounds,d:number)=>({west:r.west+d,east:r.east-d,north:r.north+d,south:r.south-d});
const around=({x,z,radius}:typeof columns[number])=>({
  west:x-radius-.37,east:x+radius+.37,north:z-radius-.37,south:z+radius+.37,
});
const inside=(p:Foot,r:Bounds)=>p.x>=r.west && p.x<=r.east && p.z>=r.north && p.z<=r.south;

function clip(a:Foot,b:Foot,r:Bounds) {
  const dx=b.x-a.x,dz=b.z-a.z;
  if(!dx && (a.x<r.west || a.x>r.east))return;
  if(!dz && (a.z<r.north || a.z>r.south))return;
  const x1=dx?(r.west-a.x)/dx:0, x2=dx?(r.east-a.x)/dx:1;
  const z1=dz?(r.north-a.z)/dz:0, z2=dz?(r.south-a.z)/dz:1;
  const start=max(0,min(x1,x2),min(z1,z2)), end=min(1,max(x1,x2),max(z1,z2));
  if(start<=end)return {start,end};
}

function deck(y:number, floors:Bounds[], obstacles:Bounds[]) {
  const walkable=floors.map(f=>inset(f,-1e-6));
  const solid=obstacles.map(f=>inset(f,1e-6));
  const contains=(p:Foot)=>walkable.some(f=>inside(p,f))&&!solid.some(f=>inside(p,f));
  const corners=[...floors,...obstacles].flatMap(({west,east,north,south})=>[
    {x:west,y,z:north},{x:west,y,z:south},{x:east,y,z:north},{x:east,y,z:south}
  ]).filter(contains);
  function clear(a:Foot,b:Foot) {
    if(solid.some(r=>clip(a,b,r)))return false;
    let t=0;
    const sections=walkable.map(r=>clip(a,b,r)).filter(s=>s!==undefined).sort((p,q)=>p.start-q.start);
    for (const section of sections) {
      if (section.start>t)return false;
      t=max(t,section.end);
    }
    return t>=1;
  }
  const graph=corners.map(a=>corners.map(b=>clear(a,b)?distance(a,b):Infinity));

  function path(a:Foot,b:Foot) {
    if(clear(a,b))return [a,b];
    const costs=corners.map(v=>clear(a,v)?distance(a,v):Infinity);
    const prior=corners.map(()=>-1);
    const visited=new Set<number>();
    let end=-1, length=Infinity;
    while (true) {
      let next=-1;
      for (let i=0;i<corners.length;i++) {
        if (!visited.has(i) && costs[i]<(next<0?length:costs[next]))next=i;
      }
      if(next<0)break;
      visited.add(next);
      const finish=costs[next]+distance(corners[next],b);
      if(finish<length && clear(corners[next],b)) {length=finish;end=next;}
      for(let i=0;i<corners.length;i++) {
        const cost=costs[next]+graph[next][i];
        if(cost<costs[i]) {costs[i]=cost;prior[i]=next;}
      }
    }
    if(end===-1)throw new Error('展厅内没有连通的步行路线');
    const steps=[b];
    while(end!==-1) {steps.unshift(corners[end]);end=prior[end];}
    return [a,...steps];
  }

  function nearest(p:Foot) {
    const choices= floors.map(r=>({x:clamp(p.x,r.west,r.east),y,z:clamp(p.z,r.north,r.south)}));
    for(const b of obstacles) {
      if(inside(p,b)) choices.push({x:b.west,y,z:p.z},{x:b.east,y,z:p.z},{x:p.x,y,z:b.north},{x:p.x,y,z:b.south});
    }
    return choices.concat(corners).filter(contains).sort((a,b)=>distance(a,p)-distance(b,p))[0];
  }
  return {contains,path,nearest};
}

const margin=.40;
const pavilionEdge=main.west-.42-margin;
const west=stairs.start, east=stairs.end;
const landing={north:stairs.north+margin,south:stairs.south-margin};
const mid=(stairs.north+stairs.south)/2;
const bottom={x:west,y:0,z:mid}, top={x:east,y:upper,z:mid};
const ground=deck(0,[
  inset(main,margin), {...inset(study,margin), east:pavilionEdge},
  {west:porchGate.west+.27,east:main.west+margin,north:exitDoor.north+.32,south:exitDoor.south-.32},
  {west:porchGate.west+.32,east:porchGate.east-.32,north:-10.55,south:-6.36},
  ...garden,
  {west:study.west-.72,east:study.west+margin,north:bathDoor.north+margin,south:bathDoor.south-margin},
  {west:bath.west+margin,east:bath.east-.72,north:partition.z+.46,south:bath.south-margin},
  {west:partition.west+margin,east:partition.east-margin,north:partition.z-.46,south:partition.z+.46},
  {west:bath.west+margin,east:bath.east-.72,north:bath.north+.43,south:partition.z-.46},
  {west:outsideDoor.west+margin,east:outsideDoor.east-margin,north:bath.north-.42,south:bath.north+.43},
  {west:-24.43,east:-17.53,north:-6.48,south:bath.north-.42},
  {west:pavilionEdge,east:main.west+margin,north:opening.north+margin,south:opening.south-margin},
],[
  {west,east:east+margin,north:stairs.north-margin,south:stairs.south+margin},
  {west:west-margin,east:west+margin,north:stairs.north-margin,south:landing.north},
  {west:west-margin,east:west+margin,north:landing.south,south:stairs.south+margin},
  ...lowerFurniture.map(item=>inset(item,-.26)), ...columns.map(around),
  ...groveTrees.map(({x,z})=>around({x,z,radius:.3})),
  ...lanterns.map(([x,z])=>around({x,z,radius:.11})),
  {west:-11.78,east:-8.95,north:-20.79,south:-20.12},
]);
const gallery=deck(upper,[
  {...inset(main,margin),west:east+margin},
  {...inset(main,margin),north:galleryEdge+margin,east:east+margin},
  {west:east,east:east+margin,...landing},
],upperFurniture.map(r=>inset(r,-.24)));

const bridgeJoin={...threshold,y:0};
export function nearestFloor(point:Foot) {
  if(point.y>=upper/2)return gallery.nearest(point);
  if(ground.contains(point))return {x:point.x,y:0,z:point.z};
  const {d,l}=bridgeLocal(point.x,point.z);
  if(d>=bridgeStart && Math.abs(l)<1.48 && point.z<-20) {
    return {...bridgePoint(min(d,trailEnd),clamp(l,-trailHalfWidth,trailHalfWidth)),y:0};
  }
  return ground.nearest(point);
}
export function hiddenBehindWall(a:Foot,b:Foot) {
  const fromOutside=outdoors(a.x,a.z), toOutside=outdoors(b.x,b.z);
  if(fromOutside && toOutside)return false;
  if(fromOutside!==toOutside) {
    if((a.x-main.west)*(b.x-main.west)>0)return true;
    const t=(main.west-a.x)/(b.x-a.x);
    const z=mix(a.z,b.z,t);
    if(z<exitDoor.north||z>exitDoor.south||mix(a.y,b.y,t)>exitDoor.height)return true;
  }
  for (const edge of [main.west,main.west-.42]) {
    if ((a.x-edge)*(b.x-edge)<0) {
      const t=(edge-a.x)/(b.x-a.x);
      const z=mix(a.z,b.z,t);
      const door=fromOutside||toOutside ? exitDoor : opening;
      if(z<door.north || z>door.south || mix(a.y,b.y,t)>door.height)return true;
    }
  }
  const dx=b.x-a.x,dz=b.z-a.z;
  if ((a.x-study.west)*(b.x-study.west)<0) {
    const t=(study.west-a.x)/dx;
    const z=mix(a.z,b.z,t);
    if(z<bathDoor.north || z>bathDoor.south || mix(a.y,b.y,t)>bathDoor.height)return true;
  }
  if (dz) for(const [z,opening] of [[partition.z,partition],[bath.north,outsideDoor]] as const) {
    const t=(z-a.z)/dz;
    if(t<=0 || t>=1) continue;
    const x=mix(a.x,b.x,t);
    if(x<study.west && (x<opening.west || x>opening.east || mix(a.y,b.y,t)>2.47))return true;
  }
  if (max(a.y,b.y)>=upper && min(a.y,b.y)<=upper+1.13) {
    const railX=east+.07,railZ=galleryEdge+.08;
    const inRail=(t:number)=>t>0 && t<1 && mix(a.y,b.y,t)>=upper && mix(a.y,b.y,t)<=upper+1.13;
    if(dx) {
      const t=(railX-a.x)/dx, z=a.z+t*dz;
      if(inRail(t) && z<=railZ && (z<=stairs.north || z>=stairs.south))return true;
    }
    if(dz) {
      const t=(railZ-a.z)/dz;
      if(inRail(t) && a.x+t*dx<=railX)return true;
    }
  }
  if (a.y>upper && b.y>upper && upperFurniture.slice(2).some(r=>clip(a,b,r))) return true;
  return columns.some(c=>{
    const t=clamp(((c.x-a.x)*dx+(c.z-a.z)*dz)/(dx*dx+dz*dz || 1),0,1);
    return mix(a.y,b.y,t)<upper && hypot(a.x+dx*t-c.x,a.z+dz*t-c.z)<c.radius;
  });
}
export function stairExit(point:Foot):Pose {
  return point.y<upper/2
    ? {...top,x:east+1.42,yaw:2.16,pitch:.03}
    : {...bottom,x:west-1.56,yaw:-2.54,pitch:.055};
}

export function routePoints(from:Foot,to:Foot): Foot[] {
  const onBridge=(p:Foot)=>alongBridge(p.x,p.z)&&!ground.contains(p);
  if(onBridge(from)){
    if(onBridge(to))return [from,to];
    return [from,...routePoints(bridgeJoin,to)];
  }
  if(onBridge(to))return [...routePoints(from,bridgeJoin),to];
  const goal=to.y===upper?gallery:ground;
  if (from.y===to.y)return goal.path(from,to);
  const ascending=to.y===upper;
  const near=ascending?bottom:top,far=ascending?top:bottom;
  const approach=from.y===near.y?(ascending?ground:gallery).path(from,near):[from];
  return [...approach,...goal.path(far,to)];
}

export function walkStep(p:Foot,dx:number,dz:number) {
  if(!dx && !dz)return p;
  const x=p.x+dx, z=p.z+dz;
  if (x>=west && x<=east && z>=landing.north && z<=landing.south) {
    if(p.y===0 && p.x>west || p.y===upper && p.x<east)return p;
    if(x-west<1e-6)return {...bottom,z};
    if(east-x<1e-6)return {...top,z};
    return {x,z,y:upper*(x-west)/(east-west)};
  }
  const y=p.y===0 || p.y===upper ? p.y : x<west?0:x>east?upper:-1;
  if(y<0)return p;
  const next={x,y,z};
  if(y===0 && alongBridge(x,z))return next;
  if(y===0 && alongBridge(p.x,p.z) && !ground.contains(next)){
    const {d,l}=bridgeLocal(x,z);
    if(d>=bridgeStart)return {...bridgePoint(min(d,trailEnd),clamp(l,-trailHalfWidth,trailHalfWidth)),y:0};
  }
  return (y===0?ground:gallery).contains(next)?next:p;
}

const shortest=(a:number)=>atan2(sin(a),cos(a));

export function cameraPath(from:Pose,to:Pose) {
  const points=routePoints(from,to);
  const marks=[0];
  let guide: {yaw:number; pitch:number; at:number} | undefined;
  for(let i=1;i<points.length;i++) {
    const a=points[i-1],b=points[i],d=distance(a,b);
    marks.push(marks[i-1]+d);
    if(a.y!==b.y && d>2) {
      guide={yaw:atan2(b.x-a.x,a.z-b.z),pitch:b.y>a.y ? .32 : -.4,at:marks[i-1]+d*.5};
    } else if(from.y===to.y && (a.x-main.west)*(b.x-main.west)<0) {
      const at=marks[i-1]+d*(main.west-a.x)/(b.x-a.x);
      guide={yaw:atan2(b.x-a.x,a.z-b.z),pitch:.03,at};
    }
  }
  const length=marks[marks.length-1];
  if(length<7)guide=undefined;
  const first=Math.abs(shortest((guide??to).yaw-from.yaw));
  const turn=first+(guide?Math.abs(shortest(to.yaw-guide.yaw)):0);
  const pivot=guide?clamp((guide.at+first*8)/(length+turn*8),.23,.77):1;
  return {
    length,turn,
    sample(t:number):Pose {
      if(t>=1)return to;
      const s=t*length;
      let i=1;
      while(i<points.length-1 && marks[i]<=s)i++;
      const a=points[i-1],b=points[i];
      const u=(s-marks[i-1])/(marks[i]-marks[i-1] || 1);
      const v=t<pivot?from:guide!, w=t<pivot?(guide??to):to;
      const f=t<pivot?t/pivot:(t-pivot)/(1-pivot);
      const ease=f*f*(3-2*f);
      return { x:mix(a.x,b.x,u), y:mix(a.y,b.y,u), z:mix(a.z,b.z,u),
        yaw:v.yaw+shortest(w.yaw-v.yaw)*ease, pitch:mix(v.pitch,w.pitch,ease) };
    },
  };
}

