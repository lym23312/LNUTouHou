import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { grid, museumSun, museumIrradiance } from '../src/scripts/webgl/museum-bounce.ts';
import { bath, bathDoor, partition, outsideDoor, main, study, studyFrame, stairs, slab, upper, galleryEdge,
  opening, exitDoor, mounts, height, panelWidth, panelTop, desk, columns } from '../src/scripts/webgl/museum-plan.ts';

const { PI, sqrt, abs, cos, sin, min, max } = Math;
const { width, rows, depth, pitch, west, north, bottom } = grid;
const { x: sx, y: sy, z: sz } = museumSun;
const rays = 4096;
const threads = min(8,availableParallelism(),depth);
const buffer = isMainThread ? new SharedArrayBuffer(width * depth * rows * 6 * 4) : workerData.buffer;
const data = new Uint8Array(buffer);

const floor = [.27,.163,.097], deck = [.235,.14,.08], roof = [.21,.142,.09], plaster = [.72,.64,.51];
const canvas = [.32,.295,.285], trim = [.08,.075,.07], wood = [.24,.15,.095];
const hit = { x:0,y:0,z:0,nx:0,ny:0,nz:0,washer:0 };
const underside = upper - slab;
const ramp = upper / (stairs.end - stairs.start);
const tread = .32;
const slopeNormal = 1 / Math.hypot(1,ramp);

function inside(x,z,box) {
  return x>box.west && x<box.east && z>box.north && z<box.south;
}

