import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Point = [number,number,number];
const {sin,cos,PI,abs}=Math;
const tau=2*PI;

function sheet(width:number,height:number,paint:(ctx:CanvasRenderingContext2D)=>void) {
  const canvas=document.createElement('canvas');
  canvas.width=width;
  canvas.height=height;
  paint(canvas.getContext('2d')!);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

function proofs(rnd:()=>number) {
  return sheet(1536,392,c=>{
    c.fillStyle='#f6ebcd';
    c.fillRect(0,0,1536,392);
    for (let i=0;i<3;i++) {
      c.save();
      c.translate(i*512+25,26);
      c.beginPath();
      c.rect(0,0,462,321);
      c.clip();
      const sky=c.createLinearGradient(0,0,0,252);
      sky.addColorStop(0,'#5f6060');
      sky.addColorStop(.6,'#eeeadf');
      sky.addColorStop(1,'#a69e8d');
      c.fillStyle=sky;
      c.fillRect(0,0,462,321);
      c.fillStyle='#fff9eb';
      c.beginPath();
      c.arc(i===0?339:112,i===0?70:94,i===0?33:21,0,tau);
      c.fill();
      const tree=(x:number,y:number,h:number)=>{
        c.beginPath();
        c.moveTo(x,y-h);
        for (const side of [1,-1]) {
          for(let k=1;k<=9;k++){
            const t=(side===1?k:10-k)/10;
            c.lineTo(x+side*h*(.07+.14*t),y-h*(1-t-.08));
            c.lineTo(x+side*h*.107*t,y-h*(1-t));
          }
          c.lineTo(x,y);
        }
        c.fill();
      };
      const terrain=(x:number,j:number)=>{
        const phase=i*2.61+j*3.89;
        const hill=28*sin(x*.017+phase)+17*sin(x*.035+phase*3)+6*sin(x*.084+phase*2);
        if(i===1 && j===2)return 117+hill*.26-abs(x-260)*.14;
        const cleft=i===1 && j===3 ? Math.max(0,110-abs(x-260)*.9):0;
        return 104+j*48+hill+cleft;
      };
      for(let j=0;j<4;j++){
        c.fillStyle=['#9e9c94','#797873','#4e5150','#242721'][j];
        c.beginPath();
        c.moveTo(0,324);
        for(let x=0;x<=462;x+=2)c.lineTo(x,terrain(x,j)+rnd()*4);
        c.lineTo(462,324);
        c.fill();
        if (j>0)for(let k=0;k<75;k++){
          const x=rnd()*462;
          tree(x,terrain(x,j)+8,(10+rnd()*28)*j*.48);
        }
        if (i===1 && j===2) {
          const top=terrain(256,j)-3;
          for(let k=0;k<119;k++){
            const x=243+rnd()*48;
            c.strokeStyle='rgba(255,255,248,'+(.18+rnd()*.72)+')';
            c.lineWidth=.5+rnd()*1.3;
            c.beginPath();
            c.moveTo(x,Math.min(top,terrain(x,j)));
            c.bezierCurveTo(x+5,top+7,x-4,top+23,x+5-10*rnd(),315);
            c.stroke();
          }
        }
      }
      if(i===0) {
        c.strokeStyle='#272923';
        c.lineWidth=4;
        for(let k=0;k<5;k++){
          const x=92+k*31,y=60+24*sin(k*.8);
          c.beginPath();
          c.moveTo(x-12,y-5);
          c.quadraticCurveTo(x-3,y-8,x,y);
          c.quadraticCurveTo(x+5,y-10,x+11,y-10);
          c.stroke();
        }
        c.fillStyle='#17211e';
        for(let j=0;j<6;j++)tree(13+j*22,338,114+rnd()*100);
      }
      if(i===2){
        c.strokeStyle='#191c1b';
        c.lineWidth=17;
        c.beginPath();
        c.moveTo(177,286);c.lineTo(193,92);
        c.moveTo(322,283);c.lineTo(307,92);
        c.moveTo(163,142);c.lineTo(336,142);
        c.moveTo(249,96);c.lineTo(249,141);
        c.stroke();
        c.beginPath();
        c.lineWidth=21;
        c.moveTo(132,77);
        c.quadraticCurveTo(252,114,371,77);
        c.stroke();
      }
      for(let k=0;k<16000;k++){
        c.fillStyle=k%2?'#fff5ec22':'#141d2620';
        c.fillRect(rnd()*462,rnd()*321,1.85,1.6);
      }
      c.restore();
    }
  });
}

export function darkroom(scene:T.Scene):void {
  let seed=3098;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const grain=sheet(512,256,c=>{
    c.fillStyle='#e3ceb7';
    c.fillRect(0,0,512,256);
    for(let y=0;y<380;y++){
      c.strokeStyle=y%3?'#482c191f':'#fff2df8e';
      c.lineWidth=.46+random();
      c.beginPath();
      for(let x=0;x<=512;x+=7)c.lineTo(x,y*.697+3*sin(x*.012+y*.07)+random());
      c.stroke();
    }
  });
  const standard=(props:T.MeshStandardMaterialParameters)=>
    new T.MeshStandardMaterial({vertexColors:true,...props});
  const timber=standard({map:grain,roughness:.48});
  const metal=standard({metalness:.68,roughness:.39});
  const painted=standard({roughness:.79});
  const porcelain=standard({roughness:.21,side:T.DoubleSide});
  const red=standard({color:0xa02814,emissive:0xff3212,emissiveIntensity:2.5,roughness:.34});
  const print=standard({map:proofs(random),side:T.DoubleSide,roughness:.72});
  const dark=0x322222, frame=0x674437, walnut=0x94603e, cherry=0xb27647;
  const ivory=0xf0e2c4, silver=0x9d9992, brass=0xbf955c, black=0x262628;
  const groups=new Map<T.Material,T.BufferGeometry[]>(),transform=new T.Object3D();
  const basis=new T.Matrix4().makeRotationY(PI/2).setPosition(-16.762,0,0);
  function put(g:T.BufferGeometry,m:T.Material,col:number,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    transform.position.set(x,y,z);
    transform.rotation.set(rx,ry,rz);
    transform.updateMatrix();
    g.applyMatrix4(transform.matrix.premultiply(basis));
    const n=g.getAttribute('position').count;
    if(!g.index)g.setIndex(Array.from({length:n},(_,i)=>i));
    const rgb=new Float32Array(n*3),color=new T.Color(col);
    for(let j=0;j<n;j++)color.toArray(rgb,j*3);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    if(!groups.has(m))groups.set(m,[]);
    groups.get(m)!.push(g);
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,m:T.Material=timber,r=0,turn=0) {
    put(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),m,tint,x,y,z,0,turn);
  }
  function pin(x:number,y:number,z:number,r:number,h:number,tint:number,m:T.Material=metal,axis:'x'|'y'|'z'='y',n=24) {
    put(new T.CylinderGeometry(r,r,h,n),m,tint,x,y,z,axis==='z'?PI/2:0,0,axis==='x'?PI/2:0);
  }
  function wire(points:Point[],r:number,color:number,material:T.Material=painted) {
    const spline=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    put(new T.TubeGeometry(spline,points.length*3,r,7),material,color);
  }

  box(0,1.357,.056,2.954,2.656,.043,frame);
  for(const x of [-1.45,1.45])box(x,1.366,.091,.059,2.714,.121,dark);
  box(0,2.694,.106,2.98,.089,.165,walnut);
  for(let j=-8;j<=8;j++)box(j*.166,1.767,.078,.006,1.758,.006,dark);
  for(const x of [-1.422,-.47,.47,1.422])box(x,.422,.316,.072,.843,.495,dark);
  for(const y of [.092,.377,.61])box(0,y,.321,2.87,.049,.5,walnut);
  for(let side=-1;side<=1;side++) {
    const cx=side*.947;
    for(const y of [.243,.502,.715]) {
      if (!side && y!==.715)continue;
      const h=y===.243?.217:.17;
      box(cx,y,.552,.844,h,.051,walnut,timber,.008);
      for(const sign of [-1,1]){
        box(cx+sign*.349,y,.58,.073,.061,.012,brass,metal);
        pin(cx+sign*.349,y,.596,.018,.026,black,metal,'z');
      }
      box(cx,y,.582,.147,.055,.015,black,metal);
      box(cx,y,.592,.12,.034,.009,ivory,painted);
    }
  }
  for(let j=0;j<2;j++){
    for(let k=0;k<3;k++){
      const h=.139+j*.286+k*.063;
      box(-.146,h,.344,.464,.052,.343,k===2?0x6c6c5b:0x9b6c41,painted,.009);
      box(-.146,h+.026,.344,.479,.017,.36,0xb59769,painted);
    }
    for(let k=0;k<5;k++) {
      const x=.138+k*.059;
      box(x,.204+j*.279,.354,.053,.168,.257,k%2?0xd7b98a:0x48413c,painted);
      box(x,.218+j*.279,.486,.042,.048,.008,ivory,painted);
    }
  }
  box(0,.838,.335,2.944,.076,.567,cherry,timber,.012);
  box(0,.88,.336,2.918,.02,.563,0x46473d,porcelain,.006);

  const lx=1.167;
  box(lx,2.477,.158,.161,.101,.166,black,metal);
  pin(lx,2.43,.269,.056,.135,brass);
  put(new T.CylinderGeometry(.077,.154,.094,36),porcelain,0x481815,lx,2.354,.269);
  pin(lx,2.212,.269,.099,.214,0xff6f3e,red,'y',36);
  for(let k=0;k<=4;k++)pin(lx,2.127+k*.042,.269,.102,.006,0xb64122,porcelain,'y',36);
  for(let k=0;k<6;k++)pin(lx+.109*sin(tau*k/6),2.214,.269+.109*cos(tau*k/6),.004,.211,brass,metal,'y',6);
  pin(lx,2.112,.269,.117,.016,black);
  pin(lx+.143,2.119,.27,.002,.376,brass,metal,'y',6);
  pin(lx+.143,1.928,.27,.017,.047,black);
  const bloom=sheet(128,128,c=>{
    const gradient=c.createRadialGradient(64,64,0,64,64,64);
    gradient.addColorStop(0,'#ff5b1fd0');
    gradient.addColorStop(.29,'#db2a1465');
    gradient.addColorStop(1,'#ae130d00');
    c.fillStyle=gradient;
    c.fillRect(0,0,128,128);
  });
  const pool=new T.MeshBasicMaterial({vertexColors:true,map:bloom,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  put(new T.PlaneGeometry(.62,.81),pool,0xffffff,lx,2.21,.091);
  put(new T.PlaneGeometry(.611,.488),pool,0xff9784,lx,2.211,.383);
  put(new T.PlaneGeometry(.614,.453),pool,0xff7d53,lx,2.211,.161);

  const sag=(x:number)=>2.384+.109*(x+.22)*(x+.22);
  wire(Array.from({length:14},(_,i)=>{const x=i*2.269/13-1.388;return [x,sag(x),.224];}),.0046,ivory);
  for (const x of [-1.388,.881])pin(x,sag(x),.161,.015,.15,brass,metal,'z');
  for(let i=0;i<3;i++){
    const x=-.956+.702*i,roll=[-.043,.072,-.082][i];
    const width=.559, height=.428;
    const g=new T.PlaneGeometry(width,height,16,18);
    const p=g.getAttribute('position'),uv=g.getAttribute('uv');
    for(let j=0;j<p.count;j++) {
      const u=uv.getX(j),v=1-uv.getY(j);
      p.setZ(j,.009*sin(4*u)*v+.038*v*v*v+.012*sin(5*u)*v*v);
      uv.setX(j,(u+i)/3);
    }
    g.computeVertexNormals();
    put(g,print,0xffffff,x,sag(x)-height/2+.012,.224,0,0,roll);
    for(const side of [-1,1]){
      const cx=x+side*.188;
      const cy=sag(cx);
      put(new T.BoxGeometry(.023,.117,.035),timber,0xe1af6b,cx,cy+.012,.246,0,0,-.066*side);
      pin(cx,cy+.02,.247,.012,.028,silver,metal,'x');
    }
  }

  const ex=-.961;
  box(ex,.919,.356,.643,.058,.47,0x392f26,timber,.009);
  box(ex,.953,.395,.413,.015,.308,black,metal);
  box(ex,.963,.395,.327,.004,.25,ivory,painted);
  for(const x of [-.18,.18])box(ex+x,.97,.395,.014,.011,.271,silver,metal);
  for(const q of [-1,1])pin(ex+.053*q,1.37,.189,.016,.859,silver);
  box(ex,1.389,.196,.048,.827,.047,black,metal);
  box(ex,1.62,.273,.199,.125,.233,0x292f2e,porcelain,.022);
  box(ex,1.614,.407,.308,.185,.274,0x525957,porcelain,.036);
  box(ex,1.543,.542,.204,.017,.014,silver,metal);
  put(new T.SphereGeometry(.13,32,12,0,tau,0,PI/2),metal,0x262824,ex,1.703,.407);
  pin(ex,1.835,.407,.048,.027,0x363734);
  for(let j=0;j<10;j++)box(ex,1.508-j*.015,.407,j%2?.169:.203,.0154,j%2?.164:.199,j%2?0x1b1b1b:0x454238,painted);
  pin(ex,1.35,.407,.11,.029,black);
  pin(ex,1.317,.407,.069,.062,silver);
  pin(ex,1.273,.407,.074,.026,black);
  pin(ex,1.259,.407,.044,.005,0x3c696b,porcelain);
  pin(ex,1.59,.405,.023,.463,brass,metal,'x');
  for(const side of [-1,1]){
    pin(ex+.204*side,1.59,.405,.072,.048,black,metal,'x');
    pin(ex+.23*side,1.59,.405,.041,.01,silver,metal,'x');
  }
  wire([[ex-.15,1.65,.306],[ex-.286,1.482,.236],[ex-.314,1.15,.261],[ex-.406,.912,.274],[ex-.427,1.01,.21],[ex-.437,1.132,.119]],.008,black);

  for(let j=0;j<2;j++){
    const x=-.07+j*.536;
    const color=j?0x914835:0x87a4a1;
    box(x,.907,.359,.491,.031,.384,color,porcelain,.012);
    box(x,.927,.359,.46,.009,.353,0x76766f,porcelain);
    for(const side of [-1,1]) {
      box(x,.936,.359+side*.186,.481,.057,.016,color,porcelain,.006);
      box(x+side*.239,.936,.359,.016,.057,.374,color,porcelain,.006);
    }
    if(j)box(x,.937,.364,.336,.004,.228,ivory,painted,0,.146);
  }
  for(let i=0;i<4;i++){
    const x=.777+.163*i, h=[.265,.359,.308,.223][i];
    const glass=i%2?0x3c5145:0x5e3521;
    pin(x,.89+h*.5,.204,.063,h,glass,porcelain);
    put(new T.CylinderGeometry(.028,.063,.037,24),porcelain,glass,x,.908+h,.204);
    pin(x,.946+h,.204,.027,.05,glass,porcelain);
    pin(x,.979+h,.204,.034,.031,black);
    pin(x,.88+h*.56,.204,.064,h*.42,ivory,painted);
    pin(x,.88+h*.44,.204,.0646,.013,i%2?0x517473:0x873625,painted);
  }
  for(let i=0;i<3;i++){
    const x=-.482+.121*i,z=.21+(i%2)*.166;
    pin(x,.95,z,.044,.12,black);
    for(const y of [.90,.999])pin(x,y,z,.053,.011,silver);
    pin(x,.949,z,.045,.072,i===2?0xa6472a:0xc49347,painted);
  }
  for(let j=0;j<4;j++)box(1.087,.895+.008*j,.436,.406,.007,.225,j===3?ivory:0xb99b75,painted,0,j*.062-.107);
  wire([[.878,.923,.337],[1.053,.924,.459],[1.297,.923,.355]],.0022,0x9e7555,painted);
  pin(1.053,.926,.459,.034,.009,0x8b2c21,porcelain);
  for (const [material,parts] of groups){
    const mesh=new T.Mesh(mergeGeometries(parts),material);
    mesh.name='西墙·暗房';
    scene.add(mesh);
  }
}

