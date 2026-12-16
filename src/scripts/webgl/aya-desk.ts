import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { afterCanvasFonts } from '../canvas-fonts';
import { masthead } from './dots/newspaper';
import { desk as bounds } from './museum-plan';

const { sin, cos, PI, max } = Math;
const surface = .79;
const tau = 2 * PI;
type Point = [number,number,number];

function canvasMap(canvas: HTMLCanvasElement) {
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function walnut() {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 704;
  const c = canvas.getContext('2d')!;
  let seed = 1237;
  const random = () => (seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296;
  const board = 176;
  for (let j=0; j<4; j++) {
    c.save();
    c.translate(0,j*board);
    c.fillStyle = ['#815035','#78452c','#804c31','#784831'][j];
    c.fillRect(0,0,canvas.width,board);
    c.clip(new Path2D('M0 0H1536V176H0Z'));
    for (let y=-20; y<200; y+=.64) {
      const phase=y*.09+j*3.4;
      c.strokeStyle=random()>.55 ? '#e69651' : '#331a11';
      c.globalAlpha=.065+.18*random();
      c.lineWidth=.3+random()*1.64;
      c.beginPath();
      for (let x=0;x<=1540;x+=5) {
        const knot=(x-321*j-165)/145;
        const bend=11*sin(phase*.4)*Math.exp(-knot*knot);
        c.lineTo(x,y+2.8*sin(x*.013+phase*.3)+.7*cos(x*.042+phase)+bend+random());
      }
      c.stroke();
    }
    c.globalAlpha=.36;
    c.fillStyle='#301e12';
    c.fillRect(0,0,canvas.width,1);
    c.restore();
  }
  const grain=canvasMap(canvas);
  const writing = document.createElement('canvas');
  writing.width=canvas.width;
  writing.height=canvas.height;
  const ctx=writing.getContext('2d')!;
  ctx.drawImage(canvas,0,0);
  ctx.translate(768,352);
  ctx.scale(1536/2.85,704/1.3);
  for (const [x,z,r] of [[1.04,.39,.06],[1.05,.394,.061],[1.14,-.165,.076]]) {
    ctx.beginPath();
    ctx.arc(x,z,r,.32,5.81);
    ctx.lineWidth=.0017;
    ctx.strokeStyle='#eabe8f54';
    ctx.stroke();
  }
  for (const [x,z,w,d] of [[-.8,-.28,.21,.21],[-1.09,.22,.23,.15],[-.43,-.42,.132,.13],
      [.8,-.38,.39,.28],[1.17,.146,.166,.162],[1.19,-.34,.14,.109],[.08,.12,1.24,.65]]) {
    ctx.save();
    ctx.translate(x,z);
    ctx.scale(w,d);
    const shade=ctx.createRadialGradient(0,0,0,0,0,1);
    shade.addColorStop(0,'#140905ed');
    shade.addColorStop(.53,'#180e0a8c');
    shade.addColorStop(1,'#16080000');
    ctx.fillStyle=shade;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  return {grain, writing:canvasMap(writing)};
}

function newsprint(signal:AbortSignal) {
  const page = document.createElement('canvas');
  page.lang='ja';
  page.width=1024;
  page.height=1344;
  const c=page.getContext('2d')!;
  const texture=canvasMap(page);
  function print() {
    const paper=c.createLinearGradient(0,0,0,page.height);
    for(const [p,tint] of [[0,'#f7eed6'],[.47,'#e9dfc9'],[.498,'#ddd2b9'],
      [.51,'#fff6dd'],[.56,'#eee5d0'],[1,'#f9eed5']] as const)paper.addColorStop(p,tint);
    c.fillStyle=paper;
    c.fillRect(0,0,page.width,page.height);
    for(let i=0;i<3400;i++){
      c.fillStyle=i%3 ? '#6e513213' : '#fffff05a';
      c.fillRect((i*659.3)%1024,(i*793.73)%1344,1+i%4,.85);
    }
    c.font='400 188px '+masthead.family;
    c.textAlign='center';
    c.fillStyle='#222320';
    c.strokeStyle='#222320';
    c.lineWidth=1.55;
    let left=89;
    for (const ch of masthead.text) {
      const measure=c.measureText(ch);
      const dx=ch==='。' ? 94 : 188;
      const x=left+(dx+measure.actualBoundingBoxLeft-measure.actualBoundingBoxRight)/2;
      c.strokeText(ch,x,225);
      c.fillText(ch,x,225);
      left+=dx;
    }
    c.fillRect(63,274,898,6);
    c.fillRect(63,289,898,2);
    c.fillRect(511,332,2,938);
    c.lineCap='round';
    for (let k=0;k<2;k++) {
      for (let j=0;j<18;j++) {
        const x0=70+472*k, y=347+53*j;
        const breadth=j%6===5?230+48*k:j%6===0?310:398+17*cos(j*1.61+k);
        const amplitude=j%6===0?10:7;
        c.strokeStyle=j%6===0?'#403e35':'#635d51';
        c.lineWidth=j%6===0?12:6;
        c.beginPath();
        for (let x=0;x<breadth;x+=2) {
          const phase=x*(.077+.005*cos(5*j))+j*.71+k*.88;
          c.lineTo(x0+x,y+amplitude*sin(phase)+1.75*cos(8*j+x*.035));
        }
        c.stroke();
      }
    }
    texture.needsUpdate=true;
  }
  print();
  afterCanvasFonts([masthead],signal,print);
  return texture;
}

export function buildDesk(scene:T.Scene,signal:AbortSignal,cover:HTMLImageElement):T.Mesh[] {
  const desk=new T.Group();
  desk.position.set((bounds.west+bounds.east)/2,0,(bounds.north+bounds.south)/2);
  scene.add(desk);
  const {grain,writing}=walnut();
  const wood=new T.MeshStandardMaterial({map:grain,roughness:.52});
  const top=new T.MeshStandardMaterial({map:writing,roughness:.47});
  const solid=(color:number,roughness=.6,metalness=.06)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const trim=solid(0x603723,.42);
  const shadow=solid(0x281915);
  const leather=solid(0x4e2820,.68);
  const brass=solid(0xc6924b,.33,.73);
  const bronze=solid(0x795330,.45,.59);
  const black=solid(0x1a1c1e,.47,.25);
  const nickel=solid(0xbcb9af,.34,.75);
  const lens=solid(0x112437,.1,.63);
  const porcelain=solid(0xe4e3d5,.24);
  const jade=solid(0x204940,.38);
  const paper=solid(0xdfd1b6,.9);
  const silk=solid(0x792c24,.8);
  const batches=new Map<T.Material,T.BufferGeometry[]>();
  const tmp=new T.Object3D();

  function parts(x0:number,y0:number,z0:number,turn=0) {
    const local=new T.Matrix4().makeRotationY(turn).setPosition(x0,y0,z0);
    function push(shape:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number,rx=0,ry=0,rz=0) {
      tmp.position.set(x,y,z);
      tmp.rotation.set(rx,ry,rz);
      tmp.updateMatrix();
      const part=shape.index ? shape.toNonIndexed() : shape;
      part.applyMatrix4(tmp.matrix.premultiply(local));
      if (!batches.has(mat)) batches.set(mat,[]);
      batches.get(mat)!.push(part);
    }
    function box(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r=0) {
      push(r ? new RoundedBoxGeometry(w,h,d,1,r) : new T.BoxGeometry(w,h,d),mat,x,y,z);
    }
    function turner(mat:T.Material,x:number,y:number,z:number,profile:[number,number][],n=32){
      push(new T.LatheGeometry(profile.map(([a,b])=>new T.Vector2(a,b)),n),mat,x,y,z);
    }
    function pin(mat:T.Material,x:number,y:number,z:number,r:number,length:number,axis:'x'|'y'|'z'='y',n=24) {
      push(new T.CylinderGeometry(r,r,length,n),mat,x,y,z,axis==='z'?PI/2:0,0,axis==='x'?PI/2:0);
    }
    function wire(mat:T.Material,r:number,path:Point[],steps=14) {
      const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
      push(new T.TubeGeometry(curve,steps,r,7),mat,0,0,0);
    }
    return {push,box,turner,pin,wire};
  }

  const body=parts(0,0,0);
  body.box(wood,0,.749,0,2.85,.077,1.30,.015);
  body.push(new T.PlaneGeometry(2.824,1.275),top,0,surface,0,-PI/2);
  body.box(trim,0,.695,0,2.774,.051,1.237,.011);
  body.box(brass,0,.719,0,2.815,.007,1.258);
  body.box(wood,0,.448,-.532,2.58,.495,.057,.009);
  function drawer(x:number,y:number,z:number,w:number,h:number) {
    body.box(wood,x,y,z,w,h,.046,.006);
    body.box(trim,x,y,z+.026,w-.049,h-.035,.012,.004);
    body.box(wood,x,y,z+.034,w-.062,h-.047,.011,.004);
    body.box(bronze,x,y+.012,z+.044,.137,.037,.009,.004);
    body.box(paper,x,y+.012,z+.049,.106,.022,.002);
    for (const sign of [-1,1])body.pin(brass,x+sign*.088,y-.004,z+.05,.012,.024,'z',12);
    body.wire(brass,.006,[[-.088,0,0],[-.077,-.031,.025],[0,-.039,.034],[.077,-.031,.025],[.088,0,0]]
      .map(([a,b,c])=>[a+x,b+y-.004,c+z+.063] as Point));
  }
  drawer(0,.611,.56,1.28,.119);
  for (const sign of [-1,1]) {
    const x=sign*1.015;
    body.box(shadow,x,.428,0,.606,.50,1.116);
    body.box(wood,x,.179,0,.649,.076,1.175,.012);
    for(const j of [-1,1]) {
      const side=x+j*.3;
      body.box(wood,side,.422,0,.032,.467,1.09);
      body.box(trim,side,.422,.001,.038,.33,.875,.008);
      for (const end of [-1,1]) {
        body.box(trim,side,.402,end*.528,.074,.599,.079,.008);
        body.box(wood,side,.079,end*.528,.097,.158,.112,.008);
        body.box(bronze,side,.022,end*.528,.101,.042,.115,.005);
      }
    }
    for(let i=0;i<3;i++)drawer(x,.287+.154*i,.57,.513,.146);
  }

  const chair=parts(-.75,0,1.07,-.24);
  chair.box(wood,0,.405,0,.565,.069,.524,.016);
  chair.box(leather,0,.464,0,.545,.081,.49,.039);
  for(const end of [-1,1]) {
    for(const side of [-1,1]){
      chair.push(new T.CylinderGeometry(.032,.019,.406,12),wood,side*.231,.204,end*.215,.1*end,0,-.098*side);
      chair.pin(brass,side*.25,.019,end*.235,.021,.038,'y',12);
    }
    chair.pin(wood,end*.244,.199,0,.014,.46,'z',12);
    chair.wire(trim,.026,[[end*.238,.417,.221],[end*.244,.65,.28],[end*.249,.952,.292]]);
    chair.pin(brass,end*.249,.958,.291,.028,.019,'y',16);
  }
  for (let i=-3;i<=3;i++) {
    const x=.058*i;
    chair.wire(wood,.011,[[x,.43,.222],[x*.94,.636,.299],[x*1.12,.901,.33-x*x]],8);
  }
  chair.wire(trim,.044,[[-.26,.89,.284],[0,.912,.331],[.26,.89,.284]]);
  chair.wire(brass,.004,[[-.26,.906,.246],[0,.928,.288],[.26,.906,.246]]);

  const lamp=parts(-.8,surface,-.28,.11);
  lamp.turner(bronze,0,0,-.054,[[0,0],[.141,0],[.147,.011],[.144,.025],[.129,.038],[.094,.044],[.071,.062],[.048,.087],[0,.088]]);
  lamp.pin(brass,0,.027,-.054,.143,.007);
  lamp.pin(brass,0,.249,-.054,.021,.373);
  for(const y of [.087,.115,.362,.426])lamp.pin(bronze,0,y,-.054,.032,.021);
  lamp.wire(brass,.014,[[-.254,.579,0],[-.249,.487,-.022],[-.167,.434,-.046],[0,.421,-.054],[.167,.434,-.046],[.249,.487,-.022],[.254,.579,0]],24);
  const shade=solid(0x12513f,.18,.17);
  shade.emissive.setRGB(.012,.044,.023);
  const milk=new T.MeshBasicMaterial({color:new T.Color(2.8,1.8,.86)});
  lamp.push(new RoundedBoxGeometry(.442,.176,.286,4,.083),shade,0,.574,0,-.09);
  lamp.box(shade,0,.51,.008,.456,.048,.289,.021);
  lamp.box(brass,0,.486,.008,.448,.009,.28,.004);
  lamp.box(milk,0,.479,.008,.43,.008,.26,.004);
  for(const end of [-1,1]){
    lamp.pin(bronze,.231*end,.574,0,.034,.037,'x');
    lamp.pin(brass,.262*end,.574,0,.022,.029,'x');
  }
  lamp.wire(brass,.0018,[[.194,.471,.105],[.193,.398,.106],[.196,.297,.106]]);
  lamp.push(new T.SphereGeometry(.009,10,8),bronze,.196,.295,.106);
  lamp.wire(black,.004,[[0,.011,-.18],[.013,.006,-.248],[-.166,.006,-.343],[-.244,-.038,-.354],[-.21,-.678,-.378]],24);

  const camera=parts(-1.083,surface,.186,.48);
  camera.box(leather,0,.024,0,.214,.044,.104,.011);
  camera.box(black,0,.08,0,.209,.097,.092,.011);
  camera.box(nickel,0,.128,0,.212,.028,.093,.007);
  camera.box(nickel,-.024,.148,0,.085,.022,.081,.005);
  camera.box(black,-.043,.14,.046,.031,.018,.004,.002);
  camera.box(lens,-.043,.14,.049,.023,.013,.004,.002);
  for(const [x,r] of [[-.083,.016],[.074,.021],[.038,.009]]){
    camera.pin(black,x,.144,0,r+.001,.009);
    camera.pin(nickel,x,.153,0,r,.013);
    camera.pin(black,x,.16,0,r*.45,.002);
  }
  for(const [r,z,d,m] of [
    [.051,.054,.018,nickel],[.045,.075,.025,black],[.046,.09,.006,bronze],
    [.047,.104,.024,black],[.046,.121,.009,nickel],[.045,.127,.005,black],
    [.032,.131,.004,lens],[.017,.134,.004,black]
  ] as const)camera.pin(m,.012,.067,z,r,d,'z',40);
  for(let i=0;i<40;i++){
    const a=i*tau/40;
    camera.pin(black,.012+.047*cos(a),.067+.047*sin(a),.104,.0016,.022,'z',5);
  }
  camera.push(new T.TorusGeometry(.033,.0018,5,40),brass,.012,.067,.133);
  camera.push(new T.SphereGeometry(.004,7,5),nickel,.024,.079,.134);
  for(const sign of [-1,1])camera.pin(brass,sign*.105,.106,0,.009,.019,'x');
  const strap=parts(0,surface,0);
  const ribbon:Point[]=[[-1.177,.104,.237],[-1.258,.023,.28],[-1.259,.008,.434],
    [-1.031,.008,.516],[-.844,.008,.46],[-.928,.054,.202],[-.99,.103,.138]];
  strap.wire(leather,.008,ribbon,35);
  strap.wire(bronze,.0014,ribbon.map(([x,y,z])=>[x,y+.007,z]),35);
  strap.box(brass,-1.057,.017,.51,.046,.008,.025,.003);
  for(const [x,z] of [[-1.275,.087],[-1.25,.013]]){
    strap.pin(black,x,.032,z,.025,.06);
    strap.pin(brass,x,.035,z,.026,.038);
    strap.pin(nickel,x,.068,z,.012,.014);
  }

  function book(x:number,z:number,elevation:number,w:number,d:number,h:number,yaw:number,cloth:T.Material) {
    const b=parts(x,surface+elevation,z,yaw);
    b.box(paper,.004,h*.5,0,w-.019,h-.013,d-.016,.003);
    for(const level of [.004,h-.004])b.box(cloth,0,level,0,w,.008,d,.003);
    b.box(cloth,-w/2+.004,h/2,0,.013,h-.006,d-.004,.005);
    for(const edge of [-1,1]){
      b.box(brass,-w/2-.003,h/2,(d*.5-.043)*edge,.005,h-.001,.011,.002);
      b.box(brass,0,h,.43*d*edge,w*.8-.002,.0009,.002);
      b.box(brass,.4*w*edge,h,0,.002,.0009,d*.86);
    }
    b.box(silk,w*.15,h*.55,d*.5+.012,.018,.002,.052);
  }
  book(.789,-.423,0,.398,.31,.073,-.13,leather);
  book(.824,-.418,.074,.346,.267,.05,.088,jade);
  book(.784,-.413,.125,.30,.229,.06,-.23,black);
  book(-1.19,-.218,0,.30,.354,.046,.093,jade);
  const hat=parts(.785,surface+.186,-.407,-.19);
  hat.push(new T.CylinderGeometry(.094,.119,.088,6),silk,0,.046,0);
  hat.push(new T.CylinderGeometry(.121,.12,.008,6),leather,0,.005,0);
  hat.push(new T.CylinderGeometry(.095,.097,.007,6),silk,0,.092,0);
  hat.pin(brass,0,.099,0,.012,.013);
  for (const dir of [-1,1]) {
    hat.wire(silk,.0026,[[dir*.078,.011,.029],[dir*.086,.008,.092],
      [dir*.079,-.005,.13],[dir*.07,-.067,.175],[dir*.056,-.155,.184]]);
    hat.push(new T.SphereGeometry(.013,12,10),paper,dir*.056,-.154,.184);
  }

  const supplies=parts(-.432,surface,-.428);
  supplies.turner(jade,0,0,0,[[0,0],[.053,0],[.059,.018],[.061,.134],[.065,.15],[.056,.15],[.049,.018],[0,.018]]);
  supplies.pin(brass,0,.14,0,.064,.004);
  for(let i=0;i<7;i++){
    const a=i*tau/7, l=.23+.035*sin(2*a);
    const pencil=parts(-.432+sin(a)*.027,surface,-.428+cos(a)*.027,a);
    pencil.push(new T.CylinderGeometry(.005,.005,l,7),[silk,black,trim][i%3],0,l/2+.017,.011,.1);
    pencil.push(new T.ConeGeometry(.005,.022,7),paper,0,l+.026,.024,.1);
    pencil.push(new T.ConeGeometry(.0017,.007,7),black,0,l+.035,.025,.1);
  }
  const vane=solid(0x182431,.48,.22);
  vane.side=T.DoubleSide;
  const spine=(t:number):Point=>[.145*t+.107*t*t,.145+.445*t,.002-.05*t];
  for(const side of [-1,1]) {
    const f=new T.PlaneGeometry(1,1,1,54);
    const p=f.getAttribute('position');
    for(let i=0;i<p.count;i++) {
      const t=Math.floor(i/2)/54;
      const s=Math.max(0,(t-.22)/.78);
      let w=(i%2)*.046*Math.pow(sin(PI*s),.68);
      if (side===1 && (i===55||i===77||i===91) || side===-1 && (i===61||i===87)) w*=.4;
      const [x,y,z]=spine(t);
      p.setXYZ(i,x+side*w,y-side*w*(.3+.62*t)+w*.25,z+w*(side===1?.45:-.26));
    }
    f.computeVertexNormals();
    supplies.push(f,vane,0,0,0);
  }
  supplies.wire(black,.0026,[spine(0),spine(.33),spine(.7),spine(.97)]);
  const ink=parts(-.24,surface,-.379,-.16);
  ink.box(lens,0,.037,0,.091,.074,.088,.009);
  ink.pin(brass,0,.076,0,.027,.01);
  ink.pin(black,0,.089,0,.026,.019);
  ink.pin(brass,0,.099,0,.009,.002);

  const tea=parts(1.159,surface,.148,.17);
  tea.turner(porcelain,0,0,0,[[0,.001],[.053,.001],[.057,.005],[.096,.013],[.108,.019],[.109,.023],
    [.103,.023],[.07,.014],[.036,.01],[0,.01]],44);
  tea.turner(porcelain,0,0,0,[[0,.01],[.032,.01],[.036,.019],[.048,.026],[.057,.051],
    [.063,.103],[.059,.103],[.053,.055],[.038,.029],[0,.028]],44);
  for(const [y,r] of [[.101,.062],[.095,.062],[.021,.101]]) {
    tea.push(new T.TorusGeometry(r,.0014,6,44),jade,0,y,0,PI/2);
  }
  tea.wire(porcelain,.006,[[.056,.091,0],[.089,.09,0],[.085,.055,0],[.048,.038,0]]);
  tea.pin(solid(0x723b16,.19),0,.083,0,.056,.003,'y',44);
  const fountain=parts(1.041,surface,.38,-.88);
  fountain.pin(black,0,.009,0,.009,.247,'z');
  for(const z of [.03,.038,.114]) fountain.pin(brass,0,.009,z,.0096,.004,'z');
  fountain.box(brass,0,.019,.092,.005,.003,.072);
  fountain.push(new T.ConeGeometry(.009,.032,8),brass,0,.009,-.139,-PI/2);

  const print=newsprint(signal);
  const news=new T.MeshStandardMaterial({
    map:print, emissiveMap:print, emissive:new T.Color(.095,.083,.062),
    roughness:.95,side:T.DoubleSide,vertexColors:true,
  });
  const leaves:T.Mesh[]=[];
  const stack=[
    {x:-.507,z:.141,turn:-.22,width:.478,corner:0},
    {x:.67,z:.096,turn:-.273,width:.516,corner:1},
    {x:-.076,z:.103,turn:.321,width:.532,corner:0},
    {x:.18,z:.16,turn:.156,width:.568,corner:1},
  ];
  const journal={x:.432,z:.274,turn:-.124,width:.348,length:.487,height:.042};
  const base=surface+.002+(stack.length-1)*.0068+.0016;
  function sheet({x,z,turn,width,corner}:typeof stack[number],level:number) {
    const length=width*1344/1024;
    const plane=new T.PlaneGeometry(width,length,60,72);
    const pos=plane.getAttribute('position');
    const uv=plane.getAttribute('uv');
    const color=new T.BufferAttribute(new Float32Array(pos.count*3),3);
    const above=stack.slice(level+1);
    for (let i=0;i<pos.count;i++) {
      const u=uv.getX(i),v=uv.getY(i);
      const dx=(u-.5)*width, dz=(.5-v)*length;
      const px=x+dx*cos(turn)+dz*sin(turn), pz=z+dz*cos(turn)-dx*sin(turn);
      let shade=1;
      for(const other of above){
        const a=px-other.x,b=pz-other.z;
        const side=Math.abs(a*cos(other.turn)-b*sin(other.turn))-other.width*.5;
        const end=Math.abs(b*cos(other.turn)+a*sin(other.turn))-other.width*1344/2048;
        shade*=.5+.5*T.MathUtils.smoothstep(max(side,end),-.008,.025);
      }
      const a=px-journal.x,b=pz-journal.z;
      const side=Math.abs(a*cos(journal.turn)-b*sin(journal.turn))-journal.width/2;
      const end=Math.abs(b*cos(journal.turn)+a*sin(journal.turn))-journal.length/2;
      const distance=max(side,end);
      shade*=.26+.74*T.MathUtils.smoothstep(distance,-.006,.032+.006*(stack.length-1-level));
      const warmth=(3-level)*.032;
      color.setXYZ(i,shade*(1-warmth*.46),shade*(1-warmth),shade*(1-warmth*1.55));
      const fold=.0018*Math.exp(-1100*(v-.5)**2);
      const edge=.001*(1+sin(6.2*u+2*v+.8*level));
      const curl=max(0,(corner===1?u:1-u)+(corner===0?v:1-v)-1.71);
      const lift=level===3?.32:.046;
      const free=T.MathUtils.smoothstep(distance,0,.043);
      pos.setZ(i,(edge+fold+lift*curl*curl)*free);
    }
    plane.setAttribute('color',color);
    plane.computeVertexNormals();
    const mesh=new T.Mesh(plane,news);
    mesh.position.set(x,surface+.002+level*.0068,z);
    mesh.rotation.order='YXZ';
    mesh.rotation.set(-PI/2,turn,0);
    mesh.userData.newspaper=true;
    desk.add(mesh);
    leaves.push(mesh);
  }
  stack.forEach(sheet);

  const {x,z,turn,width:w,length:d,height:h}=journal;
  const volume=parts(x,base,z,turn);
  const cloth=solid(0xc8c4b8,.86,0);
  const cut=solid(0x9b8970,.97,0);
  for(const y of [.002,h-.002]) volume.box(cloth,0,y,0,w,.004,d,.0016);
  volume.box(cloth,-w*.5+.004,h*.5,0,.012,h-.002,d-.003,.005);
  volume.box(cut,.004,h*.5,0,w-.02,h-.008,d-.012,.001);
  for(let i=0;i<11;i++){
    const y=.004+(i+.5)*(h-.008)/11;
    volume.box(paper,.004,y,0,w-.019+.0007*cos(i*3),.00288,d-.011+.0006*sin(i*7));
  }
  for(const side of [-1,1]){
    volume.box(silk,-w*.5+.014,h*.5,side*(d*.5-.004),.012,h-.008,.003,.001);
  }
  volume.box(silk,.067,h*.54,d*.5+.01,.015,.001,.04);
  volume.box(brass,.067,h*.54,d*.5+.023,.015,.0014,.002);

  const jacket=solid(0xf3f1ed,.83,0);
  jacket.emissive.setRGB(.073,.068,.059);
  const refreshCover=()=>{
    const previous=jacket.map;
    const map=new T.Texture(cover);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=8;
    const ratio=(cover.naturalWidth/cover.naturalHeight)/(w/d);
    map.repeat.set(Math.min(1,1/ratio),Math.min(1,ratio));
    map.offset.set((1-map.repeat.x)/2,(1-map.repeat.y)/2);
    map.needsUpdate=true;
    jacket.map=jacket.emissiveMap=map;
    if(!previous)jacket.needsUpdate=true;
    previous?.dispose();
  };
  cover.addEventListener('load',refreshCover,{signal});
  if(cover.naturalWidth)refreshCover();
  const front=new T.PlaneGeometry(w-.001,d-.001,72,1);
  const p=front.attributes.position;
  for(let i=0;i<p.count;i++){
    const spine=p.getX(i)+w/2;
    p.setZ(i,.0006+.0016*(1-Math.exp(-((spine-.015)**2)/.000021)));
  }
  front.computeVertexNormals();
  volume.push(front,jacket,0,h,0,-PI/2);

  const binding=new T.Mesh(new T.BoxGeometry(w+.004,h+.003,d),new T.MeshBasicMaterial({visible:false}));
  binding.position.set(x-.001,base+(h+.003)/2,z);
  binding.rotation.y=turn;
  binding.userData.journal=true;
  desk.add(binding);
  leaves.push(binding);

  for(const [material,shapes] of batches){
    const merged=mergeGeometries(shapes);
    desk.add(new T.Mesh(merged,material));
  }
  return leaves;
}
