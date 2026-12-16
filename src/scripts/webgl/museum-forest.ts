import * as T from 'three';
import { groveTrees, main, study, terrace } from './museum-plan';
import { bridgeLocal, bridgePoint, bridgeEnd, descentLevel, trailHalfWidth, trailLevel } from './museum-trail';

type World={sun:{value:T.Vector3};time:{value:number}};
type Rng=()=>number;
const {sin,cos,max,min,PI}=Math;
const tau=2*PI;
const V=T.Vector3;
const colour=(rgb:number)=>new T.Color(rgb);

function inGarden(x:number,z:number,pad:number) {
  return x>=-16-pad && x<=10.8+pad && z>=-24.5-pad && z<=-7+pad;
}

function nearPath(x:number,z:number) {
  const reach=2.1;
  if (x>=-16-reach && x<=-9.7+reach && z>=-31-reach && z<=-21+reach) return true;
  if (x>=-28.5-reach && x<=-23+reach && z>=-25.2-reach && z<=-19+reach) return true;
  const {d,l}=bridgeLocal(x,z);
  return Math.abs(d)<bridgeEnd+reach && Math.abs(l)<trailHalfWidth+reach;
}

function ground(x:number,z:number) {
  const drop=max(0,-z+main.north-1.4);
  const outside=max(0,-27-x,x-14,-z-31);
  const outcrop=.79+.105*cos(x*.41)+.059*sin(z*.65-x*.27);
  const pool=x<terrace.east+.65 && x>terrace.west-.65 && z>terrace.north-.52;
  return (pool ? -2.32 : -.53)+.11*sin(x+z)*cos(x*2.3)-.26*drop**1.34*outcrop-1.13*outside**1.22;
}

class Grove {
  xyz:number[]=[];
  rgb:number[]=[];
  wind:number[]=[];
  faces:number[]=[];
  point(p:T.Vector3,c:T.Color,sway=0) {
    this.xyz.push(p.x,p.y,p.z);
    this.rgb.push(c.r,c.g,c.b);
    return this.wind.push(sway)-1;
  }
  geometry() {
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    geo.setAttribute('sway',new T.Float32BufferAttribute(this.wind,1));
    geo.setIndex(this.faces);
    return geo;
  }
}

