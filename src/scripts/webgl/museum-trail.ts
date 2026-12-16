import { main,study } from './museum-plan';

export const fallAngle=-.61;
const c=Math.cos(fallAngle),s=-Math.sin(fallAngle);
const centerX=-33.1*s-.75,centerZ=-33.1*c+.51;
export const bridgeEnd=5.45, trailEnd=7.65;
export function bridgePoint(d:number,l=0){
  return {x:centerX-c*d-s*l,z:centerZ+s*d-c*l};
}
export function bridgeLocal(x:number,z:number){
  const dx=x-centerX,dz=z-centerZ;
  return {d:-c*dx+s*dz,l:-s*dx-c*dz};
}
export function bridgeHeight(d:number) {
  return 1.25-.021*d*d;
}
const sill=bridgeHeight(bridgeEnd);
export const bridgeStart=-6.55;
export const threshold=bridgePoint(-6.28);
export const trailHalfWidth=.56;
export const lanterns=[[-8.55,-8.93],[-4.97,-12.46],[-13.79,-17.55],[-10.01,-24.4],[-11,-29.41],[6.99,-15.03]];
export function alongBridge(x:number,z:number){
  const {d,l}=bridgeLocal(x,z);
  return d>=bridgeStart && d<=trailEnd+1e-6 && Math.abs(l)<=trailHalfWidth+1e-6;
}

export const garden=[
  {west:-14.37,east:8.79,north:-16.58,south:-10.1},
  {west:-12.87,east:6.73,north:-18.53,south:-14.88},
  {west:-13.65,east:-9.55,north:-20.29,south:-15.21},
  {west:-13.25,east:-10.19,north:-26.02,south:-18.72},
  {west:-14.73,east:-11.15,north:-30.96,south:-24.88},
  {west:-11.84,east:-6.38,north:-11.48,south:-8.28},
];
export function descentLevel(d:number) {
  return sill-.24*Math.max(0,d-6.35)-.18*Math.max(0,d-8);
}

export function outdoors(x:number,z:number) {
  return z < (x<study.west ? -13 : x<main.west ? -5.8 : main.north);
}

export function trailLevel(x:number,z:number){
  if(!outdoors(x,z))return 0;
  if(z<-20.2) {
    const {d,l}=bridgeLocal(x,z);
    if(d>=-bridgeEnd && Math.abs(l)<1.5)
      return d>bridgeEnd?descentLevel(d):bridgeHeight(d);
  }
  const incline=Math.max(0,Math.min(1,(-z-19.6)/8.8));
  return -.062*Math.min(1,Math.max(0,(main.west-x)*2.2,-z-8)) +
    (sill+.062)*incline*incline*(3-2*incline);
}
