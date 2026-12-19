import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { PI, sin, cos }=Math;
const top=41;
const black=0x121417, steel=0x8c9295;
const block=(w:number,h:number,d:number,r:number)=>new RoundedBoxGeometry(w,h,d,1,r);
const cylinder=(r:number,h:number,n=20)=>new T.CylinderGeometry(r,r,h,n);
const surface=(roughness:number,metalness:number)=>new T.MeshStandardMaterial({vertexColors:true,roughness,metalness});

function painted(geo:T.BufferGeometry,tint:number) {
  const part=geo.index?geo.toNonIndexed():geo;
  const c=new T.Color(tint);
  const colors=new Float32Array(3*part.attributes.position.count);
  for(let i=0;i<colors.length;i+=3)c.toArray(colors,i);
  part.setAttribute('color',new T.BufferAttribute(colors,3));
  return part;
}

function encoder() {
  const rim=cylinder(7.2,12,64);
  const positions=rim.attributes.position;
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),z=positions.getZ(i);
    const k=1+.028*cos(Math.atan2(x,z)*32);
    positions.setXYZ(i,k*x,positions.getY(i),k*z);
  }
  rim.computeVertexNormals();
  return mergeGeometries([
    painted(rim.translate(0,8,0),0x35363a),
    painted(new T.CylinderGeometry(6.55,7.4,1.25,32).translate(0,14.61,0),0x86898a),
    painted(cylinder(6.54,.5,32).translate(0,15.46,0),0x505256),
    painted(block(1.1,.28,3.45,.1).translate(0,15.83,-4.22),0xd6d6cc),
  ]);
}

function display(time:T.Uniform<number>) {
  const glass=new T.ShaderMaterial({
    uniforms:{time},
    vertexShader:`
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform float time;
      void main(){
        float phase=st.x*16.8-1.45*time;
        float envelope=.58-.42*cos(st.x*6.2831853);
        float shape=sin(phase+.42*sin(phase*2.+time*.77))+.23*sin(3.*phase+time*.9);
        float d=abs(st.y-.5-shape*envelope*.28);
        float px=max(.014,fwidth(d));
        float line=1.-smoothstep(.008,.018+px*.55,d);
        float mask=smoothstep(.0,.06,min(st.x,1.-st.x));
        vec3 glass=vec3(.004,.007,.009)+vec3(.012,.014,.015)*pow(st.y,3.);
        vec3 ink=vec3(.86,.96,1.)*(line*.85+.17*exp(-d*18.))*mask;
        gl_FragColor=vec4(glass+ink,1.);
        #include <colorspace_fragment>
      }`,
  });
  const screen=new T.Mesh(new T.PlaneGeometry(59,30).rotateX(-PI/2),glass);
  screen.position.set(-39,top+1.45,-42);
  screen.name='screen';
  return screen;
}

