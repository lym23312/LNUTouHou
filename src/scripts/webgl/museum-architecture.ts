import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bath, bathDoor, partition, outsideDoor, main, studyFrame, upper, slab, galleryEdge, stairs, columns, opening, exitDoor, porchGate } from './museum-plan';
import { plaster, type LightAssets } from './museum-light';
import { hipRoofs } from './aya-roof';

const {PI,sin,cos}=Math;

export function architecture(scene:T.Scene,assets:LightAssets) {
  const plasterWall=plaster(assets,false);
  const brass=new T.MeshStandardMaterial({color:0xb28c55,roughness:.36,metalness:.71});
  const wrought=new T.MeshStandardMaterial({color:0x37312b,roughness:.59,metalness:.58});
  const paper=new T.MeshStandardMaterial({color:0xf4e3ba,roughness:.97,emissive:0xffdf94,emissiveIntensity:.15});
  const lantern=new T.MeshStandardMaterial({color:0xf9e8bb,emissive:0xffcb82,emissiveIntensity:.72,roughness:1});
  const glass=new T.MeshStandardMaterial({color:0xa3c4be,transparent:true,opacity:.056,depthWrite:false,
    roughness:.17,metalness:.73,envMapIntensity:1.4});
  const woods=[0x573828,0x886144,0xb48962,0xa67449,0x644230].map(color=>
    new T.MeshStandardMaterial({map:assets.wood,color,roughness:.56}));
  const [oak,chestnut,cedar,honey,dark]=woods;
  const batches=new Map<T.Material,T.Matrix4[]>();
  const mouldings=new Map<T.Material,T.BufferGeometry[]>();
  const obj=new T.Object3D();
  function box(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,
    angles:{pitch?:number,yaw?:number,roll?:number,radius?:number}={}) {
    obj.position.set(x,y,z);
    obj.rotation.set(angles.pitch??0,angles.yaw??0,angles.roll??0);
    if(angles.radius){
      obj.scale.setScalar(1);
      obj.updateMatrix();
      const geo=new RoundedBoxGeometry(w,h,d,1,angles.radius);
      geo.applyMatrix4(obj.matrix);
      if(!mouldings.has(mat))mouldings.set(mat,[]);
      mouldings.get(mat)!.push(geo);
    } else {
      obj.scale.set(w,h,d);
      obj.updateMatrix();
      if(!batches.has(mat))batches.set(mat,[]);
      batches.get(mat)!.push(obj.matrix.clone());
    }
  }
  const {north:N,south:S,west:W,east:E}=main;
  const edgeX=stairs.end;
  const s=studyFrame;
  const surfaces:T.Mesh[]=[];
  const transom=6.56;
  const lintel=3.01;

  function windows(l:number,r:number,z:number,h:number,n:number,isStudy:boolean) {
    const width=r-l,center=(r+l)/2, bay=width/n;
    const sill=.38, rail=.89;
    box(oak,center,.11,z,width,.46,.25);
    box(honey,center,sill,z,width+.04,.09,.36);
    box(oak,center,lintel,z,width,.24,.24);
    box(cedar,center,lintel-.126,z,width-.024,.026,.281);
    box(dark,center,h-.19,z,width-.036,.38,.38);
    for(let i=0;i<=n;i++) {
      const x=l+i*bay;
      const post=isStudy && (i===2||i===3) ? .072 : .165;
      box(i%2?dark:oak,x,h/2,z,post,h,post+.036);
      box(wrought,x,.17,z,post+.021,.32,post+.055);
      box(brass,x,.324,z,post+.024,.011,post+.058);
      if(i===n)continue;
      const mid=x+bay*.5;
      box(glass,mid,(sill+lintel)/2,z-.044,bay-.1,lintel-sill,.012);
      const shade=isStudy?(i===0 || i===4):(i===0||i===n-1);
      if(shade) {
        const a=mid+(i===0?.23:-.23);
        const w=bay*.86;
        box(paper,a,1.65,z+.124,w,2.48,.024);
        for (const side of [-1,1]) {
          box(chestnut,a+side*w*.5,1.64,z+.148,.063,2.54,.056);
          box(wrought,a+side*(w/2-.056),1.25,z+.164,.024,.172,.012);
        }
        for(let j=1;j<6;j++)box(honey,a+w*(j/6-.5),1.65,z+.156,.017,2.46,.03);
        for(let j=0;j<=9;j++)box(chestnut,a,.42+j*.273,z+.158,w,j%3?.018:.042,.031);
      }
      for(let j=0;j<12;j++) {
        const xo=x+(j+.5)*bay/12;
        box(chestnut,xo,3.35,z,.028,.445,.061);
      }
      box(honey,mid,3.35,z,bay,.019,.08);
      if(!isStudy) {
        box(oak,mid,upper,z,bay,.215,.29);
        box(glass,mid,(upper+h)/2,z-.08,bay,h-upper-.17,.01);
        box(chestnut,mid,6.53,z,bay,.124,.135);
        box(chestnut,mid,4.38,z,bay,.062,.15);
        for(let j=1;j<5;j++)box(honey,x+bay*j/5,7.02,z,.036,.92,.065);
      }
    }

    for(let i=0;i<9;i++)box(woods[1+(i%3)],center,-.122,z-.084-.174*i,width-.008,.127,.17);
    box(dark,center,-.208,z-.784,width-.014,.055,1.54);
    box(dark,center,-.34,z-1.51,width-.032,.33,.18);
    const end=isStudy?porchGate.west-.068:r;
    const spans=isStudy?n-1:n;
    box(dark,(l+end)/2,rail,z-1.42,end-l,.083,.11);
    box(honey,(l+end)/2,rail+.045,z-1.42,end-l-.018,.025,.118);
    box(chestnut,(l+end)/2,.21,z-1.42,end-l,.057,.075);
    if(isStudy){
      box(oak,end,.435,z-.156,.093,.982,.09);
      box(dark,end,rail,z-.753,.087,.083,1.20);
      box(honey,end,rail+.045,z-.753,.112,.025,1.19);
      box(chestnut,end,.21,z-.753,.072,.057,1.20);
      for(let j=0;j<6;j++)box(chestnut,end,.413,z-.338-j*.177,.044,.945,.041);
    }
    for(let i=0;i<=spans;i++) {
      const x=i===spans?end:l+i*bay;
      if(!isStudy || i===0 || i===spans || i===1) {
        box(oak,x,h/2-.21,z-1.4,.128,h-.02,.144);
        box(chestnut,x,h-.49,z-1.22,.168,.15,.69);
        box(dark,x,h-.63,z-1.38,.32,.16,.22);
      }
      if(i<spans) {
        const step=Math.min(end-x,bay)/4;
        for (let j=0;j<4;j++)box(chestnut,x+step*j,.41,z-1.42,.039,.94,.043);
      }
    }
    box(oak,center,h-.307,z-.78,width+.4,.139,1.82);
    for(let k=0;k<=n*7;k++)box(chestnut,l+k*bay/7,h-.435,z-.84,.064,.12,1.79);
  }
  windows(W,edgeX,N,main.height,6,false);
  windows(s.west,s.east,s.north,s.height,5,true);

  function ceiling(room:typeof main,count:number){
    const {north,south,east,west,height}=room;
    const w=east-west,d=south-north;
    for(let i=0;i<count;i++) {
      const x=west+w*(i+.5)/count;
      box(i%3===1?chestnut:dark,x,height+.056,0,w/count,.118,d+.5);
      box(oak,x-w/count/2,height-.013,0,.041,.035,d);
      if (i%7===0)box(oak,x-w/count/2,height-.127,0,.16,.25,d);
    }
    for(let j=0;j<=4;j++){
      const z=north+j*d/4;
      box(oak,(west+east)/2,height-.227,z,w,.345,.21);
      box(chestnut,(west+east)/2,height-.409,z,w-.018,.026,.23);
    }
  }
  ceiling(main,56);
  ceiling(s,35);
  hipRoofs(scene);
  for(let i=0;i<=6;i++){
    const z=N+(S-N)*i/6;
    if([0,3,5,6].includes(i))box(oak,E-.06,transom/2,z,.21,transom,.21);
    if(i!==3)box(oak,W+.02,main.height/2,z,.185,main.height,.164);
  }
  box(plasterWall,(W+E)/2,transom/2,S+.17,E-W+.48,transom,.34);
  box(plasterWall,E+.18,transom/2,0,.36,transom,S-N+.42);
  box(plasterWall,(edgeX+E)/2,main.height/2,N-.17,E-edgeX+.4,main.height,.34);
  for(const dir of [0,1]){
    const width=dir ? S-N : E-W;
    const lint=(mat:T.Material,x:number,y:number,w:number,h:number,d:number)=>{
      if(dir)box(mat,E,y,x,d,h,w);
      else box(mat,x,y,S,w,h,d);
    };
    const start=dir?N:W,mid=start+width/2;
    lint(oak,mid,6.56,width,dir ? .232 : .216,.32);
    lint(oak,mid,7.64,width,dir ? .548 : .53,.32);
    lint(glass,mid,7,width,.84,.02);
    for(let j=0;j<=(dir?59:60);j++)lint(j%6===0?oak:chestnut,start+width*j/60,7,j%6===0?.1:.024,.84,.1);
    lint(honey,mid,7.08,width,dir ? .054 : .046,.11);
    for(const y of [0,upper]){
      lint(oak,mid,y+.1,width,.2,.12);
      lint(chestnut,mid,y+.57,width,.085,.142);
      lint(oak,mid,y+3.07,width,.16,.18);
    }
  }
  box(oak,(edgeX+E)/2,upper,N, E-edgeX,.32,.25);
  for(let j=0;j<=6;j++)box(chestnut,edgeX+j*(E-edgeX)/6,main.height*.5,N,.104,main.height,.108);
  const front=N-.36, wing=E+.16-edgeX;
  box(dark,edgeX+wing/2,-.325,N-.173,wing,.647,.34);
  for(const x of [edgeX,edgeX+wing/2,E+.16]){
    box(oak,x,main.height/2,front,.173,main.height,.142);
  }
  for(const y of [.16,upper,main.height-.3]){
    box(oak,edgeX+wing/2,y,front,wing+.19,.222,.191);
    box(cedar,edgeX+wing/2,y-.115,front-.02,wing+.21,.029,.198);
  }
  for(const floor of [0,upper])for(const side of [1,3]){
    const x=edgeX+wing*side*.25, y=floor+1.82;
    box(dark,x,y,front-.045,1.962,1.675,.106);
    for(const end of [-1,1]){
      box(chestnut,x+end*.941,y,front-.103,.088,1.698,.084);
      box(oak,x,y+end*.812,front-.097,2.079,.088,.221);
    }
    for(let j=-11;j<=11;j++)box(chestnut,x+j*.076,y,front-.12,.037,1.56,.061);
    box(cedar,x,y-.143,front-.15,1.865,.052,.051);
    box(dark,x,y+1.038,front-.174,2.26,.064,.524,{pitch:-.33});
    box(wrought,x,y+.949,front-.408,2.29,.047,.068);
  }
  box(oak,W-.41,main.height/2,N+.055,.121,main.height,.146);
  box(chestnut,W-.194,main.height/2,N-.012,.4,main.height,.11);
  box(oak,W-.423,upper,(N+s.north)/2,.117,.2,s.north-N);
  box(oak,W-.423,main.height-.28,0,.117,.2,S-N);
  const jambHalf=.07;
  for(const [a,b] of [[N,exitDoor.north-jambHalf],[exitDoor.south+jambHalf,opening.north],[opening.south,S]]) {
    box(plasterWall,s.east,main.height/2,(a+b)/2,.42,main.height,b-a);
    box(oak,W+.03,.105,(a+b)/2,.089,.21,b-a);
  }
  box(oak,W+.014,upper,0,.16,.3,S-N);
  box(plasterWall,s.east,(opening.height+main.height)/2,0,.42,main.height-opening.height,opening.south-opening.north);
  box(oak,W-.18,opening.height+.012,0,.67,.205,5.14);
  box(cedar,W-.18,opening.height-.106,0,.696,.041,4.4);
  box(chestnut,W-.18,.012,0,.7,.03,4.44);
  for(const dir of [-1,1]){
    box(oak,W-.18,opening.height/2,dir*2.24,.68,opening.height,.187);
    for(let j=0;j<2;j++){
      const x=W+.13+j*.08,z=dir*(3.21+.23*j);
      box(paper,x,1.365,z,.057,2.68,1.89);
      box(chestnut,x+.043,.46,z,.055,.87,1.86);
      for(const side of [-1,1])box(dark,x+.06,1.35,z+side*.934,.073,2.7,.071);
      for(let i=0;i<6;i++)box(chestnut,x+.06,1.809,z+(i-2.5)*.31,.05,1.72,.022);
      for(let i=0;i<7;i++)box(dark,x+.06,.89+.295*i,z,.059,.033,1.86);
      box(wrought,x+.082,1.18,z-dir*.855,.043,.176,.06);
    }
  }
  box(oak,W+.066,6.54,0,.26,.23,S-N);

  const dz=(exitDoor.north+exitDoor.south)/2, doorWidth=exitDoor.south-exitDoor.north;
  const dh=exitDoor.height;
  const lintelBase=dh+.074;
  box(plasterWall,s.east,(lintelBase+main.height)/2,dz,.42,main.height-lintelBase,doorWidth+2*jambHalf);
  for(const side of [-1,1]){
    const jamb=dz+side*(doorWidth/2+jambHalf);
    box(dark,s.east,dh/2,jamb,.56,dh,2*jambHalf);
    box(honey,s.east,dh/2,jamb-side*.056,.568,dh,.015);
    box(wrought,s.east,.114,jamb+side*.008,.57,.226,.149);
    box(brass,s.east,.223,jamb+side*.008,.578,.011,.152);
  }
  box(oak,s.east,lintelBase,dz,.582,.148,doorWidth+.41);
  box(cedar,s.east,dh+.151,dz,.61,.043,doorWidth+.53);
  box(dark,s.east,dh+.46,dz,.469,.068,doorWidth+.28);
  box(paper,s.east,dh+.297,dz,.453,.283,doorWidth+.22);
  for(const face of [-1,1])for(let i=-6;i<=6;i++)for(const sign of [-1,1]){
    box(chestnut,s.east+(.245+sign*.006)*face,dh+.303,dz+i*.12,.014,.304,.015,{pitch:sign*.44});
  }
  box(honey,s.east,.003,dz,.526,.042,doorWidth);
  box(dark,s.east-.19,-.049,dz,.18,.065,doorWidth+.025);
  box(brass,s.east+.012,.024,dz,.014,.004,doorWidth);
  const lip=s.north-1.6;
  box(chestnut,(porchGate.west+s.east)/2,-.12,lip+.02,s.east-porchGate.west,.127,.04);
  box(oak,(porchGate.east+s.east)/2,-.122,(lip+exitDoor.north)/2,s.east-porchGate.east,.127,lip-exitDoor.north);
  const end=s.north-.22;
  const landing=new T.Shape();
  landing.moveTo(porchGate.west,-end);
  landing.lineTo(porchGate.east,-end);
  landing.lineTo(porchGate.east,-exitDoor.south);
  landing.lineTo(W,-exitDoor.south);
  landing.lineTo(W,-exitDoor.north);
  landing.lineTo(porchGate.east,-exitDoor.north);
  landing.lineTo(porchGate.east,-lip);
  landing.lineTo(porchGate.west,-lip);
  landing.closePath();
  const deck=new T.Mesh(new T.ShapeGeometry(landing).rotateX(-PI/2),new T.MeshBasicMaterial({visible:false}));
  deck.position.y=-.0585;
  scene.add(deck);
  surfaces.push(deck);
  for(const [x,z] of [[porchGate.west-.224,lip-.042],[W+.157,N-1.638]]){
    box(oak,x,2.675,z+.134,.093,.092,.484);
    box(chestnut,x,2.66,z+.193,.415,.072,.083);
    box(wrought,x,2.539,z,.018,.238,.018);
    box(lantern,x,2.186,z,.266,.426,.266);
    for(const side of [-1,1]){
      box(dark,x,2.186+side*.222,z,.321,.05,.321);
      box(honey,x,2.186+side*.151,z,.284,.017,.284);
      for(const face of [-1,1])box(oak,x+.13*side,2.186,z+.13*face,.026,.433,.026);
    }
    box(wrought,x,2.462,z,.391,.058,.391);
    box(brass,x,1.926,z,.069,.043,.069);
  }
  const {west:L,east:R,north:A,south:B,height:H}=bath;
  const bathEnd=R-.17, bathWidth=bathEnd-L, bathMid=(L+bathEnd)/2;
  for(const [a,b] of [[s.north,bathDoor.north],[bathDoor.south,B]]){
    box(plasterWall,bathEnd,s.height/2,(a+b)/2,.34,s.height,b-a);
    for(const y of [.13,.6]) box(oak,R,y,(a+b)/2,.126,.145,b-a-.016);
  }
  for(const y of [3.1,3.61]) box(oak,R,y,(s.north+B)/2,.126,.145,B-s.north);
  box(plasterWall,bathEnd,(s.height+bathDoor.height)/2,(bathDoor.north+bathDoor.south)/2,
    .34,s.height-bathDoor.height,bathDoor.south-bathDoor.north);
  for(const z of [bathDoor.north,bathDoor.south]) box(oak,R-.16,1.25,z,.49,2.5,.13);
  box(dark,R-.16,bathDoor.height,3.53,.52,.18,2.26);
  box(cedar,R-.16,.01,3.53,.50,.022,2.16);
  box(plasterWall,L-.14,H/2,1.3,.28,H,B-A+.3);
  box(plasterWall,bathMid,H/2,B+.14,bathWidth,H,.28);
  box(oak,bathMid,H+.095,1.30,bathWidth,.19,B-A+.6);
  const plank=bathWidth/32;
  for(let j=0;j<32;j++)box(j%3?chestnut:dark,L+(j+.5)*plank,H-.045,1.28,plank-.006,.087,B-A+.65);
  for(const z of [A,-.78,partition.z,3.82,B])box(oak,bathMid,H-.193,z,bathWidth,.248,.142);
  box(plasterWall,bathMid,2.976,partition.z,bathWidth,.968,.21);
  for(const [left,right] of [[L,partition.west],[partition.east,bathEnd]]){
    box(plasterWall,(left+right)*.5,1.25,partition.z,right-left,2.5,.21);
    box(oak,(left+right)*.5,.118,partition.z,right-left,.22,.256);
  }
  for(const x of [partition.west,partition.east])box(chestnut,x,1.25,partition.z,.118,2.5,.3);
  box(oak,bathMid,2.485,partition.z,bathWidth+.036,.152,.29);
  box(cedar,(partition.west+partition.east)/2,.012,partition.z,partition.east-partition.west,.03,.36);
  box(oak,-18,1.38,-.61,2,.2+2.56,.083);
  box(chestnut,-18,1.38,2.01,2,2.76,.11);
  for(let j=0;j<18;j++)box(honey,-18.95+j*.104,1.38,2.078,.065,2.735,.034);
  box(oak,-19.01,2.55,.7,.094,.52,2.66);
  box(chestnut,-19.072,1.13,1.07,.046,2.26,1.88);
  for(let i=0;i<17;i++)box(honey,-19.105,1.13,.182+i*.109,.036,2.19,.049);
  box(wrought,-19.131,1.18,.225,.018,.25,.032);
  for(const [left,right] of [[L,outsideDoor.west],[outsideDoor.east,bathEnd]]) {
    const mid=(left+right)/2,w=right-left;
    box(chestnut,mid,.427,A,w,.854,.167);
    box(cedar,mid,.876,A,w-.028,.074,.282);
    box(glass,mid,1.756,A,w,1.75,.02);
    for(let i=0;i<4;i++)box(chestnut,left+i*w/4,1.765,A,.047,1.83,.09);
  }
  box(dark,bathMid,2.56,A,bathWidth,.19,.28);
  box(paper,bathMid,2.945,A,bathWidth,.59,.044);
  for(let i=0;i<=52;i++)box(oak,L+i*bathWidth/52,2.943,A,.021,.597,.072);
  for(const x of [L+.065,outsideDoor.west,outsideDoor.east,bathEnd-.08])box(oak,x,H/2,A,.17,H,.242);
  box(honey,-21,.008,A,2.67,.02,.29);
  box(dark,bathMid,H-.1,A-.54,bathWidth+.15,.22,1.31);
  for(let i=0;i<=19;i++)box(oak,L+i*bathWidth/19,H-.25,A-.59,.085,.132,1.32);
  box(dark,bathMid,H-.26,A-.98,bathWidth+.16,.157,.132);
  const slate=new T.MeshStandardMaterial({map:assets.wall[0],roughness:.58,color:0x686e67});
  for (let j=0;j<7;j++)for(let i=0;i<14;i++){
    box(slate,L+.3+i*.60,.004,A+.32+j*.645,.595,.024,.64);
  }
  box(chestnut,-21,.038,partition.z,1.73,.068,.243);
  for(let j=0;j<26;j++)box(cedar,-23.52,.038,-2.637+j*.147,.78,.042,.122);
  box(cedar,-19.91,.04,4.424,2.52,.044,.61);
  for(let i=0;i<28;i++)box(chestnut,-21.17+i*.093,.063,4.424,.012,.005,.60);

  const studyMid=(s.west+s.east)/2,studyWidth=s.east-s.west;
  box(plasterWall,studyMid,s.height/2,s.south+.17,studyWidth,s.height,.34);
  for(const y of [.13,.6,3.1,3.61]){
    box(oak,studyMid,y,s.south,studyWidth,.145,.126);
    box(oak,W-.45,y,-3.93,.095,.115,3.37);
  }
  for(let k=0;k<=4;k++){
    const u=-5.53+k*2.76;
    if(k%2===0)box(chestnut,-11.2+u,s.height/2,s.south,.153,s.height,.184);
    if(k!==2 && k!==3)box(chestnut,s.west,s.height/2,u,.184,s.height,.153);
  }

  function loft(x0:number,x1:number,z0:number,z1:number) {
    const w=x1-x0,d=z1-z0;
    const floor=new T.Mesh(new T.BoxGeometry(w,slab,d),oak);
    floor.position.set((x0+x1)/2,upper-slab/2,(z0+z1)/2);
    scene.add(floor);
    surfaces.push(floor);
    const count=Math.ceil(d/.216);
    for(let i=0;i<count;i++)box(woods[1+(i*7+Math.floor(i/3))%3],(x0+x1)/2,upper+.009,z0+(i+.5)*d/count,w,.022,d/count-.004);
    for(let j=0;j<Math.ceil(w/.95);j++) box(chestnut,x0+.065+j*.95,upper-slab-.059,(z0+z1)/2,.105,.125,d-.024);
  }
  loft(edgeX,E,N,galleryEdge);
  loft(W,E,galleryEdge,S);
  for(const {x,z,radius} of columns){
    box(oak,x,upper*.5,z,radius*1.62,upper,radius*1.62,{radius:.008});
    box(wrought,x,.205,z,.32,.41,.32);
    box(brass,x,.393,z,.33,.018,.33);
    box(oak,x,upper-.51,z,.48,.18,.48);
    box(chestnut,x,upper-.399,z,.62,.12,.62);
  }
  function balustrade(x:number,y:number,z:number,length:number,slope=0,flip=false){
    const angle=Math.atan(slope);
    const bar=(mat:T.Material,u:number,dy:number,w:number,h:number,d:number)=>{
      if(flip)box(mat,x,y+dy,z+u,d,h,w);
      else box(mat,x+u,y+dy+slope*u,z,w/Math.cos(angle),h,d,{roll:angle});
    };
    const count=Math.ceil(length/1.58);
    const span=length/count;
    bar(dark,length/2,.128,length,.104,.106);
    bar(chestnut,length/2,.90,length,.058,.084);
    bar(cedar,length/2,1.04,length-.016,.062,.144);
    bar(oak,length/2,1.09,length,.061,.152);
    for(let j=0;j<=count*6;j++){
      if(flip && z===stairs.south && j===count*6)continue;
      const u=j*span/6;
      const post=j%6===0;
      const a=post?.102:.032;
      box(post?oak:chestnut,flip?x:x+u,y+.556+u*slope,flip?z+u:z,a,post?1.16:.978,a);
      if(post)box(brass,flip?x:x+u,y+1.14+u*slope,flip?z+u:z,.114,.025,.114);
    }
  }
  balustrade(W,upper,galleryEdge+.08,edgeX-W);
  for(const [a,b] of [[N,stairs.north],[stairs.south,galleryEdge+.08]])balustrade(edgeX+.07,upper,a,b-a,0,true);
  box(dark,(W+edgeX)/2,upper-.146,galleryEdge,edgeX-W,.36,.104);
  box(honey,(W+edgeX)/2,upper-.086,galleryEdge-.056,edgeX-W,.028,.014);
  box(dark,edgeX,upper-.146,(N+galleryEdge)/2,.11,.376,galleryEdge-N-.022);
  box(honey,edgeX-.056,upper-.086,(N+galleryEdge)/2,.014,.028,galleryEdge-N-.034);

  const span=stairs.end-stairs.start, depth=stairs.south-stairs.north;
  const tread=span/stairs.steps, rise=upper/stairs.steps, grade=upper/span;
  const incline=Math.atan(grade), mid=(stairs.end+stairs.start)/2, center=(stairs.north+stairs.south)/2;
  const run=Math.hypot(upper,span);
  box(dark,mid,upper/2-.2,center,run,.27,depth-.23,{roll:incline});
  for(const z of [stairs.north+.078,stairs.south-.078]){
    balustrade(stairs.start,.045,z,span,grade);
    box(oak,mid,upper/2-.057,z,run,.28,.167,{roll:incline});
    box(cedar,mid,upper/2-.135,z,run,.026,.182,{roll:incline});
  }
  for(let i=0;i<stairs.steps;i++){
    const x=stairs.start+(i+.5)*tread,y=(i+1)*rise;
    box(chestnut,x,(y-.023)/2,center,tread,y-.023,depth-.17);
    box(cedar,x-.01,y-.021,center,tread+.024,.042,depth-.126,{radius:.005});
    if (i>=3 && i%2===1) {
      const cols=Math.floor((y-.52)/.357), cx=x-tread/2, cz=stairs.south-.05;
      if (!cols)continue;
      box(oak,cx,cols*.1785,center,tread*2-.012,cols*.357,depth-.15);
      for(let j=0;j<cols;j++){
        const h=.18+j*.357;
        box((i+j)%4?chestnut:honey,cx,h,cz,tread*2-.021,.331,.037);
        box(wrought,cx,h,cz+.027,.138,.045,.014);
        box(brass,cx,h,cz+.044,.095,.015,.026);
        for (const e of [-1,1])box(wrought,cx+e*(tread-.052),h+.124,cz+.021,.051,.044,.012);
      }
    }
  }
  const slope=new T.Mesh(new T.PlaneGeometry(run,depth),new T.MeshBasicMaterial({visible:false,side:T.DoubleSide}));
  slope.rotation.order='ZXY';
  slope.rotation.set(-PI/2,0,incline);
  slope.position.set(mid,upper/2,center);
  scene.add(slope);
  surfaces.push(slope);
  slope.userData.stair=true;

  function shade(x:number,y:number,z:number,drop:number,r:number) {
    box(wrought,x,y+drop*.5,z,.015,drop,.015);
    const points=[];
    for(let j=0;j<=36;j++) {
      const a=PI*(.065+.87*j/36);
      points.push(new T.Vector2(r*(sin(a)**.65)*(1-.037*(j%2)),r*cos(a)*.84));
    }
    const shell=new T.Mesh(new T.LatheGeometry(points.reverse(),48),lantern);
    shell.position.set(x,y,z);
    scene.add(shell);
    for(const side of [-1,1])box(wrought,x,y+side*.817*r,z,r*.74,r*.095,r*.74);
  }
  shade(2.2,4.73,.21,main.height-4.73,.64);
  shade(3.6,5.36,.62,main.height-5.36,.405);
  shade(.54,5.77,-.28,main.height-5.77,.34);
  shade(-9.66,2.66,0,s.height-2.66,.354);
  shade(10.71,6.52,5.85,main.height-6.52,.284);

  shade(-20.68,2.82,3.39,H-2.82,.246);
  shade(-23.1,2.89,-.71,H-2.89,.205);
  for(const [x,y,z,intensity] of [[-9.66,2.37,0,3.9],[-20.68,2.62,3.39,4.35],[-23.1,2.6,-.71,3.3]]){
    const light=new T.PointLight(0xffe1b8,intensity,5.4,2);
    light.position.set(x,y,z);
    scene.add(light);
  }
  for(let i=0;i<43;i++)box(i%3?honey:cedar,-11.2,2.86-i*.012,s.north-.12,4.5,.010,.014);
  box(dark,-11.2,2.337,-5.73,4.55,.033,.043);
  for(const x of [-13.08,-9.32]){
    box(oak,x,2.602,-5.694,.013,.56,.016);
    box(oak,x+.03,2.23,-5.686,.005,.84,.005);
    box(wrought,x+.03,1.8,-5.686,.022,.047,.022);
  }
  const bell=new T.Group();
  bell.position.set(-9.63,2.365,-5.83);
  const enamel=new T.MeshStandardMaterial({color:0x305c59,roughness:.42,metalness:.54,side:T.DoubleSide});
  const cap=new T.Mesh(new T.SphereGeometry(.096,24,14,0,2*PI,0,PI*.67),enamel);
  cap.position.y=-.32;
  const thread=new T.Mesh(new T.CylinderGeometry(.0028,.0028,.57,8),wrought);
  thread.position.y=-.285;
  const tag=new T.Mesh(new T.BoxGeometry(.069,.235,.004),new T.MeshStandardMaterial({color:0xa54430,roughness:.83}));
  tag.position.y=-.675;
  bell.add(cap,thread,tag);
  scene.add(bell);

  const cube = new T.BoxGeometry();
  for(const [mat,matrices] of batches) {
    const batch=new T.InstancedMesh(cube,mat,matrices.length);
    matrices.forEach((matrix,i)=>batch.setMatrixAt(i,matrix));
    scene.add(batch);
  }
  for(const [mat,parts] of mouldings)scene.add(new T.Mesh(mergeGeometries(parts),mat));
  return {plasterWall, surfaces, bell};
}
