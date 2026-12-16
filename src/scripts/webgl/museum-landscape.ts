import * as T from 'three';
import { plantForest } from './museum-forest';
import { bridgeLocal, bridgePoint, fallAngle } from './museum-trail';

const {sin,cos,abs,max,exp,PI}=Math;
const tau=2*PI;
const fallRadius=43.2;
const poolLevel=-3.49;
const impactRadius=fallRadius-6.6*Math.sqrt((5.465-poolLevel)/20);
const impact=bridgeLocal(sin(fallAngle)*impactRadius,-cos(fallAngle)*impactRadius);

type Sky = { sun:{value:T.Vector3}; time:{value:number} };
const noiseGLSL=`
  float hash(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise(vec2 p) {
    vec2 ij=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(ij), hash(ij+vec2(1,0)), f.x),
               mix(hash(ij+vec2(0,1)), hash(ij+1.), f.x), f.y);
  }`;

const vertex=`
  varying vec3 world;
  varying vec2 band;
  void main(){
    world=(modelMatrix*vec4(position,1.)).xyz;
    band=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`;

const terrainVertex=`
  varying vec3 world, slope;
  varying vec2 band;
  void main(){
    world=position;
    band=uv;
    slope=-normal;
    gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
  }`;

async function cloudField(pause:()=>Promise<void>) {
  const n=64;
  const field=new Uint8Array(n**3);
  let seed=371;
  for(const size of [4,8,16,32]){
    await pause();
    const lattice=Float32Array.from({length:size**3},()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296));
    const stride=n/size;
    const offsets=Array.from({length:n},(_,i)=>{
      const a=Math.floor(i/stride),t=i/stride-a;
      return [a,(a+1)%size,t*t*(3-2*t)];
    });
    const mix=T.MathUtils.lerp;
    const gain=255*(32/size)/15;
    let index=0;
    for(const [z0,z1,w] of offsets)for(const [y0,y1,v] of offsets){
      const a=(z0*size+y0)*size,b=(z0*size+y1)*size;
      const c=(z1*size+y0)*size,d=(z1*size+y1)*size;
      for(let x=0;x<n;x++){
        const [i,j,u]=offsets[x];
        const lo=mix(mix(lattice[a+i],lattice[a+j],u),mix(lattice[b+i],lattice[b+j],u),v);
        const hi=mix(mix(lattice[c+i],lattice[c+j],u),mix(lattice[d+i],lattice[d+j],u),v);
        field[index++]+=Math.round(gain*mix(lo,hi,w));
      }
    }
  }
  const texture=new T.Data3DTexture(field,n,n,n);
  texture.format=T.RedFormat;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.wrapS=texture.wrapT=texture.wrapR=T.RepeatWrapping;
  texture.needsUpdate=true;
  return texture;
}