function cast(x,y,z,dx,dy,dz) {
  let room=x>main.west ? main : x<study.west ? bath : study;
  function through(edge,door){
    const t=(edge-x)/dx;
    return t>0 && y+t*dy<door.height && z+t*dz>door.north && z+t*dz<door.south;
  }
  if (room!==bath && through(main.west,opening)) room=room===main ? study : main;
  if (room!==main && through(study.west,bathDoor)) room=room===study ? bath : study;
  const tx=((dx<0?room.west:room.east)-x)/dx;
  const tz=((dz<0?room.north:room.south)-z)/dz;
  const ty=((dy<0?0:room.height)-y)/dy;
  let distance=min(tx,ty,tz);
  let nx=0,ny=0,nz=0,mat;
  if(distance===ty) {
    ny=dy<0?1:-1;
    mat=dy<0 ? floor : roof;
  } else {
    if(distance===tx)nx=dx<0 ? 1:-1;
    else nz=dz<0 ? 1:-1;
    const px=x+dx*distance,py=y+dy*distance,pz=z+dz*distance;
    const northGlass = nz===1 && ((room===study && px<studyFrame.east) || (room===main && px<stairs.end));
    const garden = nz===1 && room===bath && py<2.88;
    const stripGlass = room===main && (nx===-1 || nz===-1) && py>6.56 && py<7.43;
    mat=py<.66 || abs(py-upper)<.18 ? wood : plaster;
    if(room===main && nx===1 && py<exitDoor.height && pz>exitDoor.north && pz<exitDoor.south)mat=null;
    if(garden) mat=px>outsideDoor.west && px<outsideDoor.east ? null : py>.84 ? null : wood;
    if(northGlass || stripGlass) {
      const span=northGlass ? (room===main ? (stairs.end-main.west)/6 : (studyFrame.east-studyFrame.west)/5)
                            : (nx!==0 ? (main.south-main.north)/9 : (main.east-main.west)/10);
      const bay=(nx!==0 ? pz-room.north : px-room.west)/span;
      const post=abs(bay-Math.round(bay))*span<.06;
      const rail=room===main && abs(py-upper)<.2;
      const lintel=room.height-py < .48;
      const shade=northGlass && dy>0 && py + 1.44*dy/abs(dz) > room.height-.27;
      mat=post || py<.39 || rail || lintel || shade ? trim:null;
    }
  }

  if (room===bath) {
    const t=(partition.z-z)/dz;
    const q=x+dx*t;
    if(t>0 && t<distance && q<study.west && (q<partition.west || q>partition.east || y+t*dy>2.5)){
      distance=t;nx=ny=0;nz=dz<0?1:-1;mat=plaster;
    }
  }
  if(x+max(0,dx)*distance>=main.west) {
    const t=((dy>0?underside:upper)-y)/dy;
    if(t>0 && t<distance) {
      const px=x+t*dx;
      if(px>stairs.end || (px>main.west && z+t*dz>galleryEdge)) {
        distance=t;nx=nz=0;ny=dy>0?-1:1;mat=dy>0?roof:deck;
      }
    }
    if(dx>0 && x<stairs.end) {
      const t=(stairs.end-x)/dx;
      if(t<distance && y+t*dy>underside && y+t*dy<upper) {
        distance=t;nx=-1;ny=nz=0;mat=plaster;
      }
    }
    if(dz>0 && z<galleryEdge) {
      const t=(galleryEdge-z)/dz;
      if(t<distance && x+t*dx>main.west && y+t*dy>underside && y+t*dy<upper) {
        distance=t;nz=-1;nx=ny=0;mat=plaster;
      }
    }
    if(min(z,z+distance*dz)<stairs.south && max(z,z+distance*dz)>stairs.north) {
      const q=y-ramp*(x-stairs.start),d=dy-dx*ramp;
      const t=((d<0 ? 0 : -tread)-q)/d;
      if(t>0 && t<distance && x+t*dx>stairs.start && x+t*dx<stairs.end &&
         z+t*dz>stairs.north && z+t*dz<stairs.south) {
        distance=t;ny=d<0 ? slopeNormal:-slopeNormal;nx=-ny*ramp;nz=0;mat=d<0?deck:plaster;
      }
      const side=((dz<0?stairs.south:stairs.north)-z)/dz;
      if(side>0 && side<distance && x+side*dx>stairs.start && x+side*dx<stairs.end &&
         q+side*d<0 && q+side*d>-tread) {
        distance=side;nz=dz<0 ? 1:-1;nx=ny=0;mat=plaster;
      }
    }
    if(min(y,y+dy*distance)<underside) {
      const a=dx*dx+dz*dz;
      for (let i=0;i<columns.length;i++) {
        const c=columns[i];
        const ox=x-c.x,oz=z-c.z,b=-(ox*dx+oz*dz);
        if(b<=0)continue;
        const det=b*b-a*(ox*ox+oz*oz-c.radius*c.radius);
        if(det<=0) continue;
        const t=(b-sqrt(det))/a;
        if(t>0 && t<distance && y+t*dy<underside) {
          distance=t;nx=(ox+t*dx)/c.radius;ny=0;nz=(oz+t*dz)/c.radius;mat=plaster;
        }
      }
    }
  }
  if(dy<0 && y>.79 && x+min(0,dx)*distance<desk.east) {
    const t=(.79-y)/dy;
    if(t<distance && inside(x+t*dx,z+t*dz,desk)) {
      distance=t;nx=nz=0;ny=1;mat=wood;
    }
  }
  if(!mat)return null;
  const px=x+dx*distance, py=y+dy*distance, pz=z+dz*distance;
  hit.x=px;hit.y=py;hit.z=pz;
  hit.nx=nx;hit.ny=ny;hit.nz=nz;
  hit.washer=0;
  if(mat===plaster && (distance===tx || distance===tz)) {
    for(let i=0;i<mounts.length;i++){
      const art=mounts[i];
      const horizontal=abs(px-art.x)+abs(pz-art.z);
      if(horizontal>panelWidth*.5)continue;
      const vertical=py-(art.area===1?upper:0);
      if(vertical<0 || vertical>panelTop)continue;
      if(horizontal<1.16 && abs(vertical-height)<.81) mat=canvas;
      hit.washer=(.18-.08*(2*horizontal/panelWidth)**2)*min(1,vertical*.5);
      break;
    }
  }
  return mat;
}

const sphere=Array.from({length:rays}, (_,i)=>{
  const y=(i+.5)*2/rays-1;
  const a=i*PI*(3-sqrt(5)), r=sqrt(1-y*y);
  return [r*cos(a),y,r*sin(a)];
});

