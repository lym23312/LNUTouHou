import * as T from 'three';
import { bath, main, porchGate, studyFrame } from './museum-plan';

const {PI,cos,sin,abs,hypot}=Math;
const V=T.Vector3;

function relief(paint:(x:number,y:number)=>number) {
  const n=96, pixels=new Uint8Array(n*n*4);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const p=(j*n+i)*4;
    const shade=Math.round(255*T.MathUtils.clamp(paint((i+.5)/n,(j+.5)/n),0,1));
    pixels[p]=pixels[p+1]=pixels[p+2]=shade;
    pixels[p+3]=255;
  }
  const texture=new T.DataTexture(pixels,n,n);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.anisotropy=4;
  texture.needsUpdate=true;
  return texture;
}

type Motif='maple'|'crow';

function medallion(motif:Motif) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const c=canvas.getContext('2d')!;
  c.translate(256,256);
  c.scale(2.56,2.56);
  const ink='#030303', clay='#c3c0b5';
  function disc(x:number,y:number,r:number,color:string){
    c.fillStyle=color;
    c.beginPath();
    c.arc(x,y,r,0,2*PI);
    c.fill();
  }
  c.fillStyle='#292a2b';
  c.fillRect(-100,-100,200,200);
  disc(0,0,96,'#88867e');
  disc(0,0,92,'#383838');
  disc(0,0,88,clay);
  c.fillStyle=ink;
  if(motif==='maple'){
    const half=new Path2D(`M0 -81 L9 -54 12 -58 14 -35 19 -39 13 -11
      32 -38 32 -32 57 -56 50 -31 56 -34 43 -12 49 -14 27 4
      52 -6 50 0 81 -6 60 12 67 14 43 22 47 25 23 26
      43 33 39 36 59 51 32 47 35 53 0 36 Z`);
    c.fill(half);
    c.save();
    c.scale(-1,1);
    c.fill(half);
    c.restore();
    c.fill(new Path2D('M-4 32 Q-3 55 -15 75 L-9 78 Q5 57 4 32 Z'));
  } else {
    c.fill(new Path2D(`M-59 56 L-67 45 -45 13
      Q-38 -17 -16 -33 C-8 -39 -9 -59 14 -65 Q34 -69 45 -49
      Q70 -43 77 -27 L44 -33 69 -25 41 -24
      Q38 -18 46 -6 L38 -10 42 3 35 0
      Q32 24 11 33 L17 52 33 57 12 58 5 38 -7 40
      -13 55 0 62 -23 59 -16 36 -24 34 -50 57 -47 46 Z`));
    disc(27,-47,4.7,clay);
    c.fillStyle=clay;
    c.fill(new Path2D(`M-47 32 Q-8 9 9 -21 Q9 5 -47 32 Z
      M-29 -10 Q-13 -32 9 -29 Q-8 -36 -29 -10 Z`));
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  return map;
}