function finish(world:World, surface:'crown'|'bark'|'fall'='crown') {
  return new T.ShaderMaterial({
    defines:{ BARK:surface==='bark', FALL:surface==='fall' },
    uniforms:world, vertexColors:true,side:T.DoubleSide,
    vertexShader:`
      attribute float sway;
      uniform float time;
      uniform vec3 sun;
      varying vec3 pigment;
      #ifdef BARK
        varying vec3 rind;
      #endif
      void main(){
        vec3 p=position;
        vec3 paint=color;
        #ifdef FALL
          float id=float(gl_InstanceID);
          float seed=fract(id*.618034+.32);
          float t=fract(time*(.073+.027*seed)+seed);
          float phase=t*18.+id;
          float bank=1.24*sin(phase)+.53*cos(phase*1.72);
          float spin=phase*.41+sin(phase*.88);
          p.xy=mat2(cos(bank),-sin(bank),sin(bank),cos(bank))*p.xy;
          p.xz=mat2(cos(spin),-sin(spin),sin(spin),cos(spin))*p.xz;
          p*=smoothstep(.0,.04,t)*(1.-smoothstep(.94,1.,t));
        #endif
        #ifdef USE_INSTANCING
          p=(instanceMatrix*vec4(p,1.)).xyz;
        #endif
        #ifdef FALL
          p.x+=.56*sin(phase*.72)-1.18*t;
          p.z+=.39*cos(phase*.87)-.48*t;
          p.y-=instanceMatrix[3].y*t+.061*sin(phase*1.76);
        #endif
        #ifdef BARK
          rind=p;
        #endif
        #ifdef USE_INSTANCING_COLOR
          paint*=instanceColor;
        #endif
        float gust=.61*sin(1.08*time+p.x*.51+p.z*.75)+.34*sin(1.9*time-p.y+p.x*.53);
        float flutter=.15*sin(p.z*18.+p.x*3.+p.y*14.+4.22*time);
        p+=vec3(.085,.035,-.024)*sway*(gust+flutter);
        vec3 view=normalize(p-cameraPosition);
        float lit=max(0.,dot(view,sun));
        float tip=smoothstep(.46,1.,sway);
        float sunPatch=smoothstep(-.91,.83,sin(p.x*1.7+p.y*2.4)+.74*sin(3.1*p.z+p.x));
        float backlit=tip*pow(lit,6.)*(.08+.92*sunPatch);
        vec3 glow=sqrt(max(paint,vec3(0.)))*vec3(1.55,1.31,.48)*backlit;
        float air=.013*max(0.,length(p-cameraPosition)-6.);
        vec3 direct=paint*(.57+.49*sunPatch+.21*sway*gust)+glow;
        vec3 haze=mix(vec3(.28,.45,.62),vec3(.91,.68,.39),pow(lit,6.));
        pigment=mix(direct,haze,min(.5,.009+air*.63));
        pigment=mix(pigment,mix(haze,vec3(.68,.74,.81),.46),smoothstep(2.8,14.,-p.y));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 pigment;
      #ifdef BARK
        varying vec3 rind;
        float fleck(vec2 p) {
          vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        float rough(vec2 p) {
          vec2 f=fract(p), i=floor(p);
          f=f*f*(3.-2.*f);
          return mix(mix(fleck(i),fleck(i+vec2(1.,0.)),f.x),
                     mix(fleck(i+vec2(0.,1.)),fleck(i+1.),f.x),f.y);
        }
      #endif
      void main() {
        vec3 tint=pigment;
        #ifdef BARK
          vec2 q=vec2(rind.x+.63*rind.z,rind.y);
          float knot=rough(q*vec2(21.,6.));
          float scale=rough(vec2(rind.z-.51*rind.x,rind.y)*vec2(47.,12.)+knot);
          float grain=rough(vec2(q.x*98.+2.5*scale+1.3*knot,q.y*11.));
          float ridge=mix(.5,grain,1.-smoothstep(.004,.03,length(fwidth(q))));
          tint*=.32+.67*ridge+.41*scale+.27*knot;
          float moss=(1.-smoothstep(-.24,.67,q.y))*smoothstep(.32,.83,scale+.43*knot);
          tint=mix(tint,vec3(.067,.091,.019)*(.54+ridge),moss);
        #endif
        gl_FragColor=vec4(tint,1.);
        #include <colorspace_fragment>
      }`
  });
}

function stem(tree:Grove,path:T.Vector3[],base:number,tip:number,light:T.Vector3) {
  const sides=base>.14 ? 14 : base>.04 ? 6 : 3;
  const curve=new T.CatmullRomCurve3(path);
  const steps=(path.length-1)*(base>.02?2:1);
  const rings=curve.getPoints(steps);
  const axis=new V(0,0,1);
  const bark=colour(0x392d28),rim=colour(0xa97852);
  for(let i=0;i<=steps;i++) {
    const t=i/steps;
    const tangent=rings[min(i+1,steps)].clone().sub(rings[max(0,i-1)]).normalize();
    const across=tangent.clone().cross(axis).normalize();
    axis.crossVectors(across,tangent);
    const r=tip+(base-tip)*(1-t)**1.19;
    for(let j=0;j<=sides;j++){
      const a=tau*j/sides;
      const outward=across.clone().multiplyScalar(cos(a)).addScaledVector(axis,sin(a));
      const pos=rings[i].clone().addScaledVector(outward,r*(1+.092*cos(a*4+3*t)));
      const c=bark.clone().lerp(rim,max(0,outward.dot(light))**3);
      const k=tree.point(pos,c,max(0,1-r*26)*.31);
      if(i && j)tree.faces.push(k-sides-2,k-1,k,k-sides-2,k,k-sides-1);
    }
  }
}

function mapleLeaf(leaves:Grove,angle:number,reach:number,scale:number,lean:number,light:number) {
  const origin=new V(reach*cos(angle),reach*lean*.48,reach*sin(angle));
  const shade=colour(0xb6a895).multiplyScalar(light);
  const tip=colour(0xfff5d4).multiplyScalar(light);
  const centre=leaves.point(origin,shade,.5);
  const foot=leaves.point(new V(),shade,.28);
  const edge=leaves.point(origin.clone().add(new V(-sin(angle)*.005,0,cos(angle)*.005)),shade,.5);
  leaves.faces.push(foot,centre,edge);
  for(let j=-6;j<=6;j++){
    const a=angle+j*.39;
    const r=scale*(j%2===0 ? 1.17-.093*Math.abs(j) : .31);
    const p=new V(cos(a),lean-.071*Math.abs(j)+.08*(j%2),sin(a));
    const k=leaves.point(p.multiplyScalar(r).add(origin),j%2===0?tip:shade,j%2===0?1:.69);
    if(j>-6)leaves.faces.push(centre,k-1,k);
  }
}

