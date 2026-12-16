import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { upper, slab } from './museum-plan';

type Vec = [number,number,number];
const {PI,sin,cos,pow}=Math;
const tau=2*PI;

export function joinery(scene:T.Scene) {
  let seed=7111;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function texture(pattern:(u:number,v:number)=>number,alpha=false) {
    const size=256, data=new Uint8Array(size*size*4);
    for(let j=0,k=0;j<size;j++)for(let i=0;i<size;i++,k+=4) {
      const value=Math.floor(255*T.MathUtils.clamp(pattern((i+.5)/size,(j+.5)/size),0,1));
      data[k]=data[k+1]=data[k+2]=alpha?255:value;
      data[k+3]=alpha?value:255;
    }
    const t=new T.DataTexture(data,size,size);
    t.generateMipmaps=true;
    t.magFilter=T.LinearFilter;
    t.minFilter=T.LinearMipmapLinearFilter;
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.anisotropy=4;
    t.needsUpdate=true;
    return t;
  }
  const grain=texture((u,v)=>{
    const a=v*tau+.053*cos(tau*u)+.062*sin(8*v*tau+2*u*tau);
    return .8+.07*sin(a*15)+.056*cos(a*41)+.05*sin(a*28)+.09*random();
  });
  const weave=texture((u,v)=>.7+.14*sin(71*tau*u)*cos(79*tau*v)+.18*random());
  const contact=texture((u,v)=>.64*pow(Math.max(0,1-(2*u-1)**4-(2*v-1)**4),2),true);
  const standard=(options:T.MeshStandardMaterialParameters)=>
    new T.MeshStandardMaterial({vertexColors:true,...options});
  const wood=standard({map:grain,roughness:.52});
  const dry=standard({roughness:.83});
  const textile=standard({roughness:.96,map:weave,side:T.DoubleSide});
  const porcelain=standard({roughness:.23,side:T.DoubleSide});
  const metal=standard({roughness:.33,metalness:.65,side:T.DoubleSide});
  const glow=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,color:new T.Color(2.3,1.65,1.08)});
  const shadows=new T.MeshBasicMaterial({map:contact,vertexColors:true,transparent:true,depthWrite:false});
  const hinoki=0xcd985f, maple=0xb77947, walnut=0x714128, dark=0x402519, brass=0xdbad64;
  const iron=0x2c2c2a, copper=0xc47442, white=0xede8d9, indigo=0x244468, jade=0x7ca7a1, red=0xac3323;
  const forms=new Map<T.Material,T.BufferGeometry[]>();
  const matrix=new T.Matrix4(), obj=new T.Object3D(), pigment=new T.Color();
  function at(x:number,y:number,z:number,rotation:number,draw:()=>void){
    const original=matrix.clone();
    matrix.multiply(new T.Matrix4().makeRotationY(rotation).setPosition(x,y,z));
    draw();
    matrix.copy(original);
  }
  function put(shape:T.BufferGeometry,mat:T.Material,tint:number,x=0,y=0,z=0,rx=0,rz=0){
    obj.position.set(x,y,z);
    obj.rotation.set(rx,0,rz);
    obj.updateMatrix();
    shape.applyMatrix4(obj.matrix.premultiply(matrix));
    const n=shape.attributes.position.count;
    const colour=new Float32Array(n*3);
    pigment.setHex(tint);
    for(let i=0;i<n;i++)pigment.toArray(colour,i*3);
    shape.setAttribute('color',new T.BufferAttribute(colour,3));
    if(!shape.index)shape.setIndex(Array.from({length:n},(_,i)=>i));
    if(!forms.has(mat))forms.set(mat,[]);
    forms.get(mat)!.push(shape);
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,m:T.Material=wood,r=0){
    put(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),m,c,x,y,z);
  }
  function oval(x:number,y:number,z:number,w:number,h:number,d:number,c:number,m:T.Material=dry,roll=0){
    put(new T.SphereGeometry(1,10,7).scale(w,h,d),m,c,x,y,z,0,roll);
  }
  function post(x:number,y:number,z:number,r:number,h:number,c:number,m:T.Material=metal,axis:'x'|'y'|'z'='y',segments=12){
    put(new T.CylinderGeometry(r,r,h,segments),m,c,x,y,z,axis==='z'?PI/2:0,axis==='x'?PI/2:0);
  }
  function loop(x:number,y:number,z:number,r:number,width:number,c:number,m:T.Material=metal,n=r>.12?22:14){
    put(new T.TorusGeometry(r,width,3,n),m,c,x,y,z,PI/2);
  }
  function arc(points:Vec[],radius:number,c:number,m:T.Material=metal){
    const line=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    put(new T.TubeGeometry(line,points.length*3,radius,6),m,c);
  }
  function form(profile:number[][],c:number,m:T.Material=porcelain,n=20){
    put(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),n),m,c);
  }
  function ao(x:number,y:number,z:number,w:number,d:number){
    put(new T.PlaneGeometry(w,d),shadows,0x21130d,x,y+.0015,z,-PI/2);
  }

  function finish(){
    for(const [mat,components] of forms) {
      const g=mergeGeometries(components);
      scene.add(new T.Mesh(g,mat));
      for(const part of components)part.dispose();
    }
    forms.clear();
  }
  return {at,put,box,oval,post,loop,arc,form,ao,finish,random,texture,standard,
    wood,dry,textile,porcelain,metal,glow,hinoki,maple,walnut,dark,brass,iron,copper,white,indigo,jade,red};
}