export function hipRoofs(scene:T.Scene) {
  const courses=relief((u,v)=>{
    const lap=(v+1+.026*cos(u*2*PI))%1;
    const edge=lap<.032 ? .25 : lap<.066 ? 1 : .95-.26*lap**5;
    return edge+.034*sin(83*u+621*v)*cos(91*v-471*u);
  });
  const caps:Record<Motif,T.Matrix4[]>={maple:[],crow:[]};
  const up=new V(0,1,0),front=new V(0,0,-1);
  function seal(center:T.Vector3,out:T.Vector3,r:number,length:number,motif:Motif='maple') {
    const axis=out.clone().normalize();
    const right=up.clone().cross(axis).normalize();
    const vertical=axis.clone().cross(right);
    caps[motif].push(new T.Matrix4().makeBasis(vertical,axis,right).scale(new V(r,length,r)).setPosition(center));
  }

  const vertices:number[]=[],colors:number[]=[],indices:number[]=[],uv:number[]=[];
  const paint=new T.Color();
  const deep=0x15191f, slate=0x252b34, lip=0x515963, umber=0x462e24, cedar=0x925733;
  function point(v:T.Vector3,tint:number,u=.5,t=.25){
    paint.setHex(tint);
    vertices.push(v.x,v.y,v.z);
    colors.push(paint.r,paint.g,paint.b);
    uv.push(u,t);
    return vertices.length/3-1;
  }
  function quad(v:number,stride:number){
    indices.push(v-stride-1,v-1,v-stride,v-1,v,v-stride);
  }
  const p=new V(),matrix=new T.Matrix4();
  function place(part:T.BufferGeometry,tint:number,center:T.Vector3,q=new T.Quaternion(),size=new V(1,1,1)){
    const start=vertices.length/3, a=part.getAttribute('position');
    matrix.compose(center,q,size);
    for(let i=0;i<a.count;i++)point(p.fromBufferAttribute(a,i).applyMatrix4(matrix),tint);
    const index=part.index;
    if(index)for(let j=0;j<index.count;j++)indices.push(start+index.getX(j));
    else for(let j=0;j<a.count;j++)indices.push(start+j);
  }
  const block=new T.BoxGeometry();
  function beam(a:T.Vector3,b:T.Vector3,width:number,depth:number,tint:number){
    const direction=b.clone().sub(a);
    const scale=new V(width,direction.length(),depth);
    const spin=new T.Quaternion().setFromUnitVectors(up,direction.normalize());
    place(block,tint,a.clone().lerp(b,.5),spin,scale);
  }
  function cord(nodes:T.Vector3[],radius:number,tint:number,sides=6) {
    const line=new T.CatmullRomCurve3(nodes);
    place(new T.TubeGeometry(line,nodes.length+2,radius,sides),tint,new V());
  }

  const clay=new T.Shape();
  clay.moveTo(-.34,-.024);
  clay.quadraticCurveTo(-.42,.133,-.26,.16);
  clay.bezierCurveTo(-.146,.17,-.24,.343,-.104,.331);
  clay.lineTo(0,.436);
  clay.lineTo(.104,.331);
  clay.bezierCurveTo(.24,.343,.146,.17,.26,.16);
  clay.quadraticCurveTo(.42,.133,.34,-.024);
  clay.closePath();
  const tablet=new T.ExtrudeGeometry(clay,{depth:.104,bevelThickness:.012,bevelSize:.014,bevelSegments:1,curveSegments:3});
  function finial(origin:T.Vector3,normal:T.Vector3,scale=1,motif:Motif='maple') {
    const spin=new T.Quaternion().setFromUnitVectors(new V(0,0,1),normal);
    const local=(x:number,y:number,z:number)=>new V(x,y,z).multiplyScalar(scale).applyQuaternion(spin).add(origin);
    place(tablet,slate,origin,spin,new V(scale,scale,scale));
    seal(local(0,.185,.135),normal,.13*scale,.055*scale,motif);
    for(const side of [-1,1]){
      cord([[.011,.4],[.122,.289],[.169,.155],[.286,.115],[.309,.044],[.238,.027],[.222,.07]]
        .map(([x,y])=>local(side*x,y,.124)),.022*scale,lip,5);
    }
  }

  function roof(west:number,east:number,north:number,south:number,h:number,rise:number,hip:number) {
    const mid=(north+south)/2;
    const corners=[[west,north],[east,north],[east,south],[west,south]];
    const top=[west+hip,east-hip,east-hip,west+hip];
    const fascia=[[-.29,.012,umber],[-.192,.012,cedar],[-.168,.026,umber],[-.115,.022,deep],[-.076,.059,lip]];
    const rows=8;
    const height=(u:number,t:number)=>h-.066+.33*(2*u-1)**6*(1-t)**2+t*rise*(.59+.41*t);
    for(let k=0;k<4;k++){
      const next=(k+1)%4;
      const [x0,z0]=corners[k],[x1,z1]=corners[next];
      const len=hypot(x1-x0,z1-z0),out=new V((z1-z0)/len,0,(x0-x1)/len);
      const count=k===2 ? 12 : Math.round(len/(k===0?.294:.43));
      const samples=k===0?4:3,n=count*samples;
      const side=top[k]===top[next];
      const tileRows=Math.round((side?hip:(south-north)*.5)/.302);
      const edge=Array.from({length:n+1},(_,i)=>{
        const m=(2*i/n-1)**11;
        return new V(out.x-out.z*m,0,out.z+out.x*m);
      });
      for(let j=-fascia.length;j<=(side?rows-1:rows);j++)for(let i=0;i<=n;i++){
        const u=i/n,t=Math.max(0,j/rows);
        const x=(x0+(x1-x0)*u)*(1-t)+(top[k]+(top[next]-top[k])*u)*t;
        const z=(z0+(z1-z0)*u)*(1-t)+mid*t;
        const y=height(u,t);
        const flute=i%samples===0;
        if(j<0){
          const [drop,overhang,c]=fascia[j+fascia.length];
          const scallop=j===-1 ? (flute?.035:-.009) : 0;
          point(new V(x,y+drop+scallop,z).addScaledVector(edge[i],overhang),c,i/samples,.25);
        } else {
          const bulge=flute?.081:i%samples===2?-.012:.003;
          const v=new V(x,y+bulge*(1-t),z);
          if(!j)v.addScaledVector(edge[i],.096);
          point(v,flute?0x404a56:slate,i/samples,t*tileRows);
          if(!j && k===0 && flute && i && i<n)seal(new V(x,y,z-.08),new V(0,-.15,-1),.087,.168);
        }
        if(i && j>-fascia.length)quad(vertices.length/3-1,n+1);
      }
      if(side){
        const tip=point(new V(top[k],height(.5,1),mid),slate,count/2,tileRows);
        for(let v=tip-n-1;v<tip-1;v++)indices.push(v,tip,v+1);
      }
      const run=new V(top[k]-x0,0,mid-z0);
      const outer=run.clone().normalize().negate();
      const hipLine=Array.from({length:rows+1},(_,i)=>{
        const t=i/rows;
        return new V(x0,height(0,t)+.091,z0).addScaledVector(run,t);
      });
      cord(hipLine,.147,deep,8);
      cord(hipLine.map(v=>v.clone().addScaledVector(up,.122)),.101,0x3c454e,8);
      if(k===0 || (k===1 && east>0))finial(hipLine[0].clone().addScaledVector(outer,.068),outer,.89);
    }
    const y=height(.5,1);
    for(let j=0;j<4;j++){
      const a=new V(top[0]-.047*j,y+.096+j*.081,mid),b=new V(top[1]+.047*j,a.y,mid);
      beam(a,b,.091,.502-.036*j,j%2?slate:0x3a4047);
    }
    const ridge=[new V(top[0]-.246,y+.481,mid),new V(top[0]+.58,y+.423,mid),
      new V(top[1]-.58,y+.423,mid),new V(top[1]+.246,y+.481,mid)];
    cord(ridge,.142,0x38424c,10);
    for(const side of [-1,1]){
      const end=ridge[side<0?0:3].clone().addScaledVector(up,-.26);
      finial(end,new V(side,0,0),1.25);
    }
  }
  roof(main.west-1.41,main.east+1.1,main.north-1.92,main.south+1.18,main.height,4.63,5.15);
  roof(studyFrame.west-.95,studyFrame.east,studyFrame.north-1.95,studyFrame.south+.95,studyFrame.height,3.1,3.1);
  roof(bath.west-.96,bath.east-.17,bath.north-1.41,bath.south+.84,bath.height,2.35,2.86);

  const x=(porchGate.west+porchGate.east)/2-.2,z=studyFrame.north-3.04;
  const span=1.428;
  const arch=(t:number)=>3.316+1.205*t*(.36+.64*t);
  const ridge=arch(1);
  for(const side of [-1,1]){
    const outer=x+side*span, post=side<0 ? porchGate.west-.068 : main.west-.48;
    const feet=side<0 ? studyFrame.north-1.4 : main.north+.055;
    beam(new V(post,3.076,feet+.068),new V(post,3.076,z+.064),.118,.142,umber);
    beam(new V(post,2.722,feet),new V(post,3.071,z+.145),.087,.09,cedar);
    for(const t of [.04,.29,.54]){
      const px=x+side*span*(1-t),py=arch(t)-.092;
      beam(new V(px,py,z+.091),new V(px,py-.03,z+1.65),.081,.118,umber);
    }
    for(let j=0;j<=8;j++)for(let i=0;i<=32;i++){
      const t=j/8, run=i/32;
      const y=arch(t)+.041*cos(i*PI/2)-run*.05;
      point(new V(x+side*span*(1-t),y,z+2.636*run),i%4===0?0x43505c:slate,i/4,5*t);
      if(i && j)quad(vertices.length/3-1,33);
      if(!j && i%4===0)seal(new V(outer,arch(t)-run*.05,z+2.636*run),new V(side,-.12,0),.089,.16);
    }
    for(const [offset,depth,c] of [[-.192,.023,umber],[-.131,0,0xa66f40],[-.089,-.016,deep],[-.035,-.022,lip]]){
      const nodes=Array.from({length:9},(_,i)=>new V(outer-side*span*i/8,arch(i/8)+offset,z+depth));
      cord(nodes,offset<-.15?.068:.036,c,8);
    }
  }
  for(let i=-16;i<=16;i++){
    const px=x+span*i/16, py=arch(1-abs(i)/16);
    point(new V(px,3.105,z+.27),umber);
    point(new V(px,py-.042,z+.27),0xe7d9bf);
    if(i>-16)quad(vertices.length/3-1,2);
  }
  for(let i=-8;i<=8;i++){
    const px=x+span*i/8;
    beam(new V(px,3.079,z+.224),new V(px,arch(1-abs(i)/8)-.075,z+.224),.044,.087,umber);
  }
  beam(new V(x-span,3.076,z+.19),new V(x+span,3.076,z+.19),.145,.168,umber);
  beam(new V(x-span+.014,3.02,z+.128),new V(x+span-.014,3.02,z+.128),.026,.077,cedar);
  seal(new V(x,3.59,z+.117),front,.273,.166);
  cord([new V(x,ridge+.103,z-.103),new V(x,ridge+.048,z+.697),new V(x,ridge+.009,z+2.72)],.131,deep,10);
  finial(new V(x,ridge-.047,z-.112),front,1.07,'crow');

  const chain=new V(porchGate.west-1.07,0,studyFrame.north-2.014);
  const cup=new T.LatheGeometry([[.019,0],[.048,.045],[.083,.111],[.091,.124],[.08,.124],[.021,.023]]
    .map(([r,h])=>new T.Vector2(r,h)),10);
  beam(new V(chain.x,3.739,chain.z+.118),new V(chain.x,3.739,chain.z-.062),.102,.086,0x557368);
  beam(chain,new V(chain.x,studyFrame.height-.075,chain.z),.012,.012,0x634438);
  for(let j=0;j<18;j++){
    place(cup,j%4===0?0x547460:0x9a6042,new V(chain.x,.264+j*.191,chain.z));
  }
  const basin=new T.LatheGeometry([[.17,-.19],[.278,.083],[.293,.184],[.229,.188],[.199,.104],[.044,.061]]
    .map(([r,h])=>new T.Vector2(r,h)),18);
  place(basin,0x595b56,chain);
  place(new T.CylinderGeometry(.206,.195,.03,20),0x334442,new V(chain.x,.109,chain.z));

  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const skin=new T.Mesh(g,new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.39,metalness:.12,map:courses,bumpMap:courses,
    bumpScale:.008,envMapIntensity:.45,emissive:0x0a0d11,
  }));
  skin.name='屋檐与瓦面';
  scene.add(skin);

  const end=new T.CylinderGeometry(1,.86,1,28);
  const {uv:tex,normal}=end.attributes;
  for(let i=0;i<tex.count;i++)if(normal.getY(i)<1)tex.setXY(i,0,0);
  for(const motif of ['maple','crow'] as const){
    const crest=medallion(motif);
    const ornaments=new T.InstancedMesh(end,new T.MeshPhysicalMaterial({
      map:crest,bumpMap:crest,bumpScale:.003,color:0x969da3,
      emissiveMap:crest,emissive:0x34302c,roughness:.76,specularIntensity:.12,envMapIntensity:.23,
    }),caps[motif].length);
    caps[motif].forEach((m,i)=>ornaments.setMatrixAt(i,m));
    ornaments.name=motif==='maple'?'黑枫叶瓦当':'玄关脊顶乌鸦纹';
    scene.add(ornaments);
  }
}