let seed;
const incoming = new Float64Array(3);
function trace(x,y,z,dx,dy,dz) {
  let red=1,green=1,blue=1;
  incoming.fill(0);
  for(let i=0;i<4;i++) {
    const albedo=cast(x,y,z,dx,dy,dz);
    if (!albedo) {
      const sky=max(dy,0), sunset=max(0,dx*sx+dy*sy+dz*sz)**8;
      incoming[0]+=red  *(dy<-.09 ? .19 : 1.10-.55*sky+.54*sunset);
      incoming[1]+=green*(dy<-.09 ? .23 : 1.05-.23*sky+.24*sunset);
      incoming[2]+=blue *(dy<-.09 ? .28 : 1.05+.19*sky);
      return;
    }
    const {nx,ny,nz,washer}=hit;
    x=hit.x+.001*nx;
    y=hit.y+.001*ny;
    z=hit.z+.001*nz;
    red*=albedo[0];green*=albedo[1];blue*=albedo[2];
    const sun=(sx*nx+sy*ny+sz*nz)/PI;
    if(sun>0 && !cast(x,y,z,sx,sy,sz)) {
      incoming[0]+=red*sun*museumIrradiance.r;
      incoming[1]+=green*sun*museumIrradiance.g;
      incoming[2]+=blue*sun*museumIrradiance.b;
    }
    if(washer) {
      incoming[0]+=red*washer;
      incoming[1]+=green*washer*.91;
      incoming[2]+=blue*washer*.79;
    }
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const sample=sphere[Math.floor(seed*rays/4294967296)];
    dx=nx+sample[0];dy=ny+sample[1];dz=nz+sample[2];
    const inv=1/sqrt(dx*dx+dy*dy+dz*dz);
    dx*=inv;dy*=inv;dz*=inv;
  }
}

const irradiance = new Float64Array(6*4);
function bake(ix,iy,iz) {
  let x=west+ix*pitch, y=bottom+iy*pitch, z=north+iz*pitch;
  if (x<study.west) {
    z=max(bath.north+.2,min(bath.south-.2,z));
    y=min(y,bath.height-.18);
  } else if (x<main.west) {
    z=max(study.north+.25,min(study.south-.25,z));
    y=min(y,study.height-.29);
    if (inside(x,z,desk)) y=max(.84,y);
  } else if (x>stairs.start && x<stairs.end && z>stairs.north && z<stairs.south) {
    const top=ramp*(x-stairs.start);
    if (y>top-tread && y<top) y=y<top-tread/2?max(.015,top-tread-.02):top+.02;
  }
  for (const c of columns) {
    if(y<underside && Math.hypot(x-c.x,z-c.z)<c.radius) x=c.x+c.radius+.02;
  }

  seed=99839+ix+width*(iy+rows*iz);
  irradiance.fill(0);
  for (const dir of sphere) {
    trace(x,y,z,dir[0],dir[1],dir[2]);
    for (let axis=0;axis<3;axis++) {
      const k=4*(axis*2+Number(dir[axis]<0));
      const w=abs(dir[axis]);
      irradiance[k]+=w*incoming[0];
      irradiance[k+1]+=w*incoming[1];
      irradiance[k+2]+=w*incoming[2];
      irradiance[k+3]+=w;
    }
  }
  for (let face=0;face<6;face++) {
    const offset=4*(ix+width*(iy+rows*(face+6*iz)));
    for(let c=0;c<3;c++) {
      const value=irradiance[4*face+c]/irradiance[4*face+3];
      if (!Number.isFinite(value)) throw new Error('Invalid probe');
      data[offset+c]=Math.round(255*sqrt(min(1,value*.5)));
    }
    data[offset+3]=255;
  }
}

if (isMainThread) {
  await Promise.all(Array.from({length:threads},(_,first)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{first,buffer}});
    worker.on('error',reject);
    worker.on('exit',code=>code===0?resolve():reject(new Error('Bake worker '+code)));
  })));
  writeFileSync(new URL('../public/images/museum/bounce.bin',import.meta.url),data);
  console.log(`${width*depth*rows} probes × ${rays} rays · ${data.length} bytes · ${process.uptime().toFixed(1)} s`);
} else {
  for(let z=workerData.first;z<depth;z+=threads) {
    for(let y=0;y<rows;y++)for(let x=0;x<width;x++)bake(x,y,z);
  }
}
