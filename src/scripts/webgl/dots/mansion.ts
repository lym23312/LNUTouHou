import type { Grain } from './grain';

type Point = [number, number, number];
type Window = [number, number, number, number];

export function mansion(): Grain[] {
  const dots: Grain[] = [];
  const { PI, sin, cos, abs, round, hypot } = Math;
  const plinth = -.51, eave = .105, ridge = .37;
  const bay = -.478, porch = .04, tower = .53;

  function dot([x,y,z]: Point, ink: number) {
    dots.push({x,y,z,ink});
  }
  function glass([x,y,z]: Point) {
    dots.push({x,y,z,ink:.09,glow:1});
  }
  function line(a: Point, b: Point, ink: number, pitch = .014) {
    const dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2];
    const n = Math.max(1,round(hypot(dx,dy,dz)/pitch));
    for (let i=0;i<n;i++) dot([a[0]+dx*i/n,a[1]+dy*i/n,a[2]+dz*i/n],ink);
  }

  function wall(a: Point, b: Point, top: number, light: number, windows: Window[], pitch=.018) {
    const dx=b[0]-a[0], dz=b[2]-a[2], width=hypot(dx,dz);
    const at = (x:number,y:number,depth=0): Point =>
      [a[0]+(x*dx-depth*dz)/width,y,a[2]+(x*dz+depth*dx)/width];
    const nx=round(width/pitch), ny=round((top-a[1])/pitch);
    for(let j=1;j<ny;j++) {
      const y=a[1]+(top-a[1])*j/ny;
      const shade=light*(1-.44*Math.exp((y-top)*23));
      for(let i=1;i<nx;i++) {
        const x=width*i/nx;
        const pane=windows.find(([cx,lo,hi,r]) => y>lo && hypot(x-cx,Math.max(0,y-hi+r))<r);
        if (!pane) {
          dot(at(x,y),shade);
        } else if (pane[1]!==plinth && abs(x-pane[0])>.009 && abs(y-pane[2]+pane[3])>.009) {
          glass(at(x,y,-.018));
        }
      }
    }
    line(a,at(0,top),light+.14);
    line(a,b,light+.2);
    line(at(0,top),at(width,top),light+.12);
    for(const [x,lo,hi,r] of windows) {
      for (let i=0;i<=12;i++) dot(at(x-r*cos(i*PI/12),hi-r+r*sin(i*PI/12),.006),light+.24);
      for (const side of [-r,r]) line(at(x+side,lo),at(x+side,hi-r),light+.18);
      line(at(x-r-.014,lo,.012),at(x+r+.014,lo,.012),light+.28);
      line(at(x,lo,-.013),at(x,hi,-.013),light);
      line(at(x-r,hi-r,-.013),at(x+r,hi-r,-.013),light+.05);
    }
  }

  const pitch=1.27, peak=.47;
  for(let j=0;j<20;j++) {
    const v=j/20, y=eave+(ridge-eave)*v, z=.18-.26*v;
    for(let i=0;i<86;i++) {
      const x=-.78+i*.017;
      const behindDormer = y>.172 && abs(x-.11)<Math.min(.086,(.381-y)*1.13);
      if (abs(x-bay)<(peak-y)/pitch || (x>.29 && y<.265) || behindDormer) continue;
      dot([x,y,z],j%4===0?.6:.32);
    }
  }
  line([-.78,ridge,-.08],[.69,ridge,-.08],.9);
  line([-.78,eave,-.32],[.69,eave,-.32],.19,.029);
  for (const x of [-.77,.68]) {
    line([x,eave,.18],[x,ridge,-.08],.45);
    line([x,ridge,-.08],[x,eave,-.32],.32);
  }
  wall([-.74,plinth,-.29],[-.74,plinth,.282],eave,.25,[[.22,-.445,-.227,.062],[.22,-.13,.06,.062]],.032);
  wall([.68,plinth,.04],[.68,plinth,-.29],eave,.17,[],.034);
  wall([-.216,plinth,.282],[-.216,plinth,.13],eave,.23,[],.028);

  function gable(cx:number,y:number,z:number,half:number,rise:number,depth:number) {
    const apex:Point=[cx,y+rise,z];
    const r=half*.198, cy=y+rise*.38, count=round(2*PI*r/.011);
    for(const side of [-1,1]) {
      const end:Point=[cx+side*half,y,z];
      line(apex,end,.97,.012);
      line([cx,y+rise-.037,z],[end[0]-side*.03,y,z],.69);
      const rows=round(hypot(rise,half)/.018);
      for(let j=1;j<=rows;j++) {
        const x=cx+side*half*j/rows, h=y+rise*(1-j/rows);
        line([x,h,z-.019],[x,h,z-depth],side<0?.29:.17,.045);
        for(let yy=y+.016;yy<h-.047;yy+=.016) {
          const distance=hypot(x-cx,yy-cy);
          if(distance>half*.233) dot([x,yy,z-.018],.54);
          else if (distance<r-.008 && abs(yy-cy)>.008) glass([x,yy,z-.026]);
        }
      }
    }
    for(let i=0;i<count;i++) dot([cx+r*cos(2*PI*i/count),cy+r*sin(2*PI*i/count),z],.95);
    line([cx-r,cy,z],[cx+r,cy,z],.76);
    line([cx,cy-r,z],[cx,cy+r,z],.76);
  }
  const windows:Window[]=[];
  for (const x of [.145,.38]) windows.push([x,-.45,-.225,.065],[x,-.135,.058,.065]);
  wall([-.74,plinth,.282],[-.216,plinth,.282],eave,.64,windows);
  line([-.74,-.178,.29],[-.216,-.178,.29],.92);
  gable(bay,eave,.319,.288,peak-eave,.396);
  wall([-.216,plinth,.13],[.34,plinth,.13],eave,.45,[[.136,-.125,.064,.06],[.378,-.125,.064,.06],[.256,plinth,-.257,.086]]);
  wall([.025,.172,.154],[.195,.172,.154],.28,.64,[[.085,.186,.268,.036]]);
  gable(.11,.28,.18,.114,.101,.23);

  wall([-.162,ridge,-.046],[-.075,ridge,-.046],.581,.57,[]);
  wall([-.075,ridge,-.046],[-.075,ridge,-.13],.581,.29,[]);
  for (const y of [.55,.586]) line([-.18,y,-.04],[-.06,y,-.04],.88);

  const ring = (angle:number,r:number,y:number):Point => [tower+r*sin(angle),y,.122+r*cos(angle)];
  for(let i=-1;i<=1;i++) {
    const a=(i-.5)*PI/4, b=a+PI/4;
    const light=[.6,.68,.42][i+1];
    wall(ring(a,.226,plinth),ring(b,.226,plinth),.238,light,
      [[.086,-.42,-.198,.051],[.086,-.093,.135,.051]]);
    for(const y of [-.148,.181,.231]) line(ring(a,.24,y),ring(b,.24,y),light+.21);
  }
  for (let i=0;i<35;i++) {
    const t=i/35, r=.267*(1-t)**1.23, y=.25+.433*t;
    const n=Math.max(4,round(PI*r/.016));
    for(let j=0;j<n;j++) {
      const a=(j/n-.5)*PI;
      const shade=.32+.2*cos(a+.8);
      dot(ring(a,r,y),i%5===0?shade+.31:shade);
    }
  }
  line([tower,.665,.122],[tower,.747,.122],1,.012);

  gable(porch,-.237,.34,.205,.128,.205);
  line([porch-.205,-.237,.34],[porch+.205,-.237,.34],.92);
  for(const side of [-1,1]) {
    const x=porch+side*.166;
    wall([x-.018,plinth,.316],[x+.018,plinth,.316],-.242,.72,[]);
    for (const y of [-.49,-.267]) line([x-.038,y,.325],[x+.038,y,.325],.96);
  }
  for(const [cx,w,z] of [[bay,.287,.306],[porch,.246,.333],[tower,.238,.35]]) {
    line([cx-w,-.525,z],[cx+w,-.525,z],.85);
    line([cx-w,-.546,z],[cx+w,-.546,z],.46);
  }
  for(let i=0;i<4;i++) {
    const w=.198+i*.022, y=-.534-i*.031, z=.322+i*.019;
    line([porch-w,y,z],[porch+w,y,z],.92-i*.09);
  }
  return dots;
}