function rosette(random:Rng) {
  const leaves=new Grove();
  for(let i=0;i<10;i++){
    const angle=i*2.39996+random()*.31;
    mapleLeaf(leaves,angle,.28*Math.sqrt(random()),.11+random()*.092,random()*.97-.49,.54+.64*random());
  }
  return leaves.geometry();
}

function fallingLeaves(group:T.Group,world:World,random:Rng) {
  const maples=groveTrees.filter(tree=>tree.red);
  const leaf=new Grove();
  mapleLeaf(leaf,0,.048,.079,-.04,1.1);
  const drift=new T.InstancedMesh(leaf.geometry(),finish(world,'fall'),maples.length*3);
  const autumn=[0xb5220f,0xe04d12,0xed9c23].map(colour);
  const pose=new T.Object3D();
  maples.forEach(({x,z,h},i)=>{
    for(let j=0;j<3;j++){
      const a=tau*(j+random()*.62)/3;
      pose.position.set(x+1.25*cos(a),h*(.48+random()*.34),z+1.13*sin(a));
      pose.scale.setScalar(.73+.4*random());
      pose.updateMatrix();
      drift.setMatrixAt(i*3+j,pose.matrix);
      drift.setColorAt(i*3+j,autumn[(i+j)%3]);
    }
  });
  drift.frustumCulled=false;
  group.add(drift);
}

function understory(groundcover:Grove,random:Rng) {
  const moss=colour(0x627035),shadow=colour(0x152d27);
  const nx=122,nz=48;
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
    const x=-45+92*i/nx;
    const edge=(x<main.west-.8?study.north:main.north)-1.67;
    const z=edge-(42+edge)*j/nz;
    const light=.25+.14*sin(1.3*x)+.23*cos(.87*z-x)+random()*.16;
    const c=shadow.clone().lerp(moss,max(.01,light));
    const v=groundcover.point(new V(x,ground(x,z),z),c);
    if(i&&j)groundcover.faces.push(v-nx-2,v-1,v,v-nx-2,v,v-nx-1);
  }
  const slate=colour(0x393f40),face=colour(0x867664);
  for(let i=0;i<185;i++){
    const x=-24+39*random(),z=(x<main.west-1.6?study.north:main.north)-2.58-5.4*random();
    const base=ground(x,z)-.09;
    const w=.14+random()*.68;
    if(inGarden(x,z,1.2*w))continue;
    const top=groundcover.point(new V(x,base+w*.61,z),moss);
    const phase=random()*tau;
    for(let l=0;l<3;l++)for(let j=0;j<8;j++) {
      const a=j*tau/7+phase;
      const radius=(l===0?.57:l===1?.94:1)*w*(1+.16*sin(a*3.));
      const p=new V(x+radius*cos(a),base+w*(.49-.34*l+.08*sin(3*a)),z+.73*radius*sin(a));
      const c=slate.clone().lerp(face,max(0,.38+.35*cos(a+.8)-l*.26));
      if(!l)c.lerp(moss,.31);
      const v=groundcover.point(p,c);
      if(j){
        if(l===0)groundcover.faces.push(top,v-1,v);
        else groundcover.faces.push(v-1,v,v-8,v-8,v-9,v-1);
      }
    }
  }
  for(let i=0;i<580;i++){
    const x=-23.5+39*random(),z=(x<main.west-.9?study.north:main.north)-2.12-6*random();
    const floor=ground(x,z)-.1;
    const height=.18+random()*.70;
    if(inGarden(x,z,.53*height+.1))continue;
    const c=colour(0x255843).lerp(colour(0xb2ba40),random()*.62);
    for(let j=0;j<8;j++){
      const a=j*2.4, r=.093*random();
      const h=height*(.45+.55*random()), dx=cos(a),dz=sin(a);
      const k=groundcover.point(new V(x+r*dx,floor,z+r*dz),shadow);
      groundcover.point(new V(x+.16*h*dx-.04,floor+h*.7,z+.16*h*dz),c,.34);
      groundcover.point(new V(x+.16*h*dx+.04,floor+h*.7,z+.16*h*dz),c,.34);
      groundcover.point(new V(x+.47*h*dx,floor+h,z+.47*h*dz),c.clone().multiplyScalar(1.5),.92);
      groundcover.faces.push(k,k+1,k+2,k+1,k+2,k+3);
    }
  }
}

