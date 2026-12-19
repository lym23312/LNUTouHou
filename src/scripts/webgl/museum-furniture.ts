import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { upper } from './museum-plan';
import { createSynthesizer } from './aya-synth';

type XYZ = [number, number, number];
const { PI, sin, cos, abs, hypot, pow } = Math;
const tau=2*PI;

function batch() {
  const points:number[]=[], normals:number[]=[], colors:number[]=[], uv:number[]=[], indices:number[]=[];
  const p=new T.Vector3(), n=new T.Vector3(), normal=new T.Matrix3(), color=new T.Color();
  function add(g:T.BufferGeometry, matrix:T.Matrix4, tint:number) {
    const start=points.length/3;
    normal.getNormalMatrix(matrix);
    color.setHex(tint);
    const {position, normal:gn, uv:tex}=g.attributes;
    for(let i=0;i<position.count;i++) {
      p.fromBufferAttribute(position,i).applyMatrix4(matrix);
      n.fromBufferAttribute(gn,i).applyNormalMatrix(normal);
      points.push(p.x,p.y,p.z);
      normals.push(n.x,n.y,n.z);
      colors.push(color.r,color.g,color.b);
      uv.push(tex.getX(i),tex.getY(i));
    }
    const index=g.index;
    if(index) for(let i=0;i<index.count;i++)indices.push(start+index.getX(i));
    else for(let i=0;i<position.count;i++) indices.push(start+i);
  }
  function finish() {
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(indices);
    return g;
  }
  return {add,finish};
}

function texture(size:number, pixel:(u:number,v:number)=>number, alpha=false) {
  const data=new Uint8Array(size*size*4);
  for(let y=0,k=0;y<size;y++)for(let x=0;x<size;x++,k+=4){
    const value=T.MathUtils.clamp(pixel((x+.5)/size,(y+.5)/size),0,1)*255;
    data[k]=data[k+1]=data[k+2]=alpha?255:value;
    data[k+3]=alpha?value:255;
  }
  const map=new T.DataTexture(data,size,size);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map;
}

