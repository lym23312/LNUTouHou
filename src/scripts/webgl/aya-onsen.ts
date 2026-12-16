import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { LightAssets } from './museum-light';
import { museumSun } from './museum-bounce';
import { terrace } from './museum-plan';

const { PI, sin, cos, abs } = Math;
const midX = -21.125, midZ = -9.625, level = .215;
const spring = new T.Vector2(-22.98,-8.16);

function water(assets: LightAssets, time: {value:number}, fruit:T.Vector3[]) {
  const material=new T.ShaderMaterial({
    uniforms:{
      time, inlet:{value:spring}, sky:{value:assets.sky}, sun:{value:museumSun},
      mineral:{value:assets.wall[0]}, detail:{value:assets.wall[1]}, citrus:{value:fruit},
    },
    vertexShader:`
      uniform float time;
      uniform vec2 inlet;
      varying vec3 world;
      void main() {
        world=(modelMatrix*vec4(position,1.)).xyz;
        float r=length(world.xz-inlet);
        world.y+=.008*sin(24.*r-time*5.7)*exp(-1.45*r)+.004*cos(world.x*5.+world.z*6.-time*1.5);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D sky,mineral,detail;
      uniform vec2 inlet;
      uniform vec3 citrus[${fruit.length}];
      uniform vec3 sun;
      uniform float time;
      varying vec3 world;
      vec2 waves(vec2 p, float t) {
        vec2 a=p*vec2(7.,11.)+vec2(1.4*t,-1.63*t);
        vec2 b=p*vec2(12.4,6.3)+vec2(-1.83*t,1.3*t);
        return vec2(sin(a.x+.44*cos(b.y))+sin(b.x+a.y),
                    sin(a.y+.6*cos(b.x))+cos(b.y+a.x))*.021;
      }
      void main() {
        vec2 p=world.xz, radial=p-inlet;
        float r=length(radial);
        vec2 still=p-vec2(${midX},${midZ});
        float wall=min(2.98-abs(still.x),2.32-abs(still.y));
        vec2 offset=waves(p,time);
        vec2 grain=texture2D(detail,p*.41+vec2(.014,-.016)*time).xy-.5;
        offset+=grain*.29+waves(p*2.6,time*1.7)*.31;
        offset+=.176*cos(24.*r-time*5.7)*exp(-1.48*r)*radial/max(r,.012);
        vec3 normal=normalize(vec3(offset.x,1.,offset.y));
        vec3 v=normalize(cameraPosition-world);
        float cosEye=clamp(dot(normal,v),0.,1.);
        float depth=.25+.44*smoothstep(.27,.55,wall);
        vec3 ray=refract(-v,normal,.75);
        vec2 bed=p+ray.xz*depth/max(.4,-ray.y);
        float stone=texture2D(mineral,bed*.57).g;
        float speck=texture2D(mineral,bed*2.91).g;
        vec2 joint=abs(fract(bed*vec2(1.56,2.08))-.5);
        float border=smoothstep(.479,.5,max(joint.x,joint.y));
        vec3 lining=vec3(.34,.44,.393)*(.41+.79*stone+.34*speck)*(1.-.45*border);
        vec2 focus=waves(bed*.84+offset*.43,time);
        float lines=pow(max(0.,1.-19.*abs(focus.x+focus.y*.48)),4.);
        float facing=.46+.54*smoothstep(.02,.65,wall);
        float daylight=.55+.45*smoothstep(-2.1,1.,still.x-still.y*.52+1.4*(stone-.5));
        vec3 transmittance=exp(-vec3(3.28,1.49,1.39)*depth/max(.4,-ray.y));
        vec3 body=mix(vec3(.012,.163,.157),lining*(.69+.5*lines),transmittance);
        body*=daylight*facing;
        vec3 reflected=reflect(-v,normal);
        float az=atan(reflected.z,reflected.x)-atan(sun.z,sun.x);
        float el=asin(clamp(reflected.y,-1.,1.));
        vec3 hdr=texture2D(sky,vec2(.60034+az*.159155,.487+el*.31831)).rgb;
        vec3 dome=vec3(.29,.46,.58)+min(hdr,vec3(2.))*.49;
        float ridge=.242+.078*cos(az*8.)+.034*sin(az*15.)+.021*cos(az*53.);
        float aperture=1.-smoothstep(.48,.87,abs(reflected.x));
        aperture*=1.-smoothstep(-.1,.27,reflected.z);
        vec3 image=mix(vec3(.033,.071,.054),dome,smoothstep(ridge-.035,ridge+.016,el)*aperture);
        float glint=max(0.,dot(reflected,sun));
        float fresnel=.034+.94*pow(1.-cosEye,5.);
        vec3 result=mix(body,image,fresnel);
        result+=vec3(1.,.76,.46)*(4.8*pow(glint,770.)+.34*pow(glint,79.));
        for (int j=0;j<${fruit.length};j++) {
          vec2 d=(p-citrus[j].xz)/citrus[j].y;
          float radius=length(d);
          result*=.4+.6*smoothstep(.82,2.12,radius);
          result+=.094*max(0.,1.-5.*abs(radius-1.06));
        }
        float bubbles=(1.-smoothstep(.016,.19,r+.046*sin(time*6.+grain.x*9.)))*(.42+2.9*abs(grain.x));
        gl_FragColor=vec4(result+vec3(.67,.88,.9)*bubbles,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const pool=new T.Mesh(new T.PlaneGeometry(6.13,4.77,68,55),material);
  pool.rotation.x=-PI/2;
  pool.position.set(midX,level,midZ);
  return pool;
}

function vapour(time:{value:number}) {
  const material=new T.ShaderMaterial({
    uniforms:{time}, transparent:true,depthWrite:false, side:T.DoubleSide,
    forceSinglePass:true,
    vertexShader:`
      uniform float time;
      varying vec2 st;
      varying float seed;
      void main(){
        seed=float(gl_InstanceID)+1.;
        st=uv;
        vec3 p=position;
        p.x+=.129*sin(time*.47+seed)+.083*st.y*sin(seed*4.+time*.24);
        p.y*=.92+.11*cos(seed*3.+time*.75);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying vec2 st;
      varying float seed;
      uniform float time;
      float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
      float noise(vec2 p){
        vec2 k=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(k),hash(k+vec2(1,0)),f.x),mix(hash(k+vec2(0,1)),hash(k+1.),f.x),f.y);
      }
      void main(){
        float t=time*.147;
        vec2 uv=st*vec2(5.4,2.1)-vec2(t,t*1.57)+seed*5.23;
        float a=noise(uv);
        float wisp=noise(uv*1.94+vec2(1.3*a,-.71*t));
        vec2 center=(st-.5)*vec2(2.,1.76);
        float edge=1.-smoothstep(.08,1.,dot(center,center));
        float opacity=smoothstep(.04,.18,st.y)*(1.-smoothstep(.18,.98,st.y));
        opacity*=edge*(.036+.17*a+.088*wisp);
        gl_FragColor=vec4(.94,.934,.83,opacity);
        #include <colorspace_fragment>
      }`,
  });
  const mist=new T.InstancedMesh(new T.PlaneGeometry().translate(0,.5,0),material,12);
  const pose=new T.Object3D();
  for(let i=0;i<12;i++) {
    pose.position.set(midX+(i%4-1.5)*1.3+.13*sin(i),level-.045,midZ+(Math.floor(i/4)-1)*1.48+.12*cos(i));
    pose.rotation.y=.28*sin(i*5.7);
    pose.scale.set(2.25+.41*cos(i*4.7),.71+.48*(.5+.5*sin(i*2.3)),1);
    pose.updateMatrix();
    mist.setMatrixAt(i,pose.matrix);
  }
  mist.renderOrder=3;
  return mist;
}

export function surface(kind:'stone'|'wood'|'leaf'|'linen',assets:LightAssets) {
  const mat=new T.MeshStandardMaterial({
    vertexColors:true, roughness:kind==='stone'?.79:.88,
    map:kind==='stone'?assets.wall[0]:kind==='wood'?assets.wood:null,
    side:kind==='leaf'?T.DoubleSide:T.FrontSide,
  });
  mat.customProgramCacheKey=()=> 'onsen-'+kind;
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float up=inverseTransformDirection(normal,viewMatrix).y;
      outgoingLight+=diffuseColor.rgb*mix(vec3(.135,.104,.073),vec3(.268,.342,.38),up*.5+.5);
      #include <opaque_fragment>`);
    if(kind==='stone'||kind==='wood') {
      const wood=kind==='wood';
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        vec3 axis=abs(normal);
        vec2 projected=axis.y>.65 ? position.xz : axis.x>axis.z ? position.zy : position.xy;
        vMapUv=projected*${wood?'vec2(.38,1.23)':'vec2(.82)'};`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',wood?`
        diffuseColor.rgb*=.12+1.77*texture2D(map,vMapUv).r;`:`
        float p=texture2D(map,vMapUv).g;
        float g=texture2D(map,vMapUv*5.19).g;
        diffuseColor.rgb*=clamp(1.+1.64*(p-.527)+.85*(g-.524),.46,1.48);`);
    }
  };
  return mat;
}

type Point = [number,number,number];

export function onsen(scene:T.Scene,assets:LightAssets):{update:(time:number)=>void,surfaces:T.Mesh[]} {
  const group=new T.Group();
  group.userData.exterior=true;
  scene.add(group);
  let seed=721;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const clock={value:0};
  const rock=surface('stone',assets),wood=surface('wood',assets);
  const leaves=surface('leaf',assets),linen=surface('linen',assets);
  const light=new T.MeshBasicMaterial({vertexColors:true});
  const granite=0x78736b,slate=0x4c514f,cedar=0xa57244,rope=0x463327;
  const batches=new Map<T.Material,T.BufferGeometry[]>();
  const pose=new T.Object3D();
  function place(shape:T.BufferGeometry,mat:T.Material,tint:number,x:number,y:number,z:number,
    sx=1,sy=1,sz=1,rx=0,ry=0,rz=0) {
    pose.position.set(x,y,z);
    pose.scale.set(sx,sy,sz);
    pose.rotation.set(rx,ry,rz,'YXZ');
    pose.updateMatrix();
    const part=shape.index?shape.toNonIndexed():shape.clone();
    part.applyMatrix4(pose.matrix);
    const ink=new T.Color(tint);
    const rgb=new Float32Array(part.attributes.position.count*3);
    for(let j=0;j<rgb.length;j+=3)ink.toArray(rgb,j);
    part.setAttribute('color',new T.BufferAttribute(rgb,3));
    if(!batches.has(mat))batches.set(mat,[]);
    batches.get(mat)!.push(part);
  }
  const cube=new T.BoxGeometry();
  const rod=new T.CylinderGeometry(1,1,1,12);
  const binding=new T.CylinderGeometry(1,1,1,10,1,true);
  const nail=new T.CircleGeometry(.004,6).rotateX(-PI/2);
  function box(mat:T.Material,tint:number,x:number,y:number,z:number,w:number,h:number,d:number,r=0) {
    if(r)place(new RoundedBoxGeometry(w,h,d,1,r),mat,tint,x,y,z);
    else place(cube,mat,tint,x,y,z,w,h,d);
  }
  function tube(mat:T.Material,tint:number,x:number,y:number,z:number,r:number,len:number,axis='y'){
    place(rod,mat,tint,x,y,z,r,len,r,axis==='z'?PI/2:0,0,axis==='x'?PI/2:0);
  }
  function arc(points:Point[],r:number,tint:number,mat:T.Material=wood) {
    const curve=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)));
    place(new T.TubeGeometry(curve,18,r,8),mat,tint,0,0,0);
  }

  const deck=new T.Mesh(new T.PlaneGeometry(terrace.east-terrace.west,3.9).rotateX(-PI/2),
    new T.MeshBasicMaterial({visible:false,side:T.DoubleSide}));
  deck.position.set((terrace.west+terrace.east)/2,0,terrace.south-1.95);
  group.add(deck);
  box(wood,0x291d15,-21,-.205,-4.962,8.38,.24,3.924);
  for(let j=0;j<20;j++){
    const z=-3.098-j*.196;
    const joint=-22.77+1.97*(j%3)+.28*random();
    const species=[0xbf9161,0xb78653,0xbd8e5e,0xba875c];
    for(const [a,b] of [[terrace.west,joint],[joint,terrace.east]]) {
      box(wood,species[Math.floor(random()*4)],(a+b)/2,-.044,z,b-a-.004,.088,.191);
      for(const x of [a+.046,b-.046])for(const s of [-1,1])place(nail,wood,0x58412a,x,.0007,z+.062*s);
    }
  }
  box(rock,slate,-21,-.36,-9.88,8.4,.695,5.94);
  const usedStone=[0x777568,0x696d63,0x706f6a,0x57605c,0x878478];
  const colour=()=>usedStone[Math.floor(random()*usedStone.length)];
  for(let i=0;i<10;i++){
    const x=midX+(i-4.5)*.694;
    box(rock,colour(),x,.096,midZ-2.475,.69,.29,.448,.026);
    box(rock,colour(),x,.11,midZ+2.489,.689,.345,.425,.028);
    if (i===3||i===4||i===5) box(rock,0x928772,x,.097,-6.905,.69,.192,.344,.021);
  }
  for(const side of [-1,1])for(let i=0;i<7;i++){
    const z=midZ+(i-3)*.647;
    box(rock,colour(),midX+side*3.199,.11,z,.54,.35,.641,.027);
  }
  for (const side of [-1,1]){
    const x=-21+side*4.04;
    for(let j=0;j<63;j++){
      const z=-3.07-j*.123;
      const h=1.91-.066*Math.max(0,j-46)+random()*.036;
      tube(wood,[0x9b8449,0x807042,0xb49861][j%3],x,h*.5-.04,z,.059,h);
      for(let k=0;k<4;k++) {
        const y=.25+.34*k+.11*sin(3*j);
        if(y<h-.14)place(binding,wood,0x68532c,x,y,z,.062,.015,.062);
      }
    }
    for(const y of [.28,.94,1.67]){
      const len=y>1?5.8:7.67;
      tube(wood,0x9a7243,x-side*.076,y,-3-len/2,.048,len,'z');
      for(let j=0;j<len-.12;j+=.83)tube(wood,rope,x-side*.076,y,-3.13-j,.056,.048,'z');
    }
    for(let j=0;j<6;j++) {
      const z=-3.19-j*1.45;
      const h=j>4?1.12:2.01;
      box(wood,0x65452e,x-side*.013,h*.5-.05,z,.129,h,.127);
      box(wood,rope,x-side*.013,h-.044,z,.143,.06,.14);
    }
  }
  for (let j=0;j<=8;j++)box(wood,0x6c4731,-25+j,.332,-12.65,.072,.81,.072);
  box(wood,0x835637,-21,.723,-12.65,8.14,.053,.092);

  const basalt=new T.IcosahedronGeometry(1,2);
  const vertices=basalt.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
    vertices.setXYZ(i,x*(1+.076*cos(z*6.1+y)),Math.min(y,.79)+.053*cos(x*7-z*9),z*(1+.123*sin(x*4-y)));
  }
  basalt.computeVertexNormals();
  const n=new T.Vector3();
  for(let i=0;i<vertices.count;i++){
    n.fromBufferAttribute(basalt.attributes.normal,i)
      .lerp(new T.Vector3().fromBufferAttribute(vertices,i).normalize(),.76).normalize();
    basalt.attributes.normal.setXYZ(i,n.x,n.y,n.z);
  }
  function boulder(x:number,z:number,w:number,h:number,d:number) {
    const turn=random()*.93;
    place(basalt,rock,colour(),x,.093,z,w,h,d,.04,turn);
    if (h>.39)place(basalt,rock,0x637338,x,.093+h*.52,z,w*.81,h*.44,d*.82,.04,turn);
  }
  for(const side of [-1,1]){
    for(let j=0;j<9;j++){
      const z=-7.33-j*.594;
      boulder(midX+side*(3.15+random()*.18),z,.45+random()*.19,.31+random()*.71,.51+random()*.19);
      boulder(midX+side*(2.8+random()*.21),z+.04,.36,.21+random()*.14,.43);
    }
    for(let j=0;j<5;j++){
      boulder(midX+side*(2.86-j*.418),-12.3,.47,.26+random()*.33,.4);
    }
  }
  const leaf=new T.PlaneGeometry(1,1,2,6);
  for(let i=0;i<leaf.attributes.position.count;i++){
    const pos=leaf.attributes.position,x=pos.getX(i),t=pos.getY(i)+.5;
    pos.setXYZ(i,x*(1-t*t)*(.42+.78*sin(t*PI)),sin(2*t)*.56+.22*t,t*t+.1*abs(x));
  }
  leaf.computeVertexNormals();
  const petal=new T.SphereGeometry(1,7,4);
  for(let i=0;i<52;i++){
    const side=i%2===0?1:-1;
    const x=midX+side*(3.24+random()*.36),z=-7.24-random()*4.95;
    const size=.21+random()*.36,y=.28+random()*.38;
    for(let j=0;j<10;j++){
      const tint=[0x254932,0x386338,0x8d9d32,0x6b852c,0x4c7228][Math.floor(random()*5)];
      place(leaf,leaves,tint,x,y,z,.08+random()*.06,size*(1+random()),size,.39*random(),j*2.4+i);
    }
    if(i%6===0)for(let j=0;j<11;j++){
      const u=j*2.4,w=.128*random();
      place(petal,leaves,i%4?0xc17174:0xf7e5cf,x+cos(u)*w,y+size*.71+.06*random(),z+sin(u)*w,.044,.032,.044);
    }
  }

  const lx=-18.39,lz=-9.38;
  boulder(lx,lz,.49,.48,.53);
  for(const sign of [-1,1])for(const s of [-1,1]){
    box(rock,granite,lx+.15*s,.53,lz+.15*sign,.114,.365,.114);
    box(rock,slate,lx+.123*s,.9,lz+.123*sign,.042,.35,.042);
  }
  box(rock,granite,lx,.697,lz,.52,.089,.52,.017);
  box(light,0xffce74,lx,.897,lz,.247,.314,.247);
  for(const sign of [-1,1]){
    box(wood,rope,lx,.905,lz+sign*.126,.242,.016,.012);
    box(wood,rope,lx+sign*.126,.905,lz,.012,.016,.242);
  }
  const roof=new T.LatheGeometry([[0,0],[.518,.006],[.541,.065],[.496,.067],[.322,.118],[.182,.175],[.095,.247],[.075,.252],[0,.252]].map(([x,y])=>new T.Vector2(x,y)),8);
  place(roof,rock,0x62675d,lx,1.054,lz,1,1,1,0,PI/8);
  place(petal,rock,granite,lx,1.36,lz,.079,.104,.079);

  const sx=spring.x-.377,sz=spring.y;
  tube(wood,0x84592f,sx-.95,.59,sz,.083,1.03);
  tube(wood,0xc59a54,sx-.532,.939,sz,.078,1.064,'x');
  for(const d of [.08,.52,.865,.923,.98])tube(wood,d>.8?rope:0xa67e43,sx-d,.939,sz,.083,d>.8?.032:.023,'x');
  tube(wood,0xe2c182,sx,.939,sz,.077,.014,'x');
  tube(wood,0x312922,sx+.007,.939,sz,.062,.006,'x');
  const stream=new T.PlaneGeometry(1,1,10,24);
  for(let i=0;i<stream.attributes.position.count;i++){
    const a=stream.attributes.uv.getX(i)*2*PI,t=stream.attributes.uv.getY(i);
    const radius=.041-.016*t;
    stream.attributes.position.setXYZ(i,sx+.377*t+radius*cos(a)*t,.92-.045*t-.661*t*t+radius*cos(a)*(1.-t),sz+radius*sin(a));
  }
  stream.computeVertexNormals();
  const flow=new T.MeshStandardMaterial({color:0xbfe7e3,opacity:.67,roughness:.075,metalness:.32,transparent:true,depthWrite:false,side:T.DoubleSide});
  const jet=new T.Mesh(stream,flow);
  group.add(jet);

  const bx=-22.92,bz=-6.414;
  for(let i=0;i<20;i++){
    const a=2*PI*i/20;
    place(cube,wood,i%3===0?0xd0a269:0xdeaf70,bx+.184*sin(a),.133,bz+.184*cos(a),.056,.254,.016,0,a);
  }
  tube(wood,0xb67e43,bx,.029,bz,.181,.048);
  for(const y of [.052,.212]){
    place(new T.TorusGeometry(.194,.0064,5,24),wood,0x553c2b,bx,y,bz,1,1,1,PI/2);
  }
  const towel=new T.PlaneGeometry(.186,.51,14,26);
  for(let i=0;i<towel.attributes.position.count;i++){
    const pos=towel.attributes.position, x=pos.getX(i),v=towel.attributes.uv.getY(i);
    const angle=(v-.5)*PI;
    pos.setXYZ(i,x,.046+.235*cos(angle)+.007*sin(87*x+v),.158+.092*sin(angle)+.011*cos(v*15+x*14));
  }
  towel.computeVertexNormals();
  linen.side=T.DoubleSide;
  place(towel,linen,0xf5e8d1,bx,0,bz,1,1,1,0,.71);
  arc([[bx-.44,.025,bz+.093],[bx-.404,.053,bz-.10],[bx-.38,.083,bz-.27]],.017,0xc99b66);
  tube(wood,0xbe9059,bx-.38,.06,bz-.275,.078,.102);
  tube(wood,0x805533,bx-.38,.111,bz-.275,.066,.003);

  for(const [mat,parts] of batches) {
    const mesh=new T.Mesh(mergeGeometries(parts),mat);
    mesh.castShadow=mat!==light;
    mesh.receiveShadow=true;
    group.add(mesh);
  }
  const resting=[
    [-22.45,.065,-7.59],[-22.64,.059,-7.48],[-22.13,.053,-7.64],
    [-19.52,.06,-8.24],[-19.71,.056,-8.35],[-20.53,.051,-10.45],
  ];
  const fruit=resting.map(()=>new T.Vector3());
  const rind=new T.SphereGeometry(1,18,12);
  const pos=rind.attributes.position;
  const tint=new T.BufferAttribute(new Float32Array(pos.count*3),3);
  for(let i=0;i<pos.count;i++){
    const v=pos.getY(i), tip=abs(v);
    const c=new T.Color(v>.94?0x878335:0xffb921);
    c.multiplyScalar(.84+.14*random()+.18*v);
    tint.setXYZ(i,c.r,c.g,c.b);
    pos.setY(i,v*(.908-.14*tip**14));
  }
  rind.setAttribute('color',tint);
  rind.computeVertexNormals();
  const twig=new T.SphereGeometry(1,8,4).scale(.197,.038,.42).rotateX(.39).translate(.06,.907,.31);
  const green=new T.BufferAttribute(new Float32Array(twig.attributes.position.count*3),3);
  for(let i=0;i<green.count;i++)green.setXYZ(i,.115,.26,.036);
  twig.setAttribute('color',green);
  const yuzu=new T.InstancedMesh(mergeGeometries([rind,twig]),linen,fruit.length);
  yuzu.instanceMatrix.setUsage(T.DynamicDrawUsage);
  group.add(yuzu,water(assets,clock,fruit),vapour(clock));
  function update(t:number) {
    clock.value=t;
    resting.forEach(([x,r,z],i)=>{
      const a=t*.63+i*2.61;
      fruit[i].set(x+.024*sin(a),r,z+.03*cos(a*.67));
      pose.position.set(fruit[i].x,level+.011+.005*cos(2.1*t+i),fruit[i].z);
      pose.scale.setScalar(r);
      pose.rotation.set(.11*cos(a),i*4.1+.23*sin(a),.14*sin(a));
      pose.updateMatrix();
      yuzu.setMatrixAt(i,pose.matrix);
    });
    yuzu.instanceMatrix.needsUpdate=true;
  }
  update(0);
  return {surfaces:[deck],update};
}
