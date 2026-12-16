import * as T from 'three';
import { joinery } from './aya-kitchen';
import { surface } from './aya-onsen';
import { groveTrees, exitDoor, main } from './museum-plan';
import { bridgeEnd, bridgeHeight, bridgeLocal, bridgePoint, descentLevel, fallAngle, garden, lanterns, trailEnd, trailLevel } from './museum-trail';
import type { LightAssets } from './museum-light';

const {min,max,abs,sin,cos,hypot,PI}=Math;
const tau=2*PI;
const smooth=T.MathUtils.smoothstep;

function edge(x:number,z:number) {
  let dist=Infinity;
  for(const b of garden) {
    const u=max(b.west-x,x-b.east), v=max(b.north-z,z-b.south);
    dist=min(dist,hypot(max(0,u),max(0,v))+min(0,max(u,v)));
  }
  const porch=max(-8.2-x,x+6.06,z+7.15,-10.55-z);
  const foundation=max(-15.95-x,x-12,z+7.54,-10.82-z);
  return min(dist,porch,foundation);
}

function soilHeight(x:number,z:number,d:number) {
  const {d:along,l}=bridgeLocal(x,z);
  const seam=z<-26&&abs(l)<1.6?smooth(along,-5.4,-4.85)*smooth(-x,14.84,15.38):0;
  const crag=d-.52+.18*sin(x*2.1+z*.83)+.085*cos(z*4.12-x*1.87);
  const relief=.026*sin(1.86*x+z)*cos(z*1.21)+.011*cos(5*x-z*3.47);
  return min(trailLevel(x,z),bridgeHeight(bridgeEnd))-.04+relief-.16*max(0,d)-11.5*max(seam,smooth(crag,0,1.82));
}

