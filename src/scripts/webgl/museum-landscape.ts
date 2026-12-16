import * as T from 'three';
import { plantForest } from './museum-forest';
import { bridgePoint, fallAngle } from './museum-trail';

const {sin,cos,abs,max,min,exp,PI}=Math;
const tau=2*PI;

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

function strata(group:T.Group,sky:Sky) {
  const banks:T.Vector3[]=[];
  const offsets=[.82,1.51,-1.36,4.72];
  const coords:number[]=[],uv:number[]=[],indices:number[]=[];
  const n=1200;
  for(const [layer,radius] of [38,53,72,96].entries()){
    const phase=offsets[layer];
    for(let j=0;j<=n;j++){
      const theta=tau*j/n-PI;
      let relief=0;
      for(let k=0;k<9;k++){
        const freq=[4,7,16,29,49,91,201,513,973][k];
        relief+=sin(theta*freq+phase*(k+1)+.46*cos(theta*7+k))*.625**k;
      }
      const sun=sky.sun.value;
      const light=max(0,sin(theta)*sun.x-cos(theta)*sun.z)/Math.hypot(sun.x,sun.z);
      let h=([2.98,6.7,12.1,20.6][layer]+relief*[1.6,2.6,3.4,5.4][layer])*(1-.46*light**16);
      let r=radius;
      if(!layer){
        const along=(theta-fallAngle)*radius;
        const ledge=1-T.MathUtils.smoothstep(abs(along),3.2,10.5);
        const cut=T.MathUtils.smoothstep(abs(along),.71,1.82);
        const fault=.44*cos(3*along)+.32*sin(7*along)+.14*sin(18*along);
        const bank=1.42+.72*cos(along*.67)+fault-.165*along;
        h=h*(1-ledge)+(5.46+cut*bank)*ledge;
        r+=ledge*cut*(fault*.85-.47);
        const spur=exp(-((abs(along+.95)-6.4)**2)*.32);
        r-=spur*1.95;
        h=h*(1-spur)+(1.4+.56*sin(3*along))*spur;
        if(abs(along)>2.15 && abs(along)<16)banks.push(new T.Vector3(sin(theta)*r,h,-cos(theta)*r));
      } else if (layer===1) {
        const pass=theta-fallAngle;
        h+=exp(-pass*pass*19.)*(1.28+1.65*sin(pass*16.));
      }
      const first=coords.length/3;
      for(let row=0;row<=3;row++) {
        const k=first+row;
        const d=(1-row/3);
        const depth=r-d*(6+2.8*sin(theta*16+phase)+1.3*cos(theta*37));
        coords.push(sin(theta)*depth,h-d*(h+23),-cos(theta)*depth);
        uv.push(layer,row/3);
        if (j && row) indices.push(k-5,k-1,k,k-5,k,k-4);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  const material=new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:sky, vertexShader:vertex,
    fragmentShader:noiseGLSL+`
      varying vec3 world;
      varying vec2 band;
      uniform vec3 sun;
      void main(){
        vec3 view=normalize(world-cameraPosition);
        float lit=max(0.,dot(view,sun));
        float layer=band.x/3.;
        float sweep=atan(world.x,-world.z)*length(world.xz);
        vec2 q=vec2(sweep,world.y);
        float face=noise(q*.21+vec2(.12*q.y,0.));
        float fold=noise(q*vec2(.61,.22)+face*2.);
        float trees=noise(q*vec2(2.27,1.23)+fold*1.6);
        float needles=noise(q*vec2(8.7,4.1))-.5;
        float side=.44*face+.36*fold+.27*trees+.18*needles;
        float cliff=1.-smoothstep(1.55,4.7,abs(atan(world.x,-world.z)-(${fallAngle}))*38.+2.*(trees-.5));
        vec3 green=mix(vec3(.017,.043,.047),vec3(.14,.24,.099),smoothstep(.33,.85,side));
        float crag=noise(q*vec2(2.4,.45)+face*.7);
        vec3 slate=vec3(.063,.087,.098)*(.42+1.5*crag);
        float crack=fract(3.8*world.y+.92*q.x+2.1*fold);
        slate*=.72+.43*smoothstep(.01,.14,crack);
        vec3 surface=mix(green,slate,cliff*(1.-smoothstep(.0,.24,layer)));
        surface=mix(surface,vec3(.059,.117,.177)*(.28+1.17*side),smoothstep(0.,.73,layer));
        float cloud=noise(q*vec2(.087,.74)+face);
        float valley=.29*exp(-abs(world.y+2.+cloud*2.-layer*12.)*.39);
        vec3 mist=mix(vec3(.26,.421,.612),vec3(.91,.68,.39),.087+.75*pow(lit,6.));
        float haze=clamp(.032+.51*layer+.12*pow(lit,5.)+valley*(.64+cloud),.0,.88);
        gl_FragColor=vec4(mix(surface,mist,haze),1.);
        #include <colorspace_fragment>
      }`,
  });
  group.add(new T.Mesh(geometry,material));
  return banks;
}

function ravine(group:T.Group, sky:Sky) {
  const vertices:number[]=[],uv:number[]=[],indices:number[]=[];
  const steps=42,columns=30;
  for(let j=0;j<=steps;j++){
    const t=.68*j/steps, y=5.465-20*t*t;
    const radius=38.14-6.6*t;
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
  plungePool(group,sky);
}

function plungePool(group:T.Group,sky:Sky) {
  const level=-3.49;
  const positions:number[]=[],uv:number[]=[],indices:number[]=[];
  const sections=88;
  const sides=[-1.8,-1.29,-1.13,-1,-.5,0,.5,1,1.13,1.29,1.8];
  for(let j=0;j<=sections;j++){
    const l=5.3-15.3*j/sections;
    const bend=-.79+.12*sin(1.2*l)+4.26*T.MathUtils.smoothstep(-l,.15,9.5);
    const width=.81+2.62*exp(-(((l-.14)/3.34)**2));
    const y=level-.058*max(0,-l-2)-.42*max(0,-l-5.3)**1.74;
    for(let k=0;k<sides.length;k++){
      const s=sides[k];
      const split=.39*sin(l*2.3+s)+.29*sin(5*l+2*s)+.32*cos(12*l+s);
      const rim=abs(s)-1;
      const d=bend+s*(width+.37*split)+Math.sign(s)*max(0,rim)*3.8;
      const bank=rim<=0 ? 0 : rim>.5 ? -14 : rim*3.75*(1+.48*split);
      const {x,z}=bridgePoint(d,l);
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
        vec2 q=world.xz;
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
          float radius=length((p+vec2(.12,-.63))*vec2(.66,1.));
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
    const {x,z}=bridgePoint(-.93+cos(a)*1.59,.65+.84*sin(a));
    mist.setMatrixAt(i,new T.Matrix4().makeTranslation(x,level+.14,z));
  }
  mist.renderOrder=2;
  const centre=bridgePoint(-.93,.65);
  mist.boundingSphere=new T.Sphere(new T.Vector3(centre.x,level+.9,centre.z),4.3);
  group.add(mist);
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

export function landscape(scene:T.Scene,sunDirection:T.Vector3) {
  let seed=51427;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const world={sun:{value:sunDirection},time:{value:0}};
  const group=new T.Group();
  group.userData.exterior=true;
  const banks=strata(group,world);
  ravine(group,world);
  plantForest(group,world,random,banks);
  flock(group,world);
  scene.add(group);
  return (time:number)=>{world.time.value=time;};
}