function cedarMap(random:Rng) {
  const width=192,height=384;
  const data=new Uint8Array(width*height*4);
  function stroke(x:number,y:number,p:number,q:number,thickness:number,light:number) {
    const steps=Math.ceil(Math.hypot(p-x,q-y));
    for(let i=0;i<=steps;i++){
      const t=i/(steps||1);
      const cx=x+(p-x)*t,cy=y+(q-y)*t;
      const r=thickness*(1-t)+.56;
      for(let b=Math.floor(cy-r);b<=cy+r;b++)for(let a=Math.floor(cx-r);a<=cx+r;a++){
        if(a<0 || a>=width || b<0 || b>=height || (a-cx)**2+(b-cy)**2>r*r)continue;
        const offset=(a+b*width)*4;
        const c=(.79+.21*random())*light;
        data[offset]=Math.floor(c*.81);
        data[offset+1]=Math.floor(c);
        data[offset+2]=Math.floor(c*.86);
        data[offset+3]=255;
      }
    }
  }
  const axis=width/2;
  stroke(axis,0,axis,height-4,3.8,73);
  for(let j=0;j<157;j++){
    const u=j/157, y=height*(.124+.868*u);
    const side=j%2?1:-1;
    const span=side*(.35+.62*random())*axis*(1-u)**.7*(.46+.54*min(1,u*13));
    const drop=(.09+.5*random())*Math.abs(span);
    const light=(91+u*91+64*random())*(side<0?.81:1.);
    stroke(axis,y,axis+span,y-drop,1.26,light*.65);
    for(let i=0;i<19;i++) {
      const t=random();
      const root=axis+span*t;
      const h=y-drop*t;
      const reach=(.38+random())*(1.4+8*(1-u));
      stroke(root,h,root+reach*side,h+reach*(random()*2.9-1.8),1+1.19*(1-u),light);
    }
  }
  const tex=new T.DataTexture(data,width,height);
  tex.generateMipmaps=true;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.magFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

function cedars(group:T.Group,random:Rng,banks:T.Vector3[]) {
  const material=new T.MeshBasicMaterial({
    map:cedarMap(random), alphaTest:.34, side:T.DoubleSide,
  });
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying float valley;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      valley=smoothstep(1.8,13.,-(instanceMatrix*vec4(position,1.)).y);
      #include <project_vertex>`);
    shader.fragmentShader='varying float valley;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight=mix(outgoingLight,vec3(.43,.56,.69),valley*.94);
      #include <opaque_fragment>`);
  };
  const count=960+banks.length*2;
  const cedars=new T.InstancedMesh(new T.PlaneGeometry(),material,count*2);
  const tmp=new T.Object3D();
  let visible=0;
  for(let i=0;i<count;i++){
    const edge=banks[Math.floor((i-960)/2)];
    const spread=i%2===0 ? .08 : .24+random()*.47;
    const x=edge ? edge.x-spread*.58 : -32+60*random();
    const z=edge ? edge.z-spread*.82 : -14.6-18*random();
    const clear=min(Math.abs(x+10.32-.37*(z+1.48)),Math.abs(x+21.45));
    const h=edge ? .93+random()*(1.13+spread*1.7) :
      (2.62+random()*4.82)*(.49+.51*T.MathUtils.smoothstep(clear,1.8,4.35));
    const y=edge ? edge.y-.65-spread*.42 : ground(x,z)-.54;
    const tint=colour(0x123332).lerp(colour(0x4f702c),random()*.7);
    tint.lerp(colour(0x81988d),T.MathUtils.smoothstep(-z,13,37)*(edge?.42:.68));
    tmp.position.set(x,y+h*.5,z);
    tmp.scale.set((.28+.187*random())*h,h,1);
    if(inGarden(x,z,tmp.scale.x*.5) || nearPath(x,z))continue;
    for(let side=0;side<2;side++){
      tmp.rotation.y=side*PI*.5+(random()-.5)*.94;
      tmp.updateMatrix();
      cedars.setMatrixAt(visible,tmp.matrix);
      cedars.setColorAt(visible++,tint);
    }
  }
  cedars.count=visible;
  group.add(cedars);
}

