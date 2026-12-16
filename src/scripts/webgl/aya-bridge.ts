import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { bridgeEnd, bridgeHeight, bridgePoint } from './museum-trail';
import type { LightAssets } from './museum-light';

function finish(wood:T.Texture|null) {
  const material=new T.MeshStandardMaterial({
    map:wood,vertexColors:true,metalness:wood?0:.73,roughness:wood?.56:.35,
  });
  material.customProgramCacheKey=()=>wood?'bridge-wood':'bridge-metal';
  material.onBeforeCompile=shader=>{
    if(wood)shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor.rgb*=.16+1.68*texture2D(map,vMapUv).r;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float sky=inverseTransformDirection(normal,viewMatrix).y*.5+.5;
      outgoingLight+=diffuseColor.rgb*mix(vec3(.16,.108,.075),vec3(.29,.36,.43),sky);
      #include <opaque_fragment>`);
  };
  return material;
}

export function buildBridge(scene:T.Scene,assets:LightAssets):T.Mesh[] {
  const group=new T.Group();
  group.name='朱桥';
  group.userData.exterior=true;
  scene.add(group);
  const span=2*bridgeEnd, boards=56, pitch=span/boards, rail=.86;
  const wood=finish(assets.wood),metal=finish(null);
  const red=0xbc3e26, vermilion=0xd5522e, oxblood=0x77291e;
  const iron=0x302b27, brass=0xbd9054, timber=0x4b332b;
  const parts=new Map<T.Material,T.BufferGeometry[]>();

  function bend(g:T.BufferGeometry,station?:number) {
    const p=g.getAttribute('position');
    for(let i=0;i<p.count;i++){
      const d=p.getX(i),where=bridgePoint(d,p.getZ(i));
      p.setXYZ(i,where.x,p.getY(i)+bridgeHeight(station??d),where.z);
    }
    g.computeVertexNormals();
    return g;
  }
  function place(g:T.BufferGeometry,mat:T.Material,tint:number,d:number,y:number,l:number,
    grain:'across'|'along'|'upright'='along'){
    const p=g.getAttribute('position'),uv=g.getAttribute('uv');
    const pigment=new T.Color(tint),rgb=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)+d, h=p.getY(i)+y, z=p.getZ(i)+l;
      if(grain==='across')uv.setXY(i,.37*z+1.51*d,(x+h)*1.39);
      else if(grain==='upright')uv.setXY(i,.46*h+d,(x+z)*1.38);
      else uv.setXY(i,.37*x,(h+z)*1.41);
      const shade=grain==='across'&&y>-.1?1-.46*T.MathUtils.smoothstep(Math.abs(z),.52,.87):1;
      rgb[3*i]=pigment.r*shade;
      rgb[3*i+1]=pigment.g*shade;
      rgb[3*i+2]=pigment.b*shade;
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    bend(g.translate(d,y,l),grain==='upright'?d:undefined);
    if(!parts.has(mat))parts.set(mat,[]);
    parts.get(mat)!.push(g.index?g.toNonIndexed():g);
  }
  function beam(l:number,y:number,w:number,h:number,tint:number,length=span) {
    place(new T.BoxGeometry(length,h,w,boards),wood,tint,0,y,l);
  }
  const deck=[0x76503a,0x654536,0x6b4936,0x755340,0x644737,0x815740,0x6e503c];
  beam(0,-.104,1.82,.072,0x281e1a,span-.024);
  for(let i=0;i<boards;i++){
    const d=(i+.5)*pitch-bridgeEnd;
    place(new T.BoxGeometry(pitch-.005,.071,1.94,1,1,10),wood,deck[(i*5+Math.floor(i/5))%7],d,-.0355,0,'across');
    for(const side of [-1,1])for(const offset of [-.053,.053])
      place(new T.CircleGeometry(.009,8).rotateX(-Math.PI/2),metal,iron,d+offset,.001,side*.679);
  }

  for(let j=-4;j<=4;j++){
    const d=j*1.297;
    place(new T.BoxGeometry(.155,.159,2.103),wood,timber,d,-.206,0,'across');
    for(const side of [-1,1]){
      place(new T.BoxGeometry(.166,.168,.073),metal,iron,d,-.206,1.024*side);
      place(new T.BoxGeometry(.121,.121,.016),metal,brass,d,-.206,1.064*side);
    }
  }
  const cap=[[.003,0],[.102,0],[.102,.024],[.077,.03],[.072,.076],[.058,.084],
    [.068,.096],[.088,.118],[.089,.145],[.077,.169],[.042,.195],[.012,.222],[0,.252]];
  for(const side of [-1,1]){
    const l=rail*side;
    const rib=new T.BoxGeometry(span,.187,.213,boards),p=rib.getAttribute('position');
    for(let i=0;i<p.count;i++)if(p.getY(i)<0)
      p.setY(i,p.getY(i)-.42*(p.getX(i)/bridgeEnd)**2);
    place(rib,wood,0x573327,0,-.361,l*.81);
    beam(l,-.089,.139,.136,oxblood);
    beam(l,.077,.153,.135,red);
    beam(l,.159,.166,.029,vermilion);
    beam(l,.479,.095,.084,red);
    beam(l,.915,.092,.056,oxblood);
    place(new T.CylinderGeometry(.059,.059,span+.022,16,boards).rotateZ(Math.PI/2),wood,vermilion,0,.985,l);
    for(let i=-8;i<=8;i++){
      const d=i*.66, main=i%4===0;
      const w=main?.174:i%2===0?.098:.063;
      const height=main?1.162:.979;
      place(new RoundedBoxGeometry(w,height,w,1,.005),wood,red,d,height/2,l,'upright');
      if(!main)continue;
      for(const [y,h,r] of [[.195,.082,.1],[1.09,.064,.096]])
        place(new T.BoxGeometry(r*2,h,r*2),metal,iron,d,y,l,'upright');
      for(const y of [.239,1.126])
        place(new T.BoxGeometry(.197,.008,.197),metal,brass,d,y,l,'upright');
      for(const edge of [-1,1])for(const y of [.198,.481,.962])
        place(new T.SphereGeometry(.017,8,6),metal,brass,d,y,l+edge*(y<.2?.1:.088),'upright');
      place(new T.LatheGeometry(cap.map(([r,y])=>new T.Vector2(r,y)),20),metal,0x282827,d,1.151,l,'upright');
      place(new T.CylinderGeometry(.078,.078,.011,20),metal,brass,d,1.218,l,'upright');
    }
  }
  for(const [mat,batch] of parts){
    const mesh=new T.Mesh(mergeGeometries(batch),mat);
    mesh.castShadow=mesh.receiveShadow=true;
    group.add(mesh);
  }
  const strip=new T.PlaneGeometry(span,1.94,boards,1).rotateX(-Math.PI/2);
  const deckHit=new T.Mesh(bend(strip),new T.MeshBasicMaterial({visible:false}));
  group.add(deckHit);
  return [deckHit];
}