export function kitchen(scene:T.Scene) {
  const {at,put,box,oval,post,loop,arc,form,ao,finish,random,
    wood,dry,textile,porcelain,metal,glow,hinoki,maple,walnut,dark,brass,iron,copper,white,indigo,jade,red}=joinery(scene);

  function saucer(x:number,y:number,z:number,r:number,c:number) {
    ao(x,y,z,r*2.3,r*2.3);
    at(x,y,z,0,()=>{
      form([[0,0],[r*.64,.002],[r,.028],[r,.034],[r*.84,.023],[r*.52,.015],[0,.014]],c);
      loop(0,.031,0,.94*r,.0022,c===white?indigo:brass,porcelain);
    });
  }
  function bowl(x:number,y:number,z:number,r:number,c:number,stacked=false) {
    at(x,y,z,0,()=>{
      form(stacked ? [[0,0],[.48*r,.003],[r,.08],[.87*r,.069],[0,.015]] :
        [[0,0],[.48*r,0],[.49*r,.009],[.72*r,.025],[.97*r,.068],[r,.083],[r-.007,.084],[.91*r,.064],[.59*r,.026],[0,.017]],c,porcelain,stacked?12:20);
      loop(0,.078,0,r,.0029,c===white?indigo:brass,porcelain,stacked?12:20);
      if(!stacked&&c===white)loop(0,.068,0,.97*r,.002,indigo,porcelain);
    });
  }
  function cup(x:number,y:number,z:number,c:number){
    at(x,y,z,0,()=>{
      ao(0,0,0,.121,.121);
      form([[0,0],[.026,0],[.028,.012],[.037,.02],[.043,.088],[.04,.091],[.035,.039],[0,.037]],c);
      loop(0,.083,0,.043,.002,indigo,porcelain);
      post(0,.069,0,.038,.002,0x713f1b,porcelain);
    });
  }
  function jar(x:number,y:number,z:number,r:number,h:number,c:number) {
    at(x,y,z,0,()=>{
      ao(0,0,0,r*2.5,r*2.5);
      form([[0,0],[r*.86,0],[r,.12*h],[r,.72*h],[.75*r,.86*h],[.75*r,.9*h],[0,.9*h]],c,porcelain,14);
      post(0,.93*h,0,.81*r,.14*h,maple,wood);
      loop(0,.84*h,0,.831*r,.004,brass);
      post(0,1.027*h,0,.018,.018,dark,wood);
    });
  }
  function bottle(x:number,y:number,z:number,h:number,c:number){
    at(x,y,z,0,()=>{
      form([[0,0],[.043,0],[.05,.016],[.05,h*.62],[.021,h*.78],[.021,h*.95],[.024,h],[0,h]],c,porcelain,14);
      post(0,h*.42,0,.0504,.091,white,dry);
      post(0,h+.008,0,.022,.023,red,porcelain);
    });
  }

  function cabinet(x:number,w:number,drawers:boolean,top=.83){
    box(x,(top+.01)/2,0,w-.006,top-.01,.698,dark);
    const count=drawers?3:1,h=.734/count;
    for(let i=0;i<count;i++){
      const y=.092+(i+.5)*h;
      box(x,y,-.356,w-.019,h-.012,.036,walnut);
      box(x,y,-.38,w-.087,h-.07,.017,drawers?maple:0x945936);
      if(!drawers) {
        for(let j=-4;j<=4;j++)box(x+j*w*.086,y,-.393,.021,h-.081,.019,walnut);
      }
      const pull=y+h*.28;
      post(x,pull,-.421,.009,.18,brass,metal,'x',8);
      for(const end of [-1,1])post(x+end*.082,pull,-.4,.009,.052,brass,metal,'z',8);
    }
  }
  function tile(w:number,rows:number) {
    const n=Math.round(w/.177),a=w/n;
    const shades=[0x42665e,0x456b64,0x3a635e,0x476e62,0x365952,0x52766b];
    box(0,.88+rows*a/2,.383,w,rows*a,.037,0x243831,dry);
    for(let i=0;i<n;i++)for(let j=0;j<rows;j++){
      box((i+.5)*a-w/2,.88+(j+.5)*a,.363,a-.004,a-.004,.012,shades[Math.floor(random()*6)],porcelain);
    }
    box(0,.899+rows*a,.37,w,.038,.052,walnut);
  }

  const counter=.88;
  at(8.745,0,7.504,0,()=>{
    const width=6.34;
    tile(width,7);
    const sink=-.95;
    for(let i=0;i<8;i++){
      const x=(i-3.5)*width/8;
      cabinet(x,width/8,i===0||i===4||i===6,Math.abs(x-sink)<.485+width/16 ? .812 : .83);
    }
    box(0,.056,0,width,.108,.745,dark);
    const granite=0xb0aaa0;
    box(-2.305,.855,0,1.73,.05,.82,granite,dry,.007);
    box(1.35,.855,0,3.64,.05,.82,granite,dry,.007);
    for(const side of [-1,1])box(sink,.855,side*.33,.97,.05,.16,granite,dry);
    at(sink,counter,0,0,()=>{
      box(0,-.053,0,.97,.006,.51,0x586868,metal);
      post(-.2,-.049,0,.053,.004,iron);
      for(const side of [-1,1]){
        box(side*.479,-.024,0,.014,.061,.486,0x939892,metal);
        box(0,-.024,side*.25,.976,.061,.014,0x939892,metal);
      }
      post(0,.028,.305,.041,.054,brass);
      arc([[0,.02,.305],[0,.285,.305],[0,.373,.24],[0,.38,.082],[0,.32,.034]],.017,brass);
      post(0,.304,.034,.023,.042,brass);
      for(const side of [-1,1]) {
        post(side*.122,.036,.307,.023,.072,brass);
        post(side*.122,.074,.307,.009,.091,white,porcelain,'x');
      }
      for(let k=0;k<5;k++)saucer(-.31,-.05+k*.019,-.042,.122,white);
    });

    post(-1.56,1.585,.221,.015,2.86,brass,metal,'x');
    for(const x of [-2.925,-.21])post(x,1.585,.279,.025,.176,brass,metal,'z');
    for(let i=0;i<4;i++) {
      const x=-2.213+.145*i;
      put(new T.TorusGeometry(.03,.005,4,14),metal,brass,x,1.569,.201);
      post(x,1.419,.19,.011,.268,i%2?iron:maple);
      oval(x,1.258,.19,.046,.063,.024,i===2?copper:iron,metal);
    }
    const cloth=new T.PlaneGeometry(.32,.426,14,7);
    const p=cloth.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i);
      p.setXYZ(i,x,p.getY(i)+.012*cos(28*x),.019*sin(58*x));
    }
    cloth.computeVertexNormals();
    put(cloth,textile,0x4a6078,-.446,1.367,.18);
    for(const y of [1.185,1.199])box(-.446,y,.16,.306,.004,.005,white,textile);

    for(let j=0;j<2;j++){
      const y=1.81+j*.44;
      box(-1.48,y,.172,3.078,.056,.36,walnut);
      box(-1.48,y-.007,-.012,3.082,.033,.012,hinoki);
      for(const x of [-2.872,-.23]){
        box(x,y-.104,.32,.043,.23,.068,dark);
        box(x,y-.052,.181,.056,.06,.341,dark);
      }
      for(let i=0;i<6;i++)jar(-2.808+i*.233,y+.028,.159,.072+i%3*.008,.203+((i+2*j)%3)*.048,[jade,0x964937,white,indigo,0xdca456,0xbdc7a3][(i+j)%6]);
      for(let k=0;k<3;k++)for(let i=0;i<=2+k;i++)
        bowl(-1.28+k*.397,y+.029+.039*i,.137,.104,[white,indigo,jade][k],i<k+2);
    }
    box(-2.735,1.051,.105,.465,.342,.41,hinoki,wood,.014);
    for(let i=0;i<3;i++){
      box(-2.735,.945+.106*i,-.106,.424,.092,.027,maple);
      box(-2.735,.945+.106*i,-.132,.128,.024,.029,brass,metal);
    }
    for(let i=0;i<5;i++)bottle(-2.327+i*.136,.88,.135,.228+random()*.15,[0x354a31,0x935735,0x403731][i%3]);

    box(1.18,.917,-.01,1.283,.073,.594,iron,metal,.021);
    for(const x of [.892,1.463]) {
      post(x,.965,-.015,.221,.023,iron);
      loop(x,.986,-.015,.174,.008,0x86634a);
      post(x,.918,-.322,.027,.038,brass,metal,'z');
    }
    at(.892,.994,-.015,0,()=>{
      form([[0,0],[.103,0],[.141,.065],[.137,.121],[.115,.167],[.08,.183],[0,.183]],copper,metal);
      post(0,.19,0,.084,.014,brass);
      post(0,.209,0,.023,.025,iron);
      arc([[-.126,.114,0],[-.138,.253,0],[0,.327,0],[.138,.253,0],[.126,.114,0]],.013,iron);
      arc([[-.111,.06,-.044],[-.175,.101,-.055],[-.22,.183,-.069]],.028,copper);
    });
    at(1.463,.994,-.015,0,()=>{
      form([[0,0],[.167,.002],[.19,.05],[.191,.179],[0,.179]],iron,metal);
      form([[0,.181],[.191,.181],[.201,.19],[.146,.212],[.044,.225],[0,.225]],0x883125,porcelain);
      post(0,.239,0,.044,.032,iron);
      for(const s of [-1,1])box(.22*s,.146,0,.079,.032,.115,iron,metal,.012);
    });
    box(1.18,2.69,.196,.707,1.12,.288,0x42382e,metal);
    put(new T.CylinderGeometry(.364,.752,.404,4,1,false,PI/4).scale(1.495,1,.703),metal,0x4b4439,1.18,1.964,.027);
    box(1.18,1.755,.025,1.621,.067,.774,copper,metal,.009);
    box(1.18,1.72,.025,1.574,.018,.706,iron,metal);
    for (let i=0;i<3;i++)post(.8+.38*i,1.708,-.203,.059,.013,white,glow);
    for(let i=0;i<3;i++)jar(2.162+i*.254,.88,.12,.1,.301-i*.026,[brass,jade,white][i]);
  });

  at(5.03,0,7.5,0,()=>{
    box(0,.07,0,.831,.14,.645,iron);
    box(0,.99,.045,.982,1.822,.717,0x8aaf9d,porcelain,.062);
    for(const [y,h] of [[.676,1.142],[1.58,.596]]){
      box(0,y,-.302,.958,h+.017,.092,0x384640,dry,.025);
      box(0,y,-.344,.974,h,.107,0xb9d0ba,porcelain,.048);
      box(.277,y+.096,-.416,.246,.032,.044,brass,metal,.011);
      for(const x of [-.46,.46])box(x,y-h*.3,-.367,.05,.103,.049,0x889e85,metal,.012);
    }
    for(let i=0;i<3;i++) {
      const x=-.193+.11*i,y=1.55+.085*sin(i*4);
      oval(x,y,-.406,.027,.05,.013,[red,0xe39435,0x637639][i],porcelain,.5-i*.58);
      put(new T.CylinderGeometry(.002,.002,.081,5),metal,brass,x,y,-.418,0,.5-i*.58);
    }
    for(let i=0;i<2;i++) {
      const x=.44*i-.22;
      drumStack(x,1.914,.012,.186,.155);
    }
  });
  function drumStack(x:number,y:number,z:number,r:number,h:number){
    post(x,y+h/2,z,r,h,hinoki,wood);
    for(let j=0;j<3;j++)loop(x,y+.012+j*(h-.024)/2,z,r,.0055,walnut,wood);
    box(x,y+h+.017,z,.093,.023,.026,walnut);
  }

  at(11.522,0,5.833,PI/2,()=>{
    const w=2.396;
    for(let i=-1;i<=1;i++)cabinet(i*w/3,w/3,i===-1);
    box(0,.855,0,w,.05,.816,hinoki,wood,.009);
    box(0,1.721,.327,w-.036,1.69,.047,dark);
    for(const x of [-1.152,0,1.152])box(x,1.721,.1,.07,1.71,.445,maple);
    for(const y of [1.323,1.728,2.146,2.569])box(0,y,.108,w,.047,.479,walnut);
    for(let i=0;i<3;i++) {
      const y=1.347+i*.41;
      for(let j=0;j<4;j++)for(let k=0;k<4;k++){
        const x=-.947+.25*j;
        bowl(x,y+k*.038,.03,.096,i%2===0?white:jade,k<3);
      }
      for(let j=0;j<3;j++)jar(.24+j*.318,y,.064,.114,.297,[0xe7d5ae,0x88603a,0x8fb0af][(j+i)%3]);
    }
    for(let i=0;i<4;i++)saucer(.471,.88+i*.023,-.135,.171,white);
    drumStack(-.397,.88,-.113,.181,.197);
    for(let i=0;i<3;i++)bottle(-1.01+i*.131,.88,-.083,.32-i*.028,[0x523125,0x465845,white][i]);
  });

  const table=.882;
  at(7.05,0,5.38,0,()=>{
    box(0,.821,0,3.30,.12,.94,hinoki,wood,.021);
    box(0,.749,.001,3.184,.063,.799,walnut);
    for(const s of [-1,1]){
      box(s*1.415,.39,.091,.142,.765,.613,maple);
      box(s*1.415,.059,.074,.219,.113,.724,walnut);
    }
    box(0,.212,.235,2.801,.104,.111,walnut);
    for(const x of [-.94,.08,1.09])at(x,0,-.601,.055*x,()=>{
      ao(0,0,0,.46,.436);
      for(const i of [-1,1])for(const j of [-1,1]) {
        put(new T.CylinderGeometry(.022,.019,.543,8),wood,walnut,.128*i,.271,.128*j,-.12*j,.12*i);
      }
      loop(0,.184,0,.194,.012,brass);
      post(0,.543,0,.19,.054,maple,wood);
      post(0,.59,0,.197,.063,x>0?indigo:0x7c3731,textile);
      loop(0,.603,0,.195,.005,hinoki,textile);
    });

    for(const [i,x] of [-1.037,.03].entries())at(x,table,-.087,i?.039:-.07,()=>{
      box(0,.004,0,.851,.009,.619,i?0x8a523e:indigo,textile);
      for(const edge of [-1,1])box(.393*edge,.010,0,.016,.001,.608,white,textile);
      box(0,.021,0,.632,.024,.48,0x431c16,wood,.011);
      for(const side of [-1,1]) {
        box(side*.31,.037,0,.01,.026,.473,0x9a3931);
        box(0,.037,side*.236,.61,.026,.012,0x9a3931);
      }
      saucer(-.127,.034,.067,.111,white);
      bowl(.162,.034,-.051,.089,i?white:jade);
      bowl(.138,.034,.131,.077,red);
      cup(-.272,.026,.155,jade);
      post(.138,.10,.131,.064,.003,0x98522c,porcelain);
      if(!i) {
        oval(.161,.108,-.051,.075,.041,.073,0xf6f0db);
        oval(.157,.153,-.052,.018,.014,.018,0xac2818,porcelain);
        for(let j=0;j<4;j++)oval(-.163+j*.022,.076,.066,.018,.021,.056,0xe7b74c,porcelain,-.12);
      }
      box(-.116,.047,-.156,.029,.026,.086,white,porcelain,.006);
      for(const sign of [-1,1])post(.023,.063,-.153+sign*.013,.0045,.334,0xaa5c31,wood,'x',8);
    });

    at(1.096,table,.106,-.069,()=>{
      box(0,.024,0,.69,.05,.412,maple,wood,.014);
      for(let i=-1;i<=1;i++){
        const z=.066*i;
        put(new T.CylinderGeometry(.014,.029,.398,9),dry,0xe5e2c5,-.057,.077,z,0,-1.56);
        for(let j=-1;j<=1;j++)oval(.155,.109+.015*j,z+.014*j,.139,.014,.023,0x547539,dry,.22+.13*j);
      }
    });
    at(.72,table,-.214,0,()=>{
      ao(0,0,0,.397,.397);
      form([[0,0],[.094,.006],[.166,.045],[.19,.132],[.174,.132],[.14,.059],[0,.022]],hinoki,wood);
      for(let i=0;i<6;i++)loop(0,.055+.014*i,0,.171+.004*i,.004,walnut,wood);
      for(let i=0;i<5;i++){
        const x=.104*sin(i*tau/5),z=.101*cos(i*tau/5),y=.136+.015*(i%2);
        oval(x,y,z,.057,.051,.057,i%3===0?0xd46127:0xe99a2d,porcelain);
        oval(x+.013,y+.05,z,.02,.007,.014,0x476538,dry,.23);
      }
      oval(.005,.195,0,.059,.056,.061,red,porcelain);
    });

    const pendant=1.96;
    for(const x of [-.93,.94])at(x,pendant,0,0,()=>{
      const drop=upper-slab-pendant;
      post(0,drop/2,0,.009,drop,iron);
      post(0,.232,0,.054,.177,brass);
      form([[0,.25],[.077,.213],[.107,.164],[.222,.072],[.29,0],[.288,-.016],[.261,0],[.09,.115],[0,.14]],0x28443e,porcelain,40);
      loop(0,-.007,0,.288,.009,brass);
      post(0,.001,0,.253,.015,0xfff1cc,glow);
    });
  });
  const light=new T.PointLight(0xffdaaa,7.3,5.08,2);
  light.position.set(7.415,1.88,5.66);
  scene.add(light);

  finish();

  const wisps=new T.BufferGeometry();
  const seeds=new Float32Array(72*3);
  for(let i=0;i<seeds.length;i+=3)seeds.set([random(),random(),random()],i);
  wisps.setAttribute('position',new T.BufferAttribute(seeds,3));
  const fog=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{clock:{value:0}},
    vertexShader:`
      uniform float clock;
      varying float opacity;
      void main(){
        float life=fract(position.x+clock*(.25+.08*position.z));
        float phase=position.y*6.283+life*4.;
        vec3 q=vec3(.085*cos(phase)*life,life*.455,.065*sin(phase)*life-.14);
        vec4 eye=modelViewMatrix*vec4(q,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((8.+life*30.)/max(.4,-eye.z)*5.,1.,65.);
        opacity=.058*sin(3.14159*life);
      }`,
    fragmentShader:`
      varying float opacity;
      void main(){
        gl_FragColor=vec4(1.,.93,.81,opacity*(1.-smoothstep(.0,.5,length(gl_PointCoord-.5))));
      }`,
  });
  const steam=new T.Points(wisps,fog);
  steam.position.set(10.208,1.184,7.489);
  steam.frustumCulled=false;
  scene.add(steam);
  return (time:number)=>{fog.uniforms.clock.value=time;};
}