function highlands(group:T.Group,sky:Sky,field:T.Data3DTexture) {
  const xyz:number[]=[],uv:number[]=[],faces:number[]=[];
  const steps=1024,rows=4;
  const ridges=[
    {radius:92,level:-7.4,amplitude:6.6,phase:.72},
    {radius:161,level:.5,amplitude:12,phase:2.83},
    {radius:264,level:14,amplitude:20,phase:4.75},
    {radius:407,level:38,amplitude:31,phase:1.91},
  ];
  for(const [layer,{radius,level,amplitude,phase}] of ridges.entries()){
    for(let i=0;i<=steps;i++){
      const a=tau*(i%steps)/steps;
      const azimuth=a+.046*sin(6*a+phase)+.031*cos(9*a-phase);
      const rolling=.47*sin(5*azimuth+phase*2)+.39*cos(7*a+phase)+.34*sin(11*a-phase*3);
      const hollow=.61*cos(3*a+phase)+.33*sin(14*a-2*phase);
      let detail=0;
      for(let k=0;k<6;k++){
        detail+=.177*.655**k*sin([18,31,63,119,233,411][k]*a+phase*(k+3)+1.95*sin(9*a+phase));
      }
      const ridge=level+amplitude*(rolling+.4*hollow+detail);
      const h=layer===3 ? max(ridge,22+5*rolling+7*detail) : ridge;
      const r=radius*(1+.085*sin(a*4-phase)+.061*cos(9*a+phase)+.048*hollow);
      for(let j=0;j<=rows;j++) {
        const u=j/rows;
        const gully=.53*sin(a*13+phase-u*2.8)+.32*cos(a*24+2.4*u-phase)+.15*sin(a*67+u*4.2);
        const shoulder=r-radius*(.245+.057*gully)*u;
        const y=h-(h+22+radius*.2)*u+Math.sin(u*PI)*amplitude*(.37*gully+.15*hollow);
        const v=xyz.length/3;
        xyz.push(-10+sin(a)*shoulder,y,-12-cos(a)*shoulder);
        uv.push(layer,u);
        if(i&&j)faces.push(v-rows-2,v-1,v,v-rows-2,v,v-rows-1);
      }
    }
  }
  const floor=xyz.length/3;
  xyz.push(-10,-42,-12);
  uv.push(0,1);
  for(let i=rows;i<steps*(rows+1);i+=rows+1)faces.push(i,floor,i+rows+1);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{...sky,field:{value:field}},
    vertexShader:terrainVertex,
    fragmentShader:noiseGLSL+`
      varying vec3 world, slope;
      varying vec2 band;
      uniform vec3 sun;
      uniform float time;
      uniform highp sampler3D field;
      vec3 vapour(vec3 v,float end,vec3 land,float glow){
        if(v.y>.105)return land;
        vec3 shade=mix(vec3(.061,.117,.178),vec3(.16,.153,.158),glow);
        vec3 lit=mix(vec3(.89,.985,1.08),vec3(1.22,.92,.69),glow);
        vec3 wind=vec3(.405,.011,-.17)*time;
        float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        float remaining=1.,light=0.,t=5.;
        for(int i=0;i<32;i++){
          float stepSize=min(1.17+t*.111,end-t);
          vec3 p=cameraPosition+v*(t+stepSize*(.455+.09*jitter));
          t+=stepSize;
          float radius=length(p.xz+vec2(10.,12.));
          float farBank=smoothstep(48.,238.,radius);
          float level=-13.8+clamp((radius-48.)*.087,-2.8,23.);
          float above=(p.y-level)/(6.3+farBank*5.);
          if(above<2.15){
            vec3 uv=(p-wind)*vec3(.0084,.018,.0084);
            float billow=textureLod(field,uv,0.).r;
            float curl=textureLod(field,uv.zxy*3.17+time*vec3(.0008,-.0019,.0006),0.).r;
            float stream=textureLod(field,(p-wind*1.38)*vec3(.0048,.038,.0067),0.).r;
            float bank=(stream-.5)+(billow-.5)*5.6+(curl-.5)*2.15;
            float density=smoothstep(-.58,.79,bank-above)*(1.-smoothstep(.68,2.15,above));
            float mass=density*stepSize*.088/(1.+farBank*4.8);
            float alpha=1.-exp(-mass);
            float shadow=textureLod(field,uv+sun*.046,0.).r;
            float scatter=.28+.21*above+2.2*(billow-shadow)+.435*(curl-.5);
            light+=remaining*alpha*clamp(scatter,.065,1.);
            remaining*=1.-alpha;
          }
          if(t>=end||remaining<.006)break;
        }
        vec3 clouds=shade*(1.-remaining)+(lit-shade)*light;
        return mix(land*remaining+clouds,land,smoothstep(.044,.105,v.y));
      }
      void main(){
        vec3 ray=world-cameraPosition;
        float distanceToEye=length(ray);
        vec3 v=ray/distanceToEye;
        float glow=pow(max(0.,dot(v,sun)),4.);
        float layer=band.x/3.;
        vec3 n=normalize(slope);
        float sunward=.5+.5*dot(n,sun);
        vec2 p=world.xz*.21+world.y*vec2(.128,.168);
        float fold=noise(p);
        float needles=noise(p*3.7+fold*1.3);
        float green=smoothstep(.21,.88,.69*fold+.31*needles);
        vec3 base=mix(vec3(.019,.055,.069),vec3(.055,.097,.099),green);
        base*=.72+.45*sunward*sunward;
        base+=vec3(.064,.052,.022)*pow(sunward,5.)*green;
        vec3 air=mix(vec3(.344,.475,.609),vec3(.97,.68,.408),glow);
        float fade=1.-exp(-.0031*max(0.,distanceToEye-46.));
        vec3 mountain=mix(base,air,fade);
        mountain=mix(mountain,air,smoothstep(.0,.52,band.y)*(.27+.16*layer));
        gl_FragColor=vec4(vapour(v,distanceToEye,mountain,glow),1.);
        #include <colorspace_fragment>
      }`,
  });
  mat.addEventListener('dispose',()=>field.dispose());
  const peaks=new T.Mesh(geo,mat);
  peaks.name='云岭';
  peaks.renderOrder=1;
  group.add(peaks);
}