function escarpment(group:T.Group,banks:T.Vector3[],shore:T.Vector3[],random:Rng) {
  const stone=new T.DodecahedronGeometry(1,0);
  const points=stone.attributes.position;
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
    points.setXYZ(i,x+.16*y,min(y,.57)+.095*sin(x*5+z*3),z-.08*x);
  }
  stone.computeVertexNormals();
  const granite=new T.ShaderMaterial({
    vertexColors:true,
    vertexShader:`
      varying vec3 cliff, tint;
      void main(){
        cliff=(instanceMatrix*vec4(position,1.)).xyz;
        tint=instanceColor*color;
        gl_Position=projectionMatrix*viewMatrix*vec4(cliff,1.);
      }`,
    fragmentShader:`
      varying vec3 cliff, tint;
      float grit(vec2 q) {
        vec3 p=fract(q.xyx*vec3(.1031,.103,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      void main(){
        vec2 p=vec2(cliff.x-.72*cliff.z,cliff.y);
        float scale=sin(2.9*p.x+sin(p.y*4.4))+.36*cos(p.x*7.8-p.y*3.);
        float seam=sin(16.*p.y+2.2*p.x+scale);
        float fleck=(grit(floor(p*69.))-.5)*(1.-smoothstep(.012,.065,length(fwidth(p))));
        vec3 rock=tint*(.86+.14*seam+.10*scale+.22*fleck);
        rock=mix(rock,vec3(.07,.125,.046),.56*smoothstep(.4,1.18,scale+.35*seam));
        float air=min(.42,.05+.008*length(cliff-cameraPosition));
        gl_FragColor=vec4(mix(rock,vec3(.21,.282,.324),air),1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh=new T.InstancedMesh(stone,granite,banks.length*4+shore.length);
  const normals=stone.getAttribute('normal'), shades:number[]=[];
  for(let i=0;i<normals.count;i++){
    const v=normals.getY(i),side=normals.getX(i);
    const shade=.65+.16*side+.44*v;
    shades.push(shade,shade+.18*max(0,v),shade-.17*max(0,v));
  }
  stone.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  const node=new T.Object3D();
  let visible=0;
  banks.forEach(edge=>{
    for(let k=0;k<4;k++){
      const radius=Math.hypot(edge.x,edge.z);
      const offset=-.18+k*.22+random()*.37;
      const height=.59+random()*.99;
      node.position.copy(edge).multiplyScalar(1-offset/radius);
      if(nearPath(node.position.x,node.position.z))continue;
      node.position.y=edge.y-height*.65-k*1.42-.49*random();
      node.rotation.set(.015+random()*.22,.34+random()*.57,.13-random()*.38);
      node.scale.set(.73+random()*.63,height,.42+random()*.5);
      node.updateMatrix();
      mesh.setMatrixAt(visible,node.matrix);
      mesh.setColorAt(visible++,colour(0x243a3e).lerp(colour(0x747d74),random()*.78));
    }
  });
  for(const p of shore){
    node.position.copy(p);
    node.rotation.set(random()*.39,random()*tau,random()*.24);
    node.scale.set(.37+random()*.45,.42+random()*.6,.46+random()*.51);
    node.updateMatrix();
    mesh.setMatrixAt(visible,node.matrix);
    mesh.setColorAt(visible++,colour(0x222e31).lerp(colour(0x63735c),random()*.72));
  }
  mesh.count=visible;
  group.add(mesh);
}

export async function plantForest(group:T.Group, world:World, random:Rng,banks:T.Vector3[],shore:T.Vector3[],pause:()=>Promise<void>) {
  const shader=finish(world), bark=finish(world,'bark'), cover=new Grove();
  understory(cover,random);
  group.add(new T.Mesh(cover.geometry(),shader));
  const palette=[0x17402e,0x305730,0x53762b,0x889723,0xc4af27].map(colour);
  const autumn=[0x641a21,0x9d1817,0xc83814,0xe5630f,0xf3a42a].map(colour);
  const crowns:{clusters:T.Matrix4[];tints:T.Color[]}[]=[];
  const tree=(x:number,z:number,h:number,lean:number,red:boolean,base=ground(x,z)-.22)=>{
    const wood=new Grove();
    const clusters:T.Matrix4[]=[],tints:T.Color[]=[];
    const trunk=[new V(x,base,z)];
    const colours=red ? autumn : palette;
    const transform=new T.Object3D();
    const phase=tau*random();
    const season=random()-.5;
    for(let i=0;i<6;i++){
      const a=phase+i*tau/6;
      const foot=(r:number,y:number)=>new V(x+r*cos(a),base+y,z+r*sin(a));
      stem(wood,[foot(.13,.46),foot(.22,.23),foot(.34,.1)],.093,.025,world.sun.value);
    }
    for(let k=1;k<=10;k++){
      const t=k/10;
      const bow=T.MathUtils.smoothstep(t*h,1.37,4.66);
      const p=new V(x+bow*(lean*t+.27*sin(5*t+phase)),base+t*h,z+.32*bow*sin(t*6+phase));
      trunk.push(p);
      if(k<4)continue;
      for(let side=0;side<3;side++){
        const a=phase+k*2.39996+side*tau/3;
        const inward=base<-.65 && (x<0 ? cos(a)>0 : cos(a)<0);
        const reach=(.41+.59*sin(PI*t))*(1.54+1.54*random())*(inward?.22+.78*T.MathUtils.smoothstep(t,.72,1):1);
        const limb=[p];
        const tint=season+random()*1.98+.97*t;
        for(let j=1;j<=5;j++){
          const u=j/5;
          const q=p.clone().add(new V(cos(a)*reach*u,.21*sin(u*PI)+u*(k<6?.87:.46),
            sin(a)*reach*u*.81+(random()-.5)*.28));
          q.y+=.2*(random()-.5);
          limb.push(q);
          if(j===1)continue;
          for(const sign of [-1,1]){
            if(j<4 && sign===(j===2 ? 1 : -1))continue;
            const fork=a+sign*(.51+random()*.93);
            const length=.31+.29*random();
            const b=q.clone().add(new V(cos(fork)*length,.32*(random()-.32),sin(fork)*length));
            const joint=q.clone().lerp(b,.46);
            joint.y+=.059;
            stem(wood,[q,joint,b],.016,.003,world.sun.value);
            const strength=.42+.51*random()+.29*u;
            transform.position.copy(b);
            transform.rotation.set((random()-.5)*1.27,tau*random(),random()*.86-.37);
            transform.scale.setScalar(.96+random()*.5);
            transform.updateMatrix();
            clusters.push(transform.matrix.clone());
            const pigment=colours[max(0,min(4,Math.floor(tint+random()*2.12-.45)))].clone();
            tints.push(pigment.multiplyScalar(strength));
          }
        }
        stem(wood,limb,.066,.009,world.sun.value);
      }
    }
    stem(wood,trunk,.23,.034,world.sun.value);
    const branches=new T.Mesh(wood.geometry(),bark);
    branches.castShadow=true;
    group.add(branches);
    crowns.push({clusters,tints});
  };
  await pause();
  tree(-26.85,-14.83,6.2,.85,false);
  tree(-17.65,-15.68,5.64,.36,false);
  for(const [i,{x,z,h,lean,red}] of groveTrees.entries()){
    if(i%4===2) await pause();
    tree(x,z,h,lean,red,trailLevel(x,z)-.22);
  }
  tree(12.65,-13.45,6.63,-.74,true);
  const leafGeometry=rosette(random);
  const bank=bridgePoint(9.25,-1.77);
  tree(bank.x,bank.z,4.95,.57,true,descentLevel(9.25)-.52);
  for(const {clusters,tints} of crowns){
    const leaves=new T.InstancedMesh(leafGeometry,shader,clusters.length);
    clusters.forEach((matrix,i)=>{leaves.setMatrixAt(i,matrix);leaves.setColorAt(i,tints[i]);});
    leaves.castShadow=true;
    group.add(leaves);
  }
  fallingLeaves(group,world,random);
  await pause();
  cedars(group,random,banks);
  escarpment(group,banks,shore,random);
}