export function createSynthesizer() {
  const instrument=new T.Group(), chassis=new T.Group();
  instrument.name='synthesizer';
  instrument.scale.setScalar(.0017);
  instrument.add(chassis);
  chassis.rotation.x=.065;
  chassis.position.y=9;
  const parts:T.BufferGeometry[]=[];
  const add=(g:T.BufferGeometry,c:number,x:number,y:number,z:number)=>{
    parts.push(painted(g.translate(x,y,z),c));
  };
  const finish=(name:string,mat:T.Material,parent=chassis)=>{
    const mesh=new T.Mesh(mergeGeometries(parts),mat);
    mesh.name=name;
    parent.add(mesh);
    parts.length=0;
  };
  add(block(213,38.4,174,2.4),0x212428,0,19.2,0);
  add(block(212,1.75,173,.6),black,0,38.7,0);
  add(block(215,2,176,.78),0x3c4044,0,top-1,0);
  add(block(75,1.4,51,.65),0x111214,-39,top+.42,-42);
  add(block(62,.62,33,.3),0x63666b,-39,top+1.08,-42);
  for(const x of [-99,99])for(const z of [-81,81]){
    add(cylinder(2.27,.58,12),0x60636a,x,top+.19,z);
    add(cylinder(1.08,.22,6),black,x,top+.52,z);
  }
  for(const x of [-90,-72,-55,-36,-19,7,25,43]){
    add(cylinder(6.32,2.6,12).rotateX(PI/2),steel,x,24,-87.8);
    add(cylinder(4.35,3.2).rotateX(PI/2),black,x,24,-88);
  }
  add(block(12,9,3,.8),steel,64,24,-87);
  add(block(9,6,2,.45),black,64,24,-88);
  finish('enclosure',surface(.54,.52));

  chassis.updateMatrix();
  for(const [x,r] of [[-72,2.1],[81,1.65]]){
    add(cylinder(5,15).rotateX(PI/2),black,x,24,-96);
    add(cylinder(5.12,2).rotateX(PI/2),steel,x,24,-92);
    for(let i=0;i<4;i++)add(cylinder(4.1-i*.29,1.78).rotateX(PI/2),0x25272a,x,24,-104-i*2.2);
    const bend=x<0?-1:1;
    const path=new T.CatmullRomCurve3([
      new T.Vector3(x,24,-110).applyMatrix4(chassis.matrix),
      new T.Vector3(x,23,-123).applyMatrix4(chassis.matrix),
      new T.Vector3(x+bend*12,28,-143),new T.Vector3(x+bend*26,5,-162),
      new T.Vector3(x+bend*32,-57,-166),new T.Vector3(x+bend*14,-295,-165),
      new T.Vector3(x,-454,-168),new T.Vector3(x-12,-487,-166),
      new T.Vector3(x-36,-495,-166),
    ]);
    add(new T.TubeGeometry(path,76,r,8).applyMatrix4(chassis.matrix.clone().invert()),0x161719,0,0,0);
  }
  finish('cables',surface(.78,.11));
  for(const x of [-92,92])for(const z of [-72,72]){
    const h=10-z*sin(chassis.rotation.x);
    add(cylinder(8,h,16),black,x,h/2,z);
  }
  finish('feet',surface(.86,.02),instrument);

  const time=new T.Uniform(0);
  const screen=display(time);
  const encoders=new T.InstancedMesh(encoder(),surface(.56,.24),10);
  encoders.name='encoders';
  encoders.material.emissive.setHex(0x0c0d10);
  const angle=new T.Matrix4();
  function turn(index:number,radians:number) {
    const x=index<8?13+27*(index%4):-92;
    const z=-58+26*(index<8?Math.floor(index/4):index-8);
    angle.makeRotationY(radians).setPosition(x,top,z);
    encoders.setMatrixAt(index,angle);
    encoders.instanceMatrix.needsUpdate=true;
  }
  for(let i=0;i<10;i++){
    turn(i,sin(7.3*i+1.1)*1.92);
    const x=angle.elements[12],z=angle.elements[14];
    add(cylinder(8.65,.85),0x111214,x,top+.28,z);
    add(cylinder(6.92,2.1),0x65686a,x,top+1.29,z);
  }
  const pads=new T.InstancedMesh(block(10.85,5.6,16.7,1.62),new T.MeshStandardMaterial({roughness:.53}),16);
  const lamps=new T.InstancedMesh(block(5.7,.62,1.58,.3),new T.MeshBasicMaterial(),16);
  pads.name='steps';
  lamps.name='stepLights';
  const ink=new T.Color();
  const pose=new T.Matrix4();
  function step(index:number,travel:number,brightness:number) {
    const x=-63+16.5*(index%8),z=index<8?46:69,y=top+3.65-3*travel;
    pads.setMatrixAt(index,pose.makeTranslation(x,y,z));
    pads.instanceMatrix.needsUpdate=true;
    lamps.setMatrixAt(index,pose.makeTranslation(x,y+2.92,z-4.3));
    lamps.instanceMatrix.needsUpdate=true;
    lamps.setColorAt(index,ink.setRGB(.024+.78*brightness,.028+.87*brightness,.032+.94*brightness));
    lamps.instanceColor!.needsUpdate=true;
  }
  for(let i=0;i<16;i++){
    step(i,0,i%4===0?.9:0);
    pads.setColorAt(i,ink.setHex(i<8?0x575a60:0xb6b9ba));
    const x=-63+16.5*(i%8),z=i<8?46:69;
    add(block(12.7,1.5,18.6,.7),black,x,top+.5,z);
  }
  const buttons=[
    [-91,1,17],[-91,17,17],[-91,35,11],[-91,54,17],[-91,71,17],
    ...Array.from({length:4},(_,i)=>[-63+i*16.5,1,11]),
    ...Array.from({length:3},(_,i)=>[-59+i*21.7,17,18]),
    ...Array.from({length:6},(_,i)=>[12+i*16,-10,11]),
    [12,9,11],[12,25,11],[44,9,11],[28,25,11],[44,25,11],[60,25,11],[89,25,18],
    [73,46,11],[94,46,11],[73,69,11],[94,69,11],
  ];
  const keys=new T.InstancedMesh(block(10.6,5.2,10,1.45),new T.MeshStandardMaterial({roughness:.57}),buttons.length);
  keys.name='buttons';
  keys.material.emissive.setHex(0x0c0e10);
  function press(index:number,travel:number){
    const [x,z,w]=buttons[index];
    pose.makeScale(w/11,1,1).setPosition(x,top+3.42-2.8*travel,z);
    keys.setMatrixAt(index,pose);
    keys.instanceMatrix.needsUpdate=true;
  }
  buttons.forEach(([x,z,w],i)=>{
    add(block(w+1.85,1.6,11.96,.76),black,x,top+.45,z);
    press(i,0);
    keys.setColorAt(i,ink.setHex(i===0||i===10?0x9ba0a1:i>=25?0x63686a:0x404348));
  });
  finish('sockets',surface(.63,.21));
  const status=new T.InstancedMesh(cylinder(1.65,.8,12),new T.MeshBasicMaterial(),4);
  status.name='statusLights';
  for(let i=0;i<4;i++){
    status.setMatrixAt(i,pose.makeTranslation(79+i*5.7,top+.32,12));
    status.setColorAt(i,ink.setHex(i===0?0xc83529:0x48494a));
  }
  chassis.add(screen,encoders,pads,lamps,keys,status);
  return {instrument,screen,encoders,pads,lamps,keys,status,time,turn,step,press};
}