function headwall(group:T.Group,sky:Sky) {
  const banks:T.Vector3[]=[],xyz:number[]=[],uv:number[]=[],index:number[]=[];
  const rows=18,count=136;
  for(let i=0;i<=count;i++){
    const a=(i/count-.5)*23;
    const side=abs(a);
    const shoulder=T.MathUtils.smoothstep(side,.83,2.8);
    const drop=max(0,side-2.22);
    const h=5.45+shoulder*(.89+.57*sin(a*1.37)-.217*a+.22*sin(a*3.4))-.245*drop*drop;
    const backing=fallRadius+.08+shoulder*(.22*cos(a*1.52)+.13*sin(a*4.1)+.075*side*side);
    for(let j=0;j<=rows;j++){
      const t=j/rows;
      const slip=.38*sin(2.73*a+t*3.8)+.19*cos(6.38*a-5.*t)+.1*sin(14*a+.7*j);
      const r=backing-t*2.64+slip*(shoulder+.45*t);
      const y=h-(h+21)*t+.24*sin(t*PI)*cos(a*2.3+j);
      const x=sin(fallAngle)*r+cos(fallAngle)*a;
      const z=-cos(fallAngle)*r+sin(fallAngle)*a;
      const v=xyz.length/3;
      xyz.push(x,y,z);
      uv.push(a,y);
      if(j===0&&side>1.67&&h>-8&&i%2===0)banks.push(new T.Vector3(x,y,z));
      if(j&&i)index.push(v-rows-2,v-1,v,v-rows-2,v,v-rows-1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mat=new T.ShaderMaterial({
    uniforms:sky,side:T.DoubleSide,
    vertexShader:terrainVertex,
    fragmentShader:noiseGLSL+`
      varying vec3 world,slope;
      varying vec2 band;
      uniform vec3 sun;
      void main(){
        vec2 q=band*vec2(.78,.49);
        float large=noise(q);
        float mid=noise(q*3.7+large);
        float fine=noise(q*19.1+mid);
        float moss=smoothstep(.44,.85,large+.23*mid+.11*fine)*smoothstep(.82,2.7,abs(band.x));
        float seam=abs(fract(band.y*.86+.24*band.x+.19*mid+.054*fine)-.5);
        vec3 stone=mix(vec3(.094,.107,.12),vec3(.079,.133,.074),moss);
        stone*=(.48+.82*mid+.31*fine)*(.82+.18*smoothstep(.01,.086,seam));
        stone*=.68+.72*abs(dot(normalize(slope),sun));
        float haze=clamp(.14+.013*length(world-cameraPosition)+.58*(1.-smoothstep(-12.,2.,world.y)),.0,.96);
        gl_FragColor=vec4(mix(stone,vec3(.31,.42,.49),haze*haze),1.);
        #include <colorspace_fragment>
      }`,
  });
  const face=new T.Mesh(geo,mat);
  face.name='瀑口';
  group.add(face);
  return banks;
}

function ravine(group:T.Group, sky:Sky) {
  const vertices:number[]=[],uv:number[]=[],indices:number[]=[];
  const steps=42,columns=30;
  for(let j=0;j<=steps;j++){
    const t=.68*j/steps, y=5.465-20*t*t;
    const radius=fallRadius-6.6*t;
    for(let k=0;k<=columns;k++){
      const u=k/columns;
      const a=fallAngle+((u-.5)*(2.17+5.76*t)+.16*sin(t*8))/radius;
      const r=radius-.09*cos(u*34+t*4)-.035*sin(u*75);
      const i=vertices.length/3;
      vertices.push(sin(a)*r,y,-cos(a)*r);
      uv.push(u,t);
      if(j&&k) indices.push(i-columns-2,i-1,i,i-columns-2,i,i-columns-1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  const curtain=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms:sky, side:T.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:false,vertexShader:vertex,
    fragmentShader:noiseGLSL+`
      uniform float time;
      varying vec2 band;
      void main(){
        float fall=band.y-.46*time;
        float spray=noise(vec2(28.*band.x,fall*57.));
        float streams=noise(vec2(14.*band.x+spray*.32,fall*9.));
        float striation=noise(vec2(35.*band.x,fall*17.));
        float margin=min(band.x,1.-band.x);
        float mask=smoothstep(.15,.245,margin-.091*(spray-.5));
        float lace=noise(vec2(81.*band.x+spray*1.81,fall*12.));
        float white=.41*streams+.28*spray+.19*striation+.2*lace;
        vec3 water=mix(vec3(.103,.234,.255),vec3(1.13,1.28,1.31),white);
        float veil=noise(vec2(7.*band.x+.23*time,band.y*16.-.32*time));
        float foam=smoothstep(.01,.18,margin)*(.18+.42*veil)*smoothstep(.01,.32,band.y);
        foam+=.33*exp(-abs(.13-band.y)*19.)*smoothstep(.04,.34,margin)*spray;
        foam+=.31*smoothstep(.35,.67,band.y)*spray*smoothstep(.03,.22,margin);
        float opacity=min(.97,mask*(.48+.4*streams+.12*lace)+foam);
        water+=vec3(.17,.26,.28)*foam;
        gl_FragColor=vec4(water,opacity);
        #include <colorspace_fragment>
      }`,
  }));
  curtain.renderOrder=1;
  group.add(curtain);
  return plungePool(group,sky);
}

function plungePool(group:T.Group,sky:Sky) {
  const level=poolLevel;
  const shore:T.Vector3[]=[];
  const positions:number[]=[],uv:number[]=[],indices:number[]=[];
  const sections=104;
  const sides=[-1.8,-1.48,-1.31,-1.2,-1.1,-1,-.5,0,.5,1,1.1,1.2,1.31,1.48,1.8];
  for(let j=0;j<=sections;j++){
    const l=impact.l+4.6-(impact.l+14.6)*j/sections;
    const bend=impact.d+.12*sin(1.2*l)+4.26*T.MathUtils.smoothstep(-l,.15,9.5);
    const width=.92+2.54*exp(-(((l-impact.l+.5)/3.34)**2))+.57*exp(-l*l/10);
    const y=level-.058*max(0,-l-2)-.42*max(0,-l-5.3)**1.74;
    for(let k=0;k<sides.length;k++){
      const s=sides[k];
      const split=.52*sin(l*1.76+s)+.29*sin(3.8*l+2*s)+.19*cos(7.6*l+s);
      const rim=abs(s)-1;
      const d=bend+s*(width+.37*split)+Math.sign(s)*max(0,rim)*3.8;
      const bank=rim<=0 ? 0 : .76*sin(rim*6.28)*(1+.36*split)-53*max(0,rim-.3)**2;
      const {x,z}=bridgePoint(d,l);
      if(abs(s)===1.1&&j%2===0&&y>-7)shore.push(new T.Vector3(x,y+bank-.27,z));
      const n=positions.length/3;
      positions.push(x,y+bank,z);
      uv.push(s,l);
      if(j&&k)indices.push(n-sides.length-1,n-1,n,n-sides.length-1,n,n-sides.length);
    }
  }
  const bed=new T.BufferGeometry();
  bed.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  bed.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  bed.setIndex(indices);
  const current=new T.ShaderMaterial({
    uniforms:sky,vertexShader:vertex,side:T.DoubleSide,
    fragmentShader:noiseGLSL+`
      uniform float time;
      varying vec3 world;
      varying vec2 band;
      void main(){
          vec2 q=world.xz+world.y*vec2(.26,.58);
        float edge=abs(band.x);
        vec3 colour;
        if(edge>1.){
          float crack=noise(q*3.1+world.y*.38);
          float grit=noise(q*26.+crack*2.1);
          float moss=smoothstep(.41,.9,noise(q*1.65)+.18*grit);
          colour=mix(vec3(.044,.055,.065),vec3(.067,.12,.047),moss);
          colour*=(.25+crack+.58*grit)*(.53+.47*smoothstep(1.,1.17,edge));
        } else {
          float t=time*.84;
          float l=band.y;
          vec2 p=vec2(band.x*3.4,l);
          float swirl=noise(p*vec2(1.2,2.1)+vec2(.28*t,.9*t));
          float froth=noise(p*vec2(8.,11.)+swirl*3.6+vec2(0.,t*2.1));
          float wave=noise(p*vec2(7.,5.)+vec2(froth,l+t));
          float radius=length((p-vec2(-.12,${impact.l.toFixed(4)}))*vec2(.66,1.));
          float ripples=sin(radius*15.-t*4.6+2.4*swirl);
          float white=1.-smoothstep(.45,2.12,radius+.56*(froth-.5));
          white+=smoothstep(.59,.88,froth+.11*swirl)*smoothstep(.51,.97,edge);
          white+=.21*pow(max(0.,ripples),5.)*froth*exp(-.46*radius);
          float shadow=smoothstep(.49,1.03,abs(l+.49+.14*swirl));
          colour=mix(vec3(.009,.061,.069),vec3(.029,.181,.158),swirl+.19*ripples);
          colour+=vec3(.16,.26,.32)*pow(wave,4.);
          colour=mix(colour,vec3(.62,.87,.86),min(1.,white*(.42+.87*froth)));
          colour*=(.48+.52*shadow)*(1.-.41*smoothstep(.75,1.,edge));
        }
        gl_FragColor=vec4(colour,1.);
        #include <colorspace_fragment>
      }`,
  });
  group.add(new T.Mesh(bed,current));

  const vapour=new T.ShaderMaterial({
    uniforms:sky,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      varying vec2 st;
      varying float lift,seed;
      void main(){
        seed=float(gl_InstanceID)*2.39996;
        lift=fract(.26*time+float(gl_InstanceID)*.618034);
        st=uv;
        vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        p.xy+=position.xy*vec2(2.3,1.57)*(.71+lift*.64);
        p.xyz+=mat3(viewMatrix)*vec3(.4*sin(seed+lift*5.),lift*1.6,lift*.54);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:noiseGLSL+`
      uniform float time;
      varying vec2 st;
      varying float lift,seed;
      void main(){
        vec2 q=(st-.5)*2.;
        float cloud=noise(st*vec2(3.,4.)+vec2(seed,-time*.44));
        float alpha=sin(3.14159*lift)*max(0.,1.-dot(q,q))*(.027+.24*cloud);
        gl_FragColor=vec4(.74,.86,.92,alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mist=new T.InstancedMesh(new T.PlaneGeometry(),vapour,18);
  for(let i=0;i<mist.count;i++){
    const a=i*2.39996;
    const {x,z}=bridgePoint(impact.d+cos(a)*1.59,impact.l+.84*sin(a));
    mist.setMatrixAt(i,new T.Matrix4().makeTranslation(x,level+.14,z));
  }
  mist.renderOrder=2;
  const centre=bridgePoint(impact.d,impact.l);
  mist.boundingSphere=new T.Sphere(new T.Vector3(centre.x,level+.9,centre.z),4.3);
  group.add(mist);
  return shore;
}

function flock(group:T.Group,sky:Sky) {
  const geometry=new T.BufferGeometry();
  const profile=[0,0,0, -.25,-.055,-.14, -.49,.054,-.055, -.69,.078,.17, -.28,.035,.046];
  const points=[...profile];
  for(let i=0;i<profile.length;i+=3)points.push(-profile[i],profile[i+1],profile[i+2]);
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setIndex([0,1,4, 1,2,4, 2,3,4, 5,6,9, 6,7,9, 7,8,9]);
  const birds=new T.InstancedMesh(geometry,new T.ShaderMaterial({
    uniforms:sky, side:T.DoubleSide,
    vertexShader:`
      uniform float time;
      void main(){
        float i=float(gl_InstanceID);
        float phase=.117*time+1.02+i*.238;
        vec3 center=vec3(-21.+5.25*cos(phase),6.95+.48*sin(phase*2.+i),-31.+3.1*sin(phase)-i*.91);
        vec3 p=position*(.52+i*.051);
        p.y+=abs(p.x)*(.22+.48*pow(max(0.,sin(time*.96+i)),6.)*sin(time*9.+i*.8));
        p.y+=p.x*.32*sin(.47*time+i*.55);
        vec3 t=vec3(-sin(phase),0,cos(phase));
        gl_Position=projectionMatrix*viewMatrix*vec4(center+p.z*t+vec3(t.z*p.x,p.y,-t.x*p.x),1.);
      }`,
    fragmentShader:`
      void main(){
        gl_FragColor=vec4(.043,.06,.069,1.);
        #include <colorspace_fragment>
      }`,
  }),4);
  birds.boundingSphere=new T.Sphere(new T.Vector3(-21,7,-32),9);
  group.add(birds);
}

export async function landscape(scene:T.Scene,sunDirection:T.Vector3,pause:()=>Promise<void>) {
  let seed=51427;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const world={sun:{value:sunDirection},time:{value:0}};
  const group=new T.Group();
  group.userData.exterior=true;
  const field=await cloudField(pause);
  await pause();
  highlands(group,world,field);
  scene.add(group);
  await pause();
  const banks=headwall(group,world);
  const shore=ravine(group,world);
  const forest=new T.Group();
  await plantForest(forest,world,random,banks,shore,pause);
  group.add(forest);
  flock(group,world);
  return (time:number)=>{world.time.value=time;};
}