export function furnish(scene:T.Scene) {
  let seed=53071;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const grain=texture(256,(u,v)=>{
    const warp=.014*sin(tau*u)+.012*cos(2*tau*u+sin(tau*v)*2.5)+.017*sin(tau*v*3);
    const ring=(v+warp)*tau;
    return .795+.075*cos(ring*11)+.062*cos(ring*24)+.04*cos(ring*57)+.08*rnd();
  });
  const weave=texture(256,(u,v)=>.69+.14*sin(tau*u*77)*sin(tau*v*59)+.2*rnd());
  const wool=texture(512,(u,v)=>{
    const edge=Math.min(.5-abs(v-.5),(.5-abs(u-.5))*1.32);
    const a=abs((u*24%1)-.5),b=abs((v*18%1)-.5);
    const band=edge<.014||edge>.02&&edge<.025||edge>.068&&edge<.076;
    const border=edge<.063&&edge>.03;
    const pattern=border ? .24+.4*(a+b<.4?0:1) : .82+.038*cos(2*tau*(a+b));
    return (band ? .19 : pattern)*(.76+.14*rnd()+.07*sin(u*tau*195)+.045*cos(v*tau*161));
  });
  const standard=(props:T.MeshStandardMaterialParameters)=>new T.MeshStandardMaterial({vertexColors:true,...props});
  const wood=standard({map:grain,roughness:.56});
  const matte=standard({roughness:.86});
  const cloth=standard({map:weave,roughness:.98});
  const rug=standard({map:wool,roughness:1,side:T.DoubleSide});
  const metal=standard({metalness:.72,roughness:.34,side:T.DoubleSide});
  const glaze=standard({roughness:.23});
  const leaf=standard({roughness:.64,side:T.DoubleSide});
  const glow=new T.MeshBasicMaterial({color:new T.Color(1.9,1.28,.6),vertexColors:true,side:T.DoubleSide});
  const shade=new T.MeshBasicMaterial({transparent:true,depthWrite:false,vertexColors:true,
    map:texture(96,(u,v)=>.59*Math.max(0,1-pow(2*u-1,4)-pow(2*v-1,4))**2,true)});
  const walnut=0x784e32, dark=0x3b281f, oak=0xb78252, brass=0xc59957, iron=0x302f2c;
  const indigo=0x355570, ivory=0xece2c8, teal=0x50726d, rust=0xa85537;
  const cube=new T.BoxGeometry(), cylinder=new T.CylinderGeometry(1,1,1,24), orb=new T.SphereGeometry(1,12,8);
  const petal=new T.SphereGeometry(1,7,4);
  const blade=new T.PlaneGeometry(1,1,6,2).rotateX(-PI/2);
  const tissue=blade.getAttribute('position');
  for(let i=0;i<tissue.count;i++){
    const x=2*tissue.getX(i), z=2*tissue.getZ(i);
    tissue.setXYZ(i,x,1-x*x+.35*abs(z),z*(1-x*x));
  }
  blade.computeVertexNormals();
  const spot=new T.PlaneGeometry(1,1).rotateX(-PI/2);
  const meshes=new Map<T.Material,ReturnType<typeof batch>>();
  let basis=new T.Matrix4();
  const shape=new T.Object3D();
  function at(x:number,y:number,z:number,yaw:number,draw:()=>void){
    const parent=basis;
    basis=parent.clone().multiply(new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z));
    draw();
    basis=parent;
  }
  function put(g:T.BufferGeometry,mat:T.Material,tint:number,x=0,y=0,z=0,w=1,h=1,d=1,tilt=0,roll=0) {
    shape.position.set(x,y,z);
    shape.rotation.set(tilt,0,roll);
    shape.scale.set(w,h,d);
    shape.updateMatrix();
    if(!meshes.has(mat))meshes.set(mat,batch());
    meshes.get(mat)!.add(g,shape.matrix.premultiply(basis),tint);
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,mat:T.Material=wood,r=0) {
    if(r) put(new RoundedBoxGeometry(w,h,d,1,r),mat,tint,x,y,z);
    else put(cube,mat,tint,x,y,z,w,h,d);
  }
  function drum(x:number,y:number,z:number,r:number,h:number,tint:number,mat:T.Material=metal) {
    put(cylinder,mat,tint,x,y,z,r,h,r);
  }
  function cast(x:number,y:number,z:number,w:number,d:number) {
    put(spot,shade,0x130e0c,x,y+.002,z,w,1,d);
  }
  function lathe(profile:number[][],tint:number,mat:T.Material=glaze,segments=24) {
    const points=profile.map(([x,y])=>new T.Vector2(x,y));
    put(new T.LatheGeometry(points,segments),mat,tint);
  }
  function cord(points:XYZ[],r:number,tint:number,mat:T.Material=metal,closed=false) {
    const nodes=points.map(p=>new T.Vector3(...p));
    const straight=nodes.length===2;
    const curve=straight?new T.LineCurve3(nodes[0],nodes[1]):new T.CatmullRomCurve3(nodes,closed);
    put(new T.TubeGeometry(curve,straight?1:points.length*2,r,6,closed),mat,tint);
  }
  function flush(zone:string) {
    for(const [mat,group] of meshes){
      const mesh=new T.Mesh(group.finish(),mat);
      mesh.name=zone;
      scene.add(mesh);
    }
    meshes.clear();
  }

  function book(x:number,y:number,z:number,yaw:number,tint:number,w=.195,h=.039,d=.252) {
    at(x,y,z,yaw,()=>{
      box(.003,h/2,0,w-.012,h-.005,d-.007,ivory,matte);
      for(const edge of [.001,h-.001]) box(0,edge,0,w,.003,d,tint,matte);
      box(-w/2+.003,h/2,0,.008,h-.002,d-.003,tint,matte);
      box(-w*.36,h+.001,0,.009,.001,d*.96,brass,matte);
    });
  }
  function opened() {
    for(const sign of [-1,1]){
      box(.105*sign,.003,0,.21,.006,.274,teal,matte);
      box(.104*sign,.014,0,.198,.018,.26,0xd9c8a4,matte);
      const fold=(x:number)=>.024+.014*sin(PI*x)+.005*sin(2*PI*x);
      const paper=new T.PlaneGeometry(.207,.26,18,1).rotateX(-PI/2);
      const pos=paper.getAttribute('position');
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i)+.1035;
        pos.setXYZ(i,x*sign,fold(x/.207),pos.getZ(i));
      }
      paper.computeVertexNormals();
      put(paper,leaf,0xffefce);
      const lines:number[]=[];
      for(let j=0;j<12;j++){
        const z=.016*j-.095;
        const length=j===11?10:21;
        for(let i=0;i<=length;i++){
          const x=.025+.00725*i;
          const wiggle=.0018*sin(i*2.04+j);
          lines.push(sign*x,fold(x/.207)+.0009,z+wiggle,sign*x,fold(x/.207)+.0009,z+.0017+wiggle);
        }
      }
      const strokes=new T.BufferGeometry(), ids:number[]=[];
      for(let i=0;i<lines.length/3;i+=2){
        if(i+2<lines.length/3 && abs(lines[(i+2)*3]-lines[i*3])<.01)ids.push(i,i+1,i+2,i+2,i+1,i+3);
      }
      strokes.setAttribute('position',new T.Float32BufferAttribute(lines,3));
      strokes.setAttribute('uv',new T.BufferAttribute(new Float32Array(lines.length/3*2),2));
      strokes.setIndex(ids);
      strokes.computeVertexNormals();
      put(strokes,leaf,0x655447);
    }
    box(.006,.027,.134,.01,.002,.055,rust,matte);
  }

  function teacup(x:number,z:number){
    at(x,0,z,0,()=>{
      drum(0,.005,0,.076,.009,0x693422,wood);
      lathe([[0,.01],[.028,.01],[.028,.016],[.035,.022],[.045,.071],[.042,.077],[.038,.077],[.036,.046],[0,.046]],0xe2e2d7);
      drum(0,.063,0,.04,.002,0x94602d,glaze);
      for(const y of [.066,.071])drum(0,y,0,.045,.002,indigo,glaze);
    });
  }
  function tea() {
    lathe([[0,0],[.072,0],[.087,.014],[.104,.059],[.092,.104],[.058,.126],[.062,.135],[0,.135]],0x32312b,matte);
    drum(0,.133,0,.069,.005,brass);
    drum(0,.142,0,.058,.012,iron);
    put(orb,metal,brass,0,.156,0,.016,.012,.016);
    cord([[0,.1,-.072],[0,.207,-.059],[0,.232,0],[0,.207,.059],[0,.1,.072]],.008,iron);
    cord([[-.079,.048,0],[-.108,.063,0],[-.142,.124,0],[-.167,.133,0]],.018,0x34302b,matte);
    for(let i=0;i<3;i++)drum(0,.053+i*.009,0,.105,.002,0x565346,matte);
  }

  function cushion(x:number,z:number,color:number,yaw:number) {
    at(x,.026,z,yaw,()=>{
      cast(0,0,0,.66,.66);
      const cover=new T.BoxGeometry(.56,.082,.56,12,3,12);
      const p=cover.getAttribute('position');
      for(let i=0;i<p.count;i++){
        const a=p.getX(i)/.28,b=p.getZ(i)/.28,h=p.getY(i)/.041;
        const fill=Math.max(0,1-a*a)*Math.max(0,1-b*b);
        const dimple=Math.exp(-26*(a*a+b*b));
        p.setXYZ(i,a*(.28-.021*b*b),.028+h*(.017+.014*fill)+(h+1)*(.032*fill-.024*dimple),b*(.28-.021*a*a));
      }
      cover.computeVertexNormals();
      put(cover,cloth,color);
      drum(0,.076,0,.009,.004,dark,matte);
      cord([[.261,.03,.261],[0,.03,.282],[-.261,.03,.261],[-.282,.03,0],[-.261,.03,-.261],[0,.03,-.282],[.261,.03,-.261],[.282,.03,0]],.005,ivory,cloth,true);
    });
  }

  function settee(w:number, fabric:number, pair:boolean) {
    cast(0,0,0,w+.05,.78);
    const dx=w/2-.066;
    for(const x of [-dx,dx]){
      for(const z of [-.29,.302]) {
        put(cube,wood,dark,x,.252,z,.057,.5,.07,z*.22,0);
        box(x,.048,z-.032*Math.sign(z),.061,.045,.076,brass,metal);
      }
      box(x,.512,0,.112,.045,.76,walnut,wood,.019);
    }
    box(0,.197,0,w-.155,.13,.688,walnut,wood,.022);
    box(0,.238,.342,w-.155,.008,.006,oak);
    const n=pair?2:1;
    for(let i=0;i<n;i++) {
      const sw=(w-.19)/n;
      const x=(i-(n-1)/2)*sw;
      box(x,.314,.03,sw-.009,.17,.657,fabric,cloth,.068);
      const half=sw/2-.025;
      cord([[x-half,.34,.3],[x-half+.04,.34,.356],[x,.34,.357],[x+half-.04,.34,.356],[x+half,.34,.3]],.003,0xf1dec0,cloth);
      put(new RoundedBoxGeometry(sw-.014,.49,.194,2,.081),cloth,fabric,x,.56,-.272,1,1,1,-.19);
    }
    for(let i=0;i<Math.ceil(w/.145);i++){
      const x=i*(w-.16)/(Math.ceil(w/.145)-1)-dx+.017;
      put(cube,wood,walnut,x,.524,-.345,.068,.47,.032,-.146);
    }
    box(0,.755,-.38,w-.08,.055,.051,dark,wood,.014);
    const pillow=new RoundedBoxGeometry(.39,.332,.14,2,.061);
    put(pillow,cloth,pair?indigo:rust,dx-.241,.552,-.06,1,1,1,-.31,-.16);
    if(pair) {
      put(pillow,cloth,0xbc7847,-dx+.241,.53,-.051,1.15,.87,1.12,-.47,.13);
      const hem=[[-.722,.413],[-.84,.422],[-.879,.489],[-.896,.537],[-.924,.549],
        [-1.0,.546],[-1.023,.538],[-1.04,.5],[-1.042,.336],[-1.061,.136]];
      const blanket=new T.PlaneGeometry(1,1,16,hem.length-1);
      const points=blanket.getAttribute('position');
      for(let i=0;i<points.count;i++) {
        const a=i%17, row=Math.floor(i/17);
        const [x,y]=hem[row];
        const fold=sin(a*1.37+.29*row)+.6*cos(a*2.31);
        points.setXYZ(i,x-.012*fold*Math.max(0,row-6)/3,y+.005*fold+.003*Math.max(0,row-7)*a,.084+.016*a);
      }
      blanket.computeVertexNormals();
      put(blanket,rug,0x984339);
    }
  }

  function flowers() {
    lathe([[0,0],[.107,0],[.117,.016],[.11,.04],[.15,.114],[.145,.25],[.078,.335],[.067,.386],[.073,.40],[.058,.4],[.053,.333]],0xc2d1c7);
    for(const y of [.017,.026,.387])drum(0,y,0,y>.35 ? .071 : .117,.006,indigo,glaze);
    drum(0,.349,0,.055,.004,0x251d12,matte);
    for(let i=0;i<9;i++) {
      const h=.47+.32*rnd(), dx=.30*sin(i*2.4), dz=.196*cos(i*2.4);
      cord([[0,.35,0],[.2*dx,.56,.2*dz],[dx,.36+h,dz]],.004,0x546030,matte);
      for(let k=0;k<4;k++){
        const u=(k+1)*.17;
        const t=(1-u)*.56+u*(h+.36);
        at(dx*(.2+.8*u),t,dz*(.2+.8*u),i*2.4+k*2.85,()=>{
          put(blade,leaf,k%2?0x59742c:0x869447,.052,.027,0,.088,.013,.026,.28,.56);
        });
      }
      for(let k=0;k<5;k++){
        const a=tau*k/5;
        put(petal,leaf,i%3?0xffedd5:0xca6749,dx+.02*sin(a),h+.35+.012*rnd(),dz+.02*cos(a),.021,.014,.019);
      }
      put(petal,matte,0xdfa447,dx,h+.375,dz,.012,.01,.012);
    }
  }

  at(2.1,0,.25,0,()=>{
    box(0,.012,0,3.53,.024,2.71,0xcbbb97,rug);
    for(const side of [-1,1])for(let i=0;i<74;i++){
      box(side*1.783,.007,-1.288+i*.035,.076+rnd()*.02,.009,.018,0xb9a585,cloth);
    }
    at(-.04,.024,.982,PI,()=>settee(2.046,0xbeb797,true));
    cushion(-.68,-1.045,indigo,.078);
    cushion(.414,-1.033,0xa25436,-.104);
    cushion(1.211,-.18,0x526c60,.18);
    at(-.054,.024,-.28,0,()=>{
      cast(0,0,0,1.748,.988);
      for(const s of [-1,1]){
        box(.603*s,.154,0,.078,.301,.57,walnut,wood,.011);
        box(.603*s,.024,0,.105,.041,.623,dark);
      }
      box(0,.24,0,1.306,.057,.541,dark);
      box(0,.306,0,1.537,.065,.758,walnut,wood,.021);
      box(0,.344,0,1.502,.021,.73,oak,wood,.01);
      at(-.287,.355,.015,-.08,()=>{
        box(0,.014,0,.571,.024,.4,0x533026,wood,.01);
        for(const side of [-1,1]){
          box(0,.028,side*.196,.563,.031,.012,dark);
          box(side*.278,.028,0,.012,.031,.38,dark);
        }
        at(.082,.026,.034,.8,tea);
        teacup(-.156,.082);
        teacup(-.112,-.099);
      });
      at(.386,.355,.107,-.13,opened);
      at(.159,.355,-.184,0,()=>{
        lathe([[0,0],[.072,0],[.1,.024],[.094,.027],[.077,.013],[0,.01]],0xa6c6bf);
        for(let i=0;i<3;i++)put(orb,matte,[0xe3c2a4,0xf5e9d0,0x889569][i],.045*sin(i*2.1),.037,.045*cos(i*2.1),.036,.025,.036);
      });
    });
    at(-1.437,.024,.824,0,()=>{
      cast(0,0,0,.48,.52);
      drum(0,.197,0,.064,.375,dark,wood);
      drum(0,.025,0,.171,.05,walnut,wood);
      drum(0,.386,0,.213,.038,oak,wood);
      at(0,.406,0,0,flowers);
    });
    book(1.269,.024,.82,.04,walnut);
    book(1.248,.063,.856,.29,teal);
    book(1.256,.102,.833,.15,ivory,.17,.024,.236);
  });
  flush('起居间茶席');

  at(-9.66,0,0,0,()=>{
    box(0,.012,0,1.84,.024,2.41,0xae8364,rug);
    cushion(-.042,.716,indigo,.064);
    cushion(.067,-.7,rust,-.11);
    cast(0,.024,0,1.52,1.03);
    for(const s of [-1,1]) {
      for(const t of [-1,1]) {
        box(.528*s,.174,.305*t,.06,.3,.06,walnut,wood,.009);
        box(.528*s,.048,.305*t,.062,.034,.062,brass,metal);
      }
      box(0,.276,.305*s,1.086,.068,.04,dark);
    }
    box(0,.338,0,1.302,.056,.812,0x653522,wood,.019);
    box(0,.367,0,1.27,.008,.781,0x884b2e,wood,.004);
    const canvas=document.createElement('canvas');
    canvas.width=512;
    canvas.height=256;
    const c=canvas.getContext('2d')!;
    c.font='106px "Yu Mincho","Songti SC",serif';
    c.textAlign='center';
    c.textBaseline='middle';
    const glyphs=new Map<string,T.PlaneGeometry>();
    Array.from('香桂銀金玉飛角歩').forEach((name,i)=>{
      const x=i%4,y=Math.floor(i/4);
      c.fillText(name,x*128+64,y*128+68);
      const face=new T.PlaneGeometry(.032,.034).rotateX(-PI/2);
      const uv=face.getAttribute('uv');
      for(let j=0;j<uv.count;j++)uv.setXY(j,(x+uv.getX(j))/4,(1-y+uv.getY(j))/2);
      glyphs.set(name,face);
    });
    const ink=standard({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false});
    const outline=new T.Shape();
    outline.moveTo(-.019,-.021);
    outline.lineTo(.019,-.021);
    outline.lineTo(.016,.016);
    outline.lineTo(0,.023);
    outline.lineTo(-.016,.016);
    outline.closePath();
    const piece=new T.ExtrudeGeometry(outline,{depth:.009,bevelThickness:.001,bevelSize:.001,bevelSegments:1}).rotateX(-PI/2);
    cast(0,.371,0,.641,.67);
    box(0,.404,0,.51,.066,.56,0xe1aa5d,wood,.006);
    for(let k=0;k<=9;k++) {
      box((k-4.5)*.051,.4372,0,.0018,.0004,.506,dark,matte);
      box(0,.4373,(k-4.5)*.056,.461,.0004,.0018,dark,matte);
    }
    for(const s of [-1,1])at(0,0,0,s<0?PI:0,()=>{
      for(const x of [-.0765,.0765])drum(x,.438,.084,.004,.001,dark,matte);
      function place(name:string,col:number,row:number){
        at((col-4)*.051,.439,(row-4)*.056,.042*sin(3*col+11*row+s),()=>{
          const scale=name==='歩'?.85:1;
          cast(0,-.003,0,.062,.068);
          put(piece,wood,0xffcd78,0,0,0,scale,1,scale);
          put(glyphs.get(name)!,ink,0x211511,0,.0103,.001,scale,1,scale);
        });
      }
      Array.from('香桂   金 桂香').forEach((name,x)=>{if(name!==' ')place(name,x,8);});
      Array.from(' 銀金玉  銀飛 ').forEach((name,x)=>{if(name!==' ')place(name,x,7);});
      place('角',2,6);
      for(let i=0;i<9;i++)place('歩',i,i===7?4:i===2?5:6);
      at(.463,.371,.193,.12*s,()=>teacup(0,0));
      box(-.422,.383,.12,.218,.024,.185,dark,wood,.007);
      box(-.422,.398,.12,.209,.01,.176,oak,wood,.005);
    });
  });
  flush('书房将棋席');

  const bindings=[0x3c4b50,0xb56e4e,0x6b674f,0xb5b194,0x56767b,0x644336,0x9a5b35,0x383d4e,0x927043,0x753d38];
  function shelves() {
    const width=2.55;
    cast(0,0,0,width+.031,.445);
    box(0,1.221,-.174,width-.026,2.414,.047,0x241810);
    box(0,.055,0,width,.11,.385,dark);
    box(0,2.441,0,width+.05,.072,.423,walnut,wood,.01);
    for(let k=0;k<4;k++){
      box((k-1.5)*.841,1.251,0,.046,2.377,.374,walnut);
      box((k-1.5)*.841,1.251,.193,.042,2.377,.013,oak);
    }
    for(let i=0;i<6;i++){
      const y=.589+.356*i;
      box(0,y-.018,.006,width,.036,.371,walnut);
      box(0,y-.013,.196,width,.024,.012,0xb07d50);
      if(i===5)break;
      for(let k=-1;k<=1;k++) {
        const cx=k*.841;
        if((i*3+k+1)%5===0){
          for(let j=0;j<4;j++){
            box(cx-.173,y+.037+j*.073,.019,.392,.069,.298,j%2?0xb8996a:0xa48056,matte);
            box(cx-.173,y+.066+j*.073,.019,.403,.01,.308,0xc5ab84,matte);
            box(cx-.173,y+.029+j*.073,.169,.12,.03,.004,0x503f29,metal);
            box(cx-.173,y+.029+j*.073,.172,.11,.021,.003,ivory,matte);
          }
          for(let j=0;j<6;j++)book(cx+.215,y+j*.042,.02,(rnd()-.5)*.18,bindings[(j+i)%10],.249,.042,.264);
          continue;
        }
        let x=-.392;
        for(let j=0;x<.35;j++){
          const w=.029+rnd()*.038,h=.19+rnd()*.12,d=.17+rnd()*.096;
          const z=.153-rnd()*.064;
          const c=bindings[(i*2+(k+1)*3+Math.floor(rnd()*3)+Math.floor(j/4))%bindings.length];
          x+=w/2;
          box(cx+x,y+h/2,z-d*.5,w,h,d,c,matte);
          box(cx+x,y+h*.81,z+.001,w*.82,.004,.004,brass,metal);
          if(j%3!==1)box(cx+x,y+h*.18,z+.002,w*.78,.027,.004,j%5?ivory:rust,matte);
          x+=w/2+.002;
        }
      }
    }
    for(let k=-1;k<=1;k++)for(let j=0;j<2;j++){
      const y=.212+j*.224;
      box(k*.841,y,.146,.783,.218,.067,walnut,wood);
      box(k*.841,y,.186,.111,.048,.015,brass,metal);
      box(k*.841,y,.198,.075,.019,.012,dark,metal);
    }
  }
  at(-6.344,0,-4.006,-PI/2,shelves);
  flush('书房藏架');

  at(-15.25,0,-4.507,.015,()=>{
    const edge=0x58321e;
    cast(0,0,.094,2.45,1.01);
    box(0,.07,0,2.235,.14,.589,dark);
    box(0,.453,-.013,2.283,.663,.613,edge);
    box(0,.812,0,2.352,.066,.681,walnut,wood,.013);
    for(let j=0;j<3;j++)for(let k=-1;k<=1;k++){
      const loose=!j&&k===0;
      const x=k*.744,y=.235+.215*j,z=loose?.553:.305;
      if(loose){
        box(x,y-.06,.421,.692,.035,.28,dark);
        for(const side of [-1,1])box(x+side*.339,y,.42,.018,.158,.281,walnut);
        for(let n=0;n<3;n++)box(x+.206*(n-1),y+.023*n,.407,.196,.1,.214,n===1?ivory:0xb0936b,matte);
      }
      box(x,y,z,.733,.206,.052,j===1?walnut:0x6f4028,wood,.008);
      for(const s of [-1,1]){
        box(x+s*.333,y,z+.03,.044,.144,.012,iron,metal);
        box(x+s*.104,y,z+.033,.035,.051,.016,brass,metal);
      }
      cord([[x-.104,y,z+.034],[x-.087,y-.044,z+.067],[x,y-.053,z+.069],[x+.087,y-.044,z+.067],[x+.104,y,z+.034]],.009,iron);
      box(x,y+.044,z+.029,.045,.026,.008,brass,metal);
    }
    at(-.751,.845,.037,.36,flowers);
    for(let i=0;i<4;i++){
      book(.756,.845+i*.053,-.062,.03*(i-2),bindings[3+i],.334,.053,.426);
      at(-.18+i*.068,.846+i*.006,.066,.19-i*.11,()=>{
        box(0,.002,0,.254,.004,.151,0xe9d6ae,matte);
        for(const s of [-1,1])cord([[s*.125,.005,-.072],[s*.066,.005,-.02],[0,.005,.031]],.001,0xb29874,matte);
        drum(0,.006,.032,.014,.003,rust,matte);
      });
    }
    at(.27,.845,0,-.12,()=>{
      cast(0,0,0,.391,.32);
      box(0,.113,0,.323,.217,.208,0x5a3323,matte,.029);
      box(0,.19,0,.331,.082,.23,0x743b21,matte,.02);
      box(0,.147,.114,.052,.132,.016,0x824525,matte,.009);
      box(0,.131,.129,.042,.037,.007,brass,metal);
      box(0,.131,.134,.024,.022,.006,dark,matte);
      cord([[-.084,.221,0],[-.072,.26,0],[.072,.26,0],[.084,.221,0]],.012,dark,matte);
      cord([[.16,.17,0],[.211,.008,.054],[.112,.009,.238],[-.203,.01,.257],[-.242,.065,.073],[-.16,.159,0]],.011,0x452c1d,matte);
    });
  });
  flush('窗下档案柜');

  at(10.20,upper,5.94,0,()=>box(0,.026,0,2.57,.017,2.43,0xac785c,rug));
  at(10.225,upper,7.599,PI,shelves);
  at(10.77,upper,5.674,-2.56,()=>settee(.918,teal,false));
  at(9.469,upper,6.253,0,()=>{
    cast(0,0,0,.656,.657);
    drum(0,.038,0,.232,.063,iron);
    drum(0,.074,0,.18,.018,brass);
    drum(0,.71,0,.023,1.27,brass);
    lathe([[.036,.074],[.052,.098],[.056,.143],[.021,.272]],brass,metal);
    drum(0,1.344,0,.065,.14,brass);
    const lamp=new T.CylinderGeometry(.194,.317,.45,80,1,true);
    const pos=lamp.getAttribute('position');
    for(let i=0;i<pos.count;i+=2)pos.setXYZ(i,pos.getX(i)*.924,pos.getY(i),pos.getZ(i)*.924);
    lamp.computeVertexNormals();
    put(lamp,glow,0xffe8be,0,1.59,0);
    for(let i=0;i<40;i++){
      const a=i*tau/40;
      cord([[.297*sin(a),1.37,.297*cos(a)],[.183*sin(a),1.81,.183*cos(a)]],.003,0xbd8f59,matte);
    }
    drum(0,1.367,0,.313,.012,walnut,wood);
    drum(0,1.815,0,.19,.012,walnut,wood);
    drum(0,1.833,0,.024,.042,brass);
    cord([[.17,1.365,0],[.17,1.16,0]],.003,brass);
    put(orb,wood,dark,.17,1.145,0,.014,.033,.014);
  });
  at(9.604,upper,5.195,.3,()=>{
    cast(0,0,0,.829,.795);
    drum(0,.032,0,.294,.056,dark,wood);
    drum(0,.234,0,.054,.408,walnut,wood);
    drum(0,.459,0,.376,.052,walnut,wood);
    drum(0,.487,0,.359,.007,oak,wood);
    book(-.083,.491,.03,.32,teal);
    book(-.071,.53,.017,.62,rust);
    at(.164,.491,.044,0,()=>teacup(0,0));
  });
  flush('二楼阅读角');

  const synth=createSynthesizer();
  at(-3.725,0,7.64,PI,()=>{
    cast(0,0,0,2.334,.579);
    box(0,.462,-.2,2.254,.755,.063,dark);
    for(const i of [-1.5,-.5,.5,1.5])box(i*.729,.464,0,.041,.769,.462,walnut);
    for(const y of [.122,.505,.822])box(0,y,0,2.246,.048,.48,walnut);
    for(const i of [-1,0,1]){
      box(i*.729,.678,.163,.678,.277,.067,0x69442e);
      box(i*.729,.712,.212,.114,.021,.064,brass,metal);
      for(let j=0;j<31;j++){
        const x=i*.729-.322+j*.021;
        box(x,.297,.041,.018,.304,.30,bindings[Math.floor(10*rnd())],matte);
        if(j%4)box(x,.361,.193,.015,.027,.004,ivory,matte);
      }
    }
    at(.18,.846,.005,0,()=>{
      box(0,.043,0,.651,.072,.478,dark,wood,.014);
      box(0,.122,0,.615,.108,.447,walnut,wood,.013);
      box(0,.186,0,.652,.034,.47,0x98532b,wood,.008);
      box(0,.122,.229,.126,.051,.008,brass,metal);
      drum(.065,.227,0,.194,.043,brass);
      drum(.065,.252,0,.193,.008,0x1e1b1a,glaze);
      drum(.065,.259,0,.06,.007,rust,matte);
      drum(.065,.273,0,.007,.034,brass);
      cord([[-.193,.226,-.16],[-.184,.329,-.107],[-.07,.324,-.06],[-.062,.263,.026]],.009,brass);
      put(cylinder,metal,brass,-.065,.283,.024,.034,.023,.034,PI/2);
      cord([[-.297,.156,.098],[-.387,.156,.098],[-.392,.026,.125],[-.458,.026,.125]],.009,brass);
      drum(-.452,.027,.126,.018,.052,dark,wood);
      cord([[-.215,.206,-.112],[-.217,.339,-.13],[-.153,.435,-.12],[-.043,.477,-.081]],.042,brass);
      at(-.044,.48,-.08,-.323,()=>{
        const profile=[[.041,0],[.044,.072],[.05,.133],[.066,.201],[.095,.264],[.14,.327],[.208,.38],[.271,.412],[.264,.422],[.246,.409],[.16,.36],[.086,.278],[.045,.179],[.034,0]];
        const bell=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),72);
        const p=bell.getAttribute('position');
        for(let i=0;i<p.count;i++){
          const a=Math.atan2(p.getX(i),p.getZ(i));
          const k=1+Math.pow(p.getY(i)/.422,4)*.054*cos(a*12);
          p.setXYZ(i,k*p.getX(i),p.getY(i),k*p.getZ(i));
        }
        bell.computeVertexNormals();
        put(bell,metal,0xe2aa52,0,0,0,1,1,1,0,-.876);
      });
    });
    for(let j=0;j<5;j++)book(-.748,.846+j*.044,.001,-.04+j*.029,bindings[j],.369,.044,.328);
    synth.instrument.position.set(.81,.846,.018);
    synth.instrument.rotation.y=-.052;
    synth.instrument.applyMatrix4(basis);
    scene.add(synth.instrument);
    cast(.81,.846,.018,.432,.36);
  });
  flush('唱片架');

  at(5.79,0,-2.14,0,()=>{
    cast(0,0,0,1.25,.74);
    for(const s of [-1,1]){
      for(const t of [-1,1]){
        box(s*.444,.348,t*.213,.052,.696,.052,walnut);
        box(s*.444,.036,t*.213,.055,.038,.055,brass,metal);
      }
      for(const y of [.159,.638]){
        box(0,y,s*.213,.88,.053,.038,dark);
        box(s*.444,y,0,.037,.053,.415,dark);
      }
      box(0,.651,s*.234,.841,.003,.005,brass,metal);
    }
    for(let i=-3;i<=3;i++)box(0,.197,i*.057,.902,.023,.047,oak);
    at(-.207,.209,.022,.12,()=>{
      box(0,.015,0,.206,.03,.2,dark,wood,.006);
      box(0,.165,0,.164,.274,.164,0xffdab0,glow);
      for(const s of [-1,1])for(const t of [-1,1])
        box(s*.083,.166,t*.083,.012,.28,.012,dark);
      for(const y of [.061,.271,.307])box(0,y,0,.188,y>.3?.021:.009,.188,walnut);
      cord([[-.058,.317,0],[-.041,.357,0],[.041,.357,0],[.058,.317,0]],.004,brass);
    });
    box(0,.699,0,1.05,.064,.561,walnut,wood,.014);
    box(0,.732,0,1.02,.008,.539,oak,wood,.004);
    at(.247,.209,0,0,()=>{
      for(let k=0;k<2;k++)at(0,k*.045,0,0,()=>lathe(
        [[0,0],[.074,0],[.1,.117],[.111,.117],[.111,.14],[.091,.14],[.063,.015],[0,.015]],
        k?0xb16841:rust,matte));
    });
    cast(0,.736,0,.77,.493);
    const profile=[[0,0],[.15,0],[.15,.017],[.137,.023],[.167,.046],[.21,.141],
      [.226,.146],[.226,.17],[.207,.17],[.185,.112],[0,.112]];
    const bowl=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),48);
    put(bowl,glaze,0x456567,0,.736,0,1.55,1,1);
    put(cylinder,matte,0x493627,0,.888,0,.32,.025,.204);
    const stone=new T.IcosahedronGeometry(1,1);
    for(let k=0;k<36;k++){
      const a=k*2.4,r=.91*Math.sqrt(k/36),h=.027+.031*rnd();
      put(stone,matte,k%3?0x767b3e:0x556336,.266*r*cos(a),.902,.158*r*sin(a),.074,h,.048,.17,.19);
    }
    put(stone,matte,0x726860,.152,.939,-.016,.085,.078,.061,.31,.38);

    const outline=[0,0,0], indices:number[]=[];
    for(let j=-7;j<=7;j++){
      const a=j*.281, r=j%2?.32:1-.053*abs(j);
      outline.push(r*sin(a),j%2?.09:-.13,r*cos(a));
      if(j>-7)indices.push(0,j+7,j+8);
    }
    const maple=new T.BufferGeometry();
    maple.setAttribute('position',new T.Float32BufferAttribute(outline,3));
    maple.setAttribute('uv',new T.BufferAttribute(new Float32Array(outline.length/3*2),2));
    maple.setIndex(indices);
    maple.computeVertexNormals();
    const autumn=[0x902929,0xb83a22,0xe45226,0xe9812c,0xf5ae4a];
    function branch(points:XYZ[],radius:number,tip:number) {
      const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
      const steps=3*(points.length-1),sides=radius>.04?10:5;
      const bark=new T.TubeGeometry(path,steps,1,sides,false);
      const p=bark.getAttribute('position'), n=bark.getAttribute('normal');
      for(let k=0;k<=steps;k++){
        const a=path.getPointAt(k/steps), r=tip+(radius-tip)*(1-k/steps)**1.35;
        for(let j=0;j<=sides;j++){
          const i=k*(sides+1)+j;
          p.setXYZ(i,a.x+r*n.getX(i),a.y+r*n.getY(i),a.z+r*n.getZ(i));
        }
      }
      put(bark,matte,0x624436);
    }
    const spine:XYZ[]=[[-.076,.913,0],[-.015,1.081,.002],[-.148,1.239,-.03],
      [-.011,1.382,.018],[.106,1.58,.02],[.019,1.722,.046],[.153,1.929,.04]];
    branch(spine,.078,.008);
    for(let k=0;k<6;k++){
      const x=.155*sin(k*tau/6),z=.134*cos(k*tau/6);
      branch([[-.052,1.007,0],[-.075+x*.49,.943,z*.5],[-.076+x,.902,z]],.032,.009);
    }
    const limbs:XYZ[]=[[-.57,1.246,-.078],[.534,1.382,.085],[-.237,1.512,.181],
      [.323,1.617,-.161],[-.438,1.725,-.095],[.294,1.826,.1],[.092,1.971,.033]];
    for(const [k,[x,y,z]] of limbs.entries()){
      const start=spine[[2,2,3,3,4,5,6][k]];
      const fork:XYZ=[.48*start[0]+.52*x,y-.084,.5*z];
      branch([start,fork,[x,y,z]],k<2?.034:.019,.004);
      for(let j=0;j<9;j++){
        const u=.22+.78*j/8, a=2.4*j+k;
        const dx=fork[0]+(x-fork[0])*u+.064*sin(a);
        const dy=y+.027+.108*rnd(), dz=z+.118*cos(a);
        const end:XYZ=[dx,dy,dz];
        cord([j<5?fork:[x,y,z],end],.003,0x804028,matte);
        for(const side of [-1,1]){
          const tx=dx+.053*side,ty=dy+.038*rnd(),tz=dz+.042*sin(j+side);
          cord([end,[tx,ty,tz]],.002,0x8b442a,matte);
          for(let l=0;l<5;l++){
            const r=.048+.033*rnd();
            at(tx,ty,tz,tau*l/5+a,()=>put(maple,leaf,autumn[Math.floor(3.5*rnd()+k*.21)],
              0,0,0,r,r,r,rnd()*1.38-.52,.57*rnd()-.3));
          }
        }
      }
    }
    for(const [x,z,angle] of [[-.425,.152,.43],[.391,.136,-1.91],[-.336,.196,2.3]])
      at(x,.742,z,angle,()=>put(maple,leaf,0xce5327,0,0,0,.052,.022,.052));
  });
  at(5.011,0,-2.056,.39,()=>{
    cast(0,0,0,.537,.537);
    for(let j=0;j<3;j++)at(0,0,0,j*tau/3,()=>{
      put(cylinder,wood,walnut,0,.199,.151,.023,.379,.023,-.19);
      drum(0,.017,.186,.024,.034,brass);
    });
    put(new T.TorusGeometry(.161,.012,6,32),wood,oak,0,.14,0,1,1,1,PI/2);
    drum(0,.395,0,.214,.043,oak,wood);
    drum(0,.419,0,.21,.007,walnut,wood);
    at(0,.423,0,0,()=>{
      const copper=0xd68a57;
      cast(0,0,0,.29,.268);
      lathe([[0,0],[.106,0],[.116,.015],[.112,.173],[.09,.2],[.068,.204],
        [.069,.213],[.062,.213],[.062,.184]],copper,metal,32);
      drum(0,.185,0,.063,.002,0x392c24,matte);
      for(const y of [.018,.17])drum(0,y,0,.117,.006,brass);
      cord([[.103,.161,0],[.185,.154,0],[.177,.072,0],[.106,.041,0]],.009,copper);
      cord([[0,.167,-.106],[0,.29,-.094],[0,.303,0],[0,.29,.094],[0,.167,.106]],.009,brass);
      put(cylinder,wood,dark,0,.302,0,.014,.128,.014,PI/2);
      put(new T.CylinderGeometry(.011,.026,.271,16),metal,copper,-.206,.126,0,1,1,1,0,1.01);
      put(new T.CylinderGeometry(.039,.011,.043,20),metal,brass,-.328,.206,0,1,1,1,0,.785);
      for(let j=0;j<10;j++){
        const u=.019*cos(tau*j/10);
        put(petal,matte,iron,-.344+u,.222+u,.027*sin(tau*j/10),.002,.002,.002);
      }
    });
  });
  flush('阶旁枫树');
  const shelfLight=new T.PointLight(0xffcb86,.21,1.36,2);
  shelfLight.position.set(5.583,.38,-2.118);
  scene.add(shelfLight);
  return synth;
}