export function buildGarden(scene:T.Scene,assets:LightAssets) {
  const {put,at,post,box,arc,form,random,finish,glow}=joinery(scene);
  const granite=surface('stone',assets),cedar=surface('wood',assets),foliage=surface('leaf',assets);
  const iron=0x34342c,wood=0x825433, rope=0xc59f63;
  const V=T.Vector3;
  const surfaces:T.Mesh[]=[];
  const invisible=new T.MeshBasicMaterial({visible:false,side:T.DoubleSide});
  const floor=(geometry:T.BufferGeometry)=>{
    const mesh=new T.Mesh(geometry,invisible);
    scene.add(mesh);
    surfaces.push(mesh);
    return mesh;
  };
  const tracks=[
    [[-7.15,-7.29],[-7.17,-10.2],[-8.01,-12.51],[-10.93,-14.93],[-11.23,-18.45],
      [-11.96,-21.3],[-11.72,-24.66],[-12.87,-28.65],[-13.42,-30.33],[-14.95,-29.97]],
    [[-7.34,-11.2],[-6.08,-13.83],[-3.55,-14.86],[.1,-13.81],[2.03,-13.47],
      [3.28,-15.2],[5.24,-16.69],[6.42,-16.1]],
  ].map(nodes=>new T.CatmullRomCurve3(nodes.map(([x,z])=>new V(x,0,z))));
  const path=tracks.flatMap(track=>track.getSpacedPoints(Math.ceil(track.getLength()*2)));
  function toPath(x:number,z:number){
    let squared=Infinity;
    for(const p of path)squared=min(squared,(x-p.x)**2+(z-p.z)**2);
    return Math.sqrt(squared);
  }

  const land=new T.PlaneGeometry(30,26,168,148).rotateX(-PI/2).translate(-2.7,0,-20.15);
  const points=land.attributes.position;
  const colours=new Float32Array(points.count*3);
  const moss=new T.Color(0x788143),loam=new T.Color(0x9f865f),rock=new T.Color(0x424849);
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),z=points.getZ(i),d=edge(x,z),y=soilHeight(x,z,d);
    const cut=smooth(-y,.32,2.2);
    const light=.63+.41*random()+.19*sin(x*3.17+z)*cos(z*1.55)+.12*sin(3.2*z);
    const pigment=moss.clone().lerp(loam,1-smooth(toPath(x,z)+random()*.26,.45,1.41));
    pigment.lerp(rock,cut).multiplyScalar(light*(1-.44*cut));
    pigment.toArray(colours,i*3);
    points.setXYZ(i,x+(random()-.5)*.25*cut,y,z+(random()-.5)*.32*cut);
  }
  land.setAttribute('color',new T.BufferAttribute(colours,3));
  land.computeVertexNormals();
  const soil=new T.Mesh(land,granite);
  soil.receiveShadow=true;
  scene.add(soil);
  for(const b of garden) {
    const plane=new T.PlaneGeometry(b.east-b.west,b.south-b.north,1,11).rotateX(-PI/2);
    plane.translate((b.west+b.east)/2,0,(b.north+b.south)/2);
    const p=plane.attributes.position;
    for(let j=0;j<p.count;j++)p.setY(j,trailLevel(p.getX(j),p.getZ(j)));
    plane.computeVertexNormals();
    floor(plane);
  }
  floor(new T.PlaneGeometry(1.8,3.48).rotateX(-PI/2).translate(-7.15,-.062,-8.93));
  const portal=floor(new T.PlaneGeometry(exitDoor.south-exitDoor.north,exitDoor.height)
    .rotateY(PI/2).translate(main.west,exitDoor.height*.5,(exitDoor.south+exitDoor.north)*.5));
  portal.userData.exit=true;

  function boulder(x:number,y:number,z:number,r:number,h:number,tint:number,a=random()*6){
    const g=new T.IcosahedronGeometry(1,1);
    const p=g.attributes.position;
    for(let j=0;j<p.count;j++){
      const u=p.getX(j),v=p.getY(j),w=p.getZ(j);
      const mass=1+.17*sin(u*5+w*6+a)*cos(v*3);
      p.setXYZ(j,r*u*mass,h*(min(.61,v)+.11*u+.07*w),r*.84*w*mass);
    }
    g.computeVertexNormals();
    put(g,granite,tint,x,y,z);
  }
  for(let k=0;k<1100;k++){
    const x=-16+random()*27,z=-31.5+random()*23.4,d=edge(x,z);
    if(d<.18||d>2.22||z>-10.4||toPath(x,z)<1.32)continue;
    const local=bridgeLocal(x,z);
    if(local.d>-6.6 && abs(local.l)<1.65)continue;
    const r=.21+min(1,d*.72)*random()*1.18;
    const h=.21+random()*.52+d*d;
    boulder(x,trailLevel(x,z)-h*.57-.48*max(d-.49,0),z,r,h,
      [0x57584e,0x727567,0x3e4945,0x605647][k%4]);
  }

  for(const track of tracks){
    const n=Math.round(track.getLength()/.485);
    for(let i=0;i<n;i++) {
      const u=(i+.5)/n,p=track.getPointAt(u),dir=track.getTangentAt(u);
      const y=trailLevel(p.x,p.z);
      const count=i%5===0||random()<.31?2:1;
      at(p.x,y,p.z,Math.atan2(dir.x,dir.z),()=>{
        for(let k=0;k<count;k++){
          const w=(1.17+random()*.26)/count-.035;
          const g=new T.CylinderGeometry(1,1.06,.117,10).scale(w*.54,1,.254);
          const v=g.attributes.position;
          for(let j=0;j<v.count;j++){
            const dx=v.getX(j),dz=v.getZ(j);
            v.setXYZ(j,dx*(1+.14*sin(27*dz+i)),v.getY(j)+dx*.026*sin(i*22),
              dz*(1+.11*cos(dx*29+i))-.02*sin(i*13+dx));
          }
          g.computeVertexNormals();
          put(g,granite,[0x99968a,0x878474,0xadaa95,0x938e7c][i%4],
            (k-(count-1)*.5)*(w+.02)+.053*sin(i),-.041+random()*.009,0);
        }
      });
    }
  }
  at(-11.54,0,-19.15,0,()=>{
    for(let i=0;i<15;i++)box(0,-.071,-1.31+i*.187,4.76,.106,.182,
      [0x90613c,0x875531,0x976c46][i%3],cedar,.005);
    for(const s of [-1,1]){
      box(s*1.92,-.244,0,.22,.26,2.95,wood,cedar);
      post(s*1.92,-2.12,-1.26,.143,4.18,wood,cedar);
    }
    for(let j=0;j<3;j++){
      const x=-.04+1.14*j;
      post(x,.451,-1.322,.063,.98,wood,cedar);
      post(x,.948,-1.322,.069,.047,iron,granite);
    }
    for(const y of [.38,.82])box(1.12,y,-1.322,2.43,.063,.068,wood,cedar,.008);
  });

  const verts:number[]=[],pigments:number[]=[],idx:number[]=[];
  function vertex(x:number,y:number,z:number,c:T.Color,light:number) {
    verts.push(x,y,z);pigments.push(c.r*light,c.g*light,c.b*light);return verts.length/3-1;
  }
  for(let i=0;i<5100;i++){
    const x=-15.24+random()*25.04,z=-30.8+random()*22.98,d=edge(x,z);
    if(d>.64||z>-9.8&&x>-5.9||toPath(x,z)<.74||x<-9.05&&x>-14.05&&z<-17.61&&z>-20.65)continue;
    const y=soilHeight(x,z,d)-.014;
    const pigment=new T.Color([0x577135,0x6c7029,0x9b9c46,0x355338,0x789442][i%5]);
    const length=(.14+.42*random())*(d>-.25?1:.54);
    for(let j=0;j<7;j++){
      const a=j*2.4+x+z,h=length*(.5+.64*random()),dx=cos(a)*h,dz=sin(a)*h;
      const b=vertex(x,y,z,pigment,.27);
      vertex(x+dx*.36-dz*.116,y+h*.64,z+dz*.36+dx*.116,pigment,.74);
      vertex(x+dx*.4,y+h*.71,z+dz*.4,pigment,1);
      vertex(x+dx*.36+dz*.116,y+h*.64,z+dz*.36-dx*.116,pigment,.72);
      vertex(x+dx,y+h*(.44+random()*.56),z+dz,pigment,1.45);
      idx.push(b,b+1,b+2,b,b+2,b+3,b+1,b+4,b+2,b+2,b+4,b+3);
    }
  }
  for(const tree of groveTrees) {
    for(let k=0;k<93;k++){
      const a=k*2.4,r=.31+random()*2.38,x=tree.x+r*cos(a),z=tree.z+r*sin(a);
      const d=edge(x,z);
      if(d>.37||z>-9.67&&x>-5.98)continue;
      const y=toPath(x,z)<.61?trailLevel(x,z)+.031:soilHeight(x,z,d)+.015;
      const tint=new T.Color([0xc06226,0xac3922,0xcc8c32,0x7b2c15,0xda5731][k%5]);
      const p=vertex(x,y,z,tint,.58),size=.035+random()*.065;
      for(let j=-6;j<=6;j++){
        const angle=a+j*.392,w=size*(j%2?.39:1);
        const v=vertex(x+w*cos(angle),y+random()*.017,z+w*sin(angle),tint,1);
        if(j>-6)idx.push(p,v-1,v);
      }
    }
  }
  const bend=(d:number)=>bridgePoint(d,-.096*max(0,d-8)**2);
  for(let i=0;i<185;i++){
    const d=5.95+random()*9.6,a=bend(d),b=bend(d+.25);
    const yaw=Math.atan2(b.x-a.x,b.z-a.z);
    const side=(i%2===0 ? 1 : -1)*(1.1+random()*.58);
    const x=a.x+side*cos(yaw),z=a.z-side*sin(yaw),y=descentLevel(d)-.12;
    const tone=new T.Color([0x818c32,0x68812a,0x386438,0x798734][i%4]);
    for(let j=0;j<7;j++){
      const q=j*2.4+i,h=.24+random()*.49,u=h*cos(q),v=h*sin(q);
      const k=vertex(x,y,z,tone,.31);
      vertex(x+.27*u-.076*v,y+.67*h,z+.27*v+.076*u,tone,.81);
      vertex(x+.27*u+.076*v,y+.68*h,z+.27*v-.076*u,tone,.92);
      vertex(x+.64*u,y+(.51+.43*random())*h,z+.64*v,tone,1.2);
      idx.push(k,k+1,k+2,k+1,k+2,k+3);
    }
  }
  const turf=new T.BufferGeometry();
  turf.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  turf.setAttribute('color',new T.Float32BufferAttribute(pigments,3));
  turf.setIndex(idx);
  turf.computeVertexNormals();
  const herbs=new T.Mesh(turf,foliage);
  herbs.receiveShadow=true;
  scene.add(herbs);

  for(const [x,z] of lanterns){
    at(x,trailLevel(x,z),z,random(),()=>{
      form([[0,-.1],[.27,-.1],[.26,.06],[.14,.13],[.09,.47],[.22,.55],[.22,.61],[0,.61]],0x818270,granite,8);
      box(0,.749,0,.238,.281,.238,0xffbb64,glow);
      for(const a of [-1,1])for(const b of [-1,1])box(a*.133,.75,b*.133,.043,.31,.043,iron,cedar);
      form([[0,.89],[.383,.89],[.375,.931],[.176,1.012],[.09,1.097],[0,1.10]],0x596055,granite,6);
      post(0,1.12,0,.061,.087,iron,granite,'y',8);
    });
  }

  for(const side of [-1,1]){
    const {x,z}=bridgePoint(side*6.09);
    at(x,bridgeHeight(bridgeEnd),z,-fallAngle,()=>{
      box(0,-.133,0,1.29,.258,2.15,0x827f72,granite,.014);
      box(0,-3.47,0,1.19,6.45,2.13,0x565955,granite);
      for(let i=0;i<11;i++){
        for(const edge of [-1,1]) box(0,-.495-i*.478,edge*1.062,1.25,.462,.123,
          i%2?0x646254:0x525348,granite,.017);
      }
    });
  }
  for(let i=0;i<24;i++){
    const x=-25.2+i*.36;
    boulder(x,-3.53,-12.14+.24*sin(i),.94+random()*.46,4.87+.51*random(),i%3?0x4b5149:0x636550);
  }
  const rails:T.Vector3[][]=[[],[]];
  const shades=[0x3b4b41,0x63674d,0x485044,0x49453c];
  for(let i=0;i<30;i++){
    const u=bridgeEnd+.19+.38*i,{x,z}=bend(u),next=bend(u+.38);
    const y=descentLevel(u);
    const angle=Math.atan2(next.x-x,next.z-z);
    at(x,y,z,angle,()=>{
      const length=hypot(next.x-x,next.z-z);
      const depth=i<2 ? length-.004 : length+.064;
      box(0,-.168,0,2.01,.322,depth,[0x69695f,0x777467,0x827f76,0x737165][i%4],granite,.016);
      box(0,-3.6,0,1.94,6.61,u+.38<=8?length:length+.12,0x42493e,granite);
      for(const side of [-1,1]){
        const r=.63+.61*random(),h=.75+.49*random(),offset=.28*random();
        const tone=Math.floor(random()*4),phase=random()*6;
        boulder(side*(1.08+.64*r),-h*.73+.09,0,r,h,shades[tone],phase);
        boulder(side*(1.23+.54*r+offset),-1.74-offset,0,r+.21,1.34+.32*r,shades[(tone+1)%4],phase+2);
        boulder(side*(1.44+.64*r),-3.98+offset,0,r+.4,2.45,0x384442,phase+4);
        boulder(side*(1.12+.32*random()),-.31,0,.26+random()*.3,.26+random()*.54,0x657036);
        if(i%4===0){
          post(side*.942,.245,0,.065,.79,wood,cedar);
          rails[side===1?1:0].push(new V(x+side*.942*cos(angle),y+.55,z-side*.942*sin(angle)));
        }
      }
    });
  }
  for(const rail of rails)for(let i=1;i<rail.length;i++){
    const a=rail[i-1],b=rail[i];
    arc([[a.x,a.y,a.z],[(a.x+b.x)*.5,(a.y+b.y)*.5-.14,(a.z+b.z)*.5],[b.x,b.y,b.z]],.022,rope,cedar);
  }
  const steps=new T.PlaneGeometry(1.88,trailEnd-bridgeEnd,1,10).rotateX(-PI/2);
  const sp=steps.attributes.position;
  for(let i=0;i<sp.count;i++){
    const d=(trailEnd+bridgeEnd)*.5+sp.getZ(i),p=bridgePoint(d,-sp.getX(i));
    sp.setXYZ(i,p.x,descentLevel(d),p.z);
  }
  steps.computeVertexNormals();
  floor(steps);
  const before=scene.children.length;
  finish();
  for(const item of scene.children.slice(before)){
    item.castShadow=true;
    item.receiveShadow=true;
  }
  return surfaces;
}
