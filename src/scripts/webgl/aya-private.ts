import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { exitDoor, main, upper } from './museum-plan';

type Point = [number, number, number];
const {sin,cos,abs,pow,exp,sqrt,PI}=Math;
const tau=2*PI;

function textile(size:number, pigment:(u:number,v:number)=>number, alpha=false) {
  const pixels=new Uint8ClampedArray(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const k=(x+size*y)*4, f=255*pigment((x+.5)/size,(y+.5)/size);
    pixels[k]=pixels[k+1]=pixels[k+2]=alpha?255:f;
    pixels[k+3]=alpha?f:255;
  }
  const tex=new T.DataTexture(new Uint8Array(pixels.buffer),size,size);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.generateMipmaps=true;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.magFilter=T.LinearFilter;
  tex.anisotropy=4;
  tex.needsUpdate=true;
  return tex;
}

export function privateRooms(scene:T.Scene):void {
  let seed=67791;
  const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const standard=(props:T.MeshStandardMaterialParameters)=>new T.MeshStandardMaterial({vertexColors:true,...props});
  const wood=standard({roughness:.56,map:textile(256,(u,v)=>{
    const k=tau*(v+.026*cos(tau*u+1.2*sin(7*tau*v))+.006*sin(4*tau*u));
    return .797+.1*sin(k*13)+.052*cos(k*37)+.119*noise();
  })});
  const cloth=standard({roughness:.96,side:T.DoubleSide,map:textile(256,(u,v)=>
    .807+.054*sin(tau*u*94)+.062*sin(tau*v*81)+.108*noise())});
  const brocade=standard({roughness:.81,side:T.DoubleSide,map:textile(512,(u,v)=>{
    const row=Math.floor(v*15), x=.5-abs((u*9+(row%2)*.5)%1-.5);
    const r=Math.hypot(x,(v*15-row)*.238);
    const wave=r<.25 ? r : Math.hypot(.50-x,(v*15-row-1)*.238);
    const thread=pow(.5+.5*cos(tau*wave*15),5);
    const hem=Math.min(u,v,1-u,1-v);
    return (.60+.29*thread+.08*noise())*(hem<.01||hem>.022&&hem<.031?.56:1);
  })});
  const brass=standard({metalness:.68,roughness:.32});
  const lacquer=standard({roughness:.30,side:T.DoubleSide});
  const mirror=standard({metalness:.83,roughness:.19});
  const soft=new T.MeshBasicMaterial({color:new T.Color(1.46,1.21,.78),vertexColors:true,side:T.DoubleSide});
  const shade=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    map:textile(64,(u,v)=>.64*pow(Math.max(0,1-pow(2*u-1,4)-pow(2*v-1,4)),2),true)});
  const walnut=0x66412b, amber=0xa77448, dark=0x39241f, gold=0xe1b872, ivory=0xffefd5;
  const iron=0x3e352e, teal=0x3d626c, crimson=0x962f2c, sage=0x93a698;
  const shape=new T.Object3D();
  const groups=new Map<T.Material,T.BufferGeometry[]>();
  let frame=new T.Matrix4();
  function local(x:number,y:number,z:number,yaw:number,draw:()=>void){
    const old=frame;
    frame=new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z).premultiply(old);
    draw();
    frame=old;
  }
  function place(g:T.BufferGeometry,m:T.Material,tint:number,x=0,y=0,z=0,rx=0,ry=0,rz=0) {
    shape.position.set(x,y,z);
    shape.rotation.set(rx,ry,rz);
    shape.updateMatrix();
    g.applyMatrix4(shape.matrix.premultiply(frame));
    const count=g.getAttribute('position').count;
    if(!g.index)g.setIndex(Array.from({length:count},(_,i)=>i));
    const color=new T.Color(tint),rgb=new Float32Array(3*count);
    for(let i=0;i<count;i++)color.toArray(rgb,i*3);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));
    if(!groups.has(m))groups.set(m,[]);
    groups.get(m)!.push(g);
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:number,m:T.Material=wood,r=0){
    place(r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d),m,color,x,y,z);
  }
  function pin(x:number,y:number,z:number,r:number,h:number,color:number,m:T.Material=brass,axis:'x'|'y'|'z'='y'){
    place(new T.CylinderGeometry(r,r,h,18),m,color,x,y,z,axis==='z'?PI/2:0,0,axis==='x'?PI/2:0);
  }
  function ellipse(x:number,y:number,z:number,w:number,h:number,d:number,color:number,m:T.Material=lacquer){
    place(new T.SphereGeometry(1,16,12).scale(w,h,d),m,color,x,y,z);
  }
  function thread(points:Point[],radius:number,color:number,m:T.Material=brass,closed=false) {
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),closed);
    place(new T.TubeGeometry(path,points.length*3,radius,5,closed),m,color);
  }
  function shadow(x:number,z:number,w:number,d:number,y=.002){
    place(new T.PlaneGeometry(w,d),shade,0x110b07,x,y,z,-PI/2);
  }
  function finish(title:string){
    for (const [m,parts] of groups){
      const mesh=new T.Mesh(mergeGeometries(parts),m);
      mesh.name=title;
      scene.add(mesh);
    }
    groups.clear();
  }
  function drawer(x:number,y:number,z:number,w:number,h:number){
    box(x,y,z,w,h,.031,walnut,wood,.005);
    box(x,y,z+.019,w-.035,h-.033,.012,amber);
    for(const side of [-1,1]) {
      pin(x+side*.052,y,z+.035,.018,.017,gold,brass,'z');
      box(x+side*(w/2-.022),y+.007,z+.026,.034,h-.03,.008,iron,brass);
    }
    thread([[x-.052,y,z+.043],[x-.04,y-.026,z+.075],[x+.04,y-.026,z+.075],[x+.052,y,z+.043]],.005,gold);
  }
  function book(x:number,y:number,z:number,color:number,angle:number){
    local(x,y,z,angle,()=>{
      box(0,.023,0,.17,.036,.232,ivory,cloth);
      for(const dy of [.003,.043])box(0,dy,0,.178,.006,.241,color,cloth);
      box(-.085,.023,0,.011,.043,.24,color,cloth);
      box(-.062,.047,0,.006,.002,.231,gold,brass);
      box(.02,.027,.133,.012,.004,.036,crimson,cloth);
    });
  }

  function pillow(x:number,y:number,z:number,turn:number,color:number) {
    const g=new T.BoxGeometry(1,1,1,16,2,10);
    const p=g.getAttribute('position');
    for (let i=0;i<p.count;i++) {
      const a=p.getX(i)*2, b=p.getZ(i)*2, h=p.getY(i)*2;
      const fill=pow(Math.max(0,(1-a*a)*(1-b*b)),.45);
      const fold=.008*cos(15*a+3*b)*pow(abs(b),4)+.005*cos(22*b-3*a)*pow(abs(a),3);
      p.setXYZ(i,a*(.397-.033*b*b),h*(.011+.105*fill)+fold,b*(.227-.024*a*a));
    }
    g.computeVertexNormals();
    place(g,cloth,color,x,y,z,-.28,turn,.018);
  }

  local(-4.022,upper+.021,6.16,PI/2,()=>{
    shadow(0,0,2.12,2.52);
    for(let j=-1;j<=1;j++){
      box(j*.856,.115,0,.089,.21,2.10,dark);
      for(const s of [-1,1])box(j*.856,.031,s*.935,.098,.053,.133,gold,brass);
    }
    box(0,.231,0,2.016,.153,2.323,walnut,wood,.017);
    box(0,.288,0,2.023,.014,2.33,gold,brass);
    box(0,.352,-1.196,2.12,.603,.074,dark);
    for(let i=-12;i<=12;i++)box(i*.079,.873,-1.197,.035,.664,.054,amber);
    for(const side of [-1,1]){
      box(side*1.009,.758,-1.188,.075,.951,.079,walnut);
      box(side*1.009,1.242,-1.188,.079,.039,.084,gold,brass);
    }
    box(0,1.186,-1.188,2.066,.069,.096,dark,wood,.009);
    box(0,.411,0,1.914,.215,2.22,ivory,cloth,.077);
    box(0,.505,0,1.907,.043,2.186,0xe5d9c0,cloth,.02);
    pillow(-.413,.641,-.811,-.054,ivory);
    pillow(.404,.642,-.818,.079,0xe8dabe);

    function drape(start:number,length:number,level:number,color:number,mat:T.Material) {
      const g=new T.PlaneGeometry(1,1,64,42),p=g.getAttribute('position');
      for(let i=0;i<p.count;i++){
        const u=p.getX(i)*2,v=.5-p.getY(i);
        const edge=Math.max(0,abs(u)-.825)/.175;
        const x=Math.sign(u)*(Math.min(abs(u),.825)*1.1+.106*sin(PI*.5*edge));
        const roll=exp(-((v-.058)**2)*540);
        const z=start+v*length+(.044+.027*sin(u*4.5))*cos(2*u+3*v)+.031*u;
        const folds=.017*cos(12*u+4*v)+.009*sin(24*u-8*v)+.009*cos(v*9+4*u);
        const y=level+.065*roll+folds-.25*(edge**1.6)+.012*sin(11*v+u);
        p.setXYZ(i,x+.015*edge*sin(v*21),y,z);
      }
      g.computeVertexNormals();
      place(g,mat,color);
    }
    drape(-.551,1.641,.605,0xe0cda9,cloth);
    drape(-.333,1.433,.673,teal,brocade);
    drape(.744,.347,.73,0xb86d49,brocade);

    for(const dir of [-1,1]){
      const x=dir*1.292;
      shadow(x,-.834,.583,.61);
      box(x,.259,-.834,.488,.48,.467,dark,wood,.007);
      drawer(x,.369,-.592,.453,.193);
      drawer(x,.152,-.592,.453,.19);
      box(x,.513,-.834,.532,.053,.519,amber,wood,.009);
      if(dir>0){
        const f=(height:number,r:number,h:number)=>pin(x,height,-.805,r,h,gold);
        f(.559,.135,.041);
        f(.702,.018,.29);
        const parchment=new T.CylinderGeometry(.132,.196,.29,48,1,true);
        place(parchment,soft,0xffd498,x,.96,-.805);
        for(let j=0;j<=10;j++)place(new T.TorusGeometry(.196-.0064*j,.0028,4,28),wood,walnut,x,.815+j*.029,-.805,PI/2);
        f(1.102,.145,.013);
        f(1.127,.022,.046);
      }else{
        book(x,.54,-.789,crimson,-.12);
        book(x,.587,-.8,teal,.07);
        pin(x,.742,-.833,.102,.072,gold,brass,'z');
        pin(x,.742,-.793,.089,.012,ivory,lacquer,'z');
        thread([[x,.811,-.785],[x,.742,-.785],[x+.042,.738,-.785]],.004,iron);
        for(let k=0;k<12;k++)box(x+.072*sin(k*PI/6),.742+.072*cos(k*PI/6),-.785,.006,.006,.004,iron,brass);
      }
    }
    const moonZ=-1.278;
    place(new T.CircleGeometry(.557,56),cloth,0xe1b265,0,1.982,moonZ);
    place(new T.TorusGeometry(.573,.029,8,60),wood,dark,0,1.982,moonZ+.019);
    for(let k=-4;k<=4;k++) {
      const r=k*.118;
      box(r,1.982,moonZ+.025,.019,2*sqrt(.56*.56-r*r),.023,walnut);
    }
    for(const level of [-.24,0,.24])box(0,1.982+level,moonZ+.041,2*sqrt(.565*.565-level*level),.022,.025,walnut);
  });
  const lamp=new T.PointLight(0xffcb8b,2.05,4.6,2);
  lamp.position.set(-4.827,upper+.95,4.868);
  scene.add(lamp);

  function robe(x:number,y:number,z:number,color:number,long:boolean,pattern=cloth) {
    local(x,y,z,0,()=>{
      const length=long?1.302:.96;
      const width=long?.335:.237;
      thread([[0,.078,0],[.033,.085,0],[.027,.126,0],[-.018,.124,0],[-.034,.083,0],[0,.038,0]],.008,gold);
      thread([[-width,.013,0],[0,.083,0],[width,.013,0],[-width,.013,0]],.014,amber,wood);
      function fold(u:number,v:number):Point {
        const flank=width*(1-.17*sin(v*PI)+.17*v);
        const hem=.022*sin(10*u+v);
        const depth=.08+.038*sin(16*u+v*1.6)*(.36+.64*v);
        return [u*flank+.031*sin(v*PI),.058-.10*abs(u)-length*v+hem,depth];
      }
      const robe=new T.PlaneGeometry(1,1,34,12),p=robe.getAttribute('position');
      for(let i=0;i<p.count;i++)p.setXYZ(i,...fold(2*p.getX(i),.5-p.getY(i)));
      robe.computeVertexNormals();
      place(robe,pattern,color);
      const trim=long?0xf0c282:0x977453;
      for(const sign of [-1,1]){
        const sleeve=new T.PlaneGeometry(1,1,9,12),v=sleeve.getAttribute('position');
        for(let j=0;j<v.count;j++){
          const a=v.getX(j)+.5,b=.5-v.getY(j);
          const extended=long?.42:.23;
          v.setXYZ(j,sign*(width*.65+a*extended-.057*b),-.012-.11*a-.64*b,.09+.032*sin(8*a+3*b)+.053*b);
        }
        sleeve.computeVertexNormals();
        place(sleeve,long?brocade:cloth,color);
        thread([[.144*sign,.065,.079],[0,-.174,.143],[-.12*sign,-.387,.125]],.017,trim,cloth);
      }
      for(let j=0;j<3;j++) {
        const wave:Point[]=[];
        for(let k=0;k<=20;k++){
          const [a,b,c]=fold(-1+k/10,.862+j*.035);
          wave.push([a,b,c+.012]);
        }
        thread(wave,.004,trim,cloth);
      }
    });
  }

  local(-.26,upper+.021,7.61,PI,()=>{
    local(1.604,0,0,0,()=>{
      shadow(0,0,1.327,.683);
      box(0,1.09,0,1.264,2.15,.575,dark);
      for (const y of [.102,.701,2.151])box(0,y,0,1.305,.062,.615,amber);
      for(const side of [-1,1]){
        const x=side*.306;
        for(let j=0;j<2;j++)drawer(x,.258+.277*j,.302,.586,.251);
        box(x,1.415,.30,.578,1.357,.044,walnut);
        box(x,1.415,.328,.507,1.266,.024,amber);
        box(x,1.415,.344,.467,1.218,.011,walnut);
        pin(side*.101,1.44,.362,.054,.014,gold,brass,'z');
        place(new T.TorusGeometry(.046,.008,5,20),brass,iron,side*.101,1.399,.386);
      }
    });
    local(.174,0,0,0,()=>{
      shadow(0,.025,1.303,.663);
      for(const sign of [-1,1]){
        for(const z of [-.206,.206])box(.568*sign,.371,z,.059,.722,.059,walnut);
        drawer(.302*sign,.608,.216,.581,.149);
      }
      box(0,.702,0,1.27,.051,.565,walnut,wood,.011);
      box(0,.678,0,1.256,.008,.55,gold,brass);
      ellipse(0,1.28,-.113,.381,.514,.033,dark,wood);
      ellipse(0,1.28,-.089,.347,.476,.022,0xbec9cc,mirror);
      const beading:Point[]=[];
      for(let i=0;i<40;i++)beading.push([.352*cos(tau*i/40),1.28+.479*sin(tau*i/40),-.073]);
      thread(beading,.012,gold,brass,true);
      for (const s of [-1,1]){
        pin(s*.39,1.018,-.112,.019,.576,gold);
        pin(s*.392,1.272,-.109,.028,.114,walnut,wood,'x');
        ellipse(s*.412,1.272,-.109,.027,.034,.034,gold,brass);
      }
      box(.445,.747,.041,.319,.033,.256,dark,lacquer,.009);
      for(let j=0;j<3;j++){
        const [x,z,h,r]=[[.396,-.012,.165,.041],[.525,.046,.119,.045],[.397,.104,.054,.052]][j];
        pin(x,.763+h*.5,z,r,h,[ivory,sage,crimson][j],lacquer);
        pin(x,.761+h,z,r+.002,.014,gold);
        pin(x,.777+h,z,r*.8,.016,ivory,lacquer);
      }
      local(-.36,.731,.11,.27,()=>{
        box(0,.005,0,.21,.009,.017,dark,lacquer,.004);
        for(let j=0;j<23;j++)box(j*.008-.088,.004,.032,.003,.006,.055,walnut);
        thread([[-.18,.009,0],[-.109,.018,-.1],[-.086,.008,-.08],[.042,.01,-.054],[.151,.004,-.032]],.011,crimson,cloth);
      });
      local(.036,0,.662,-.12,()=>{
        shadow(0,0,.551,.436);
        for(const i of [-1,1])for(const j of [-1,1])box(i*.19,.169,j*.137,.046,.328,.046,walnut);
        box(0,.337,0,.487,.05,.376,dark);
        box(0,.41,0,.488,.108,.382,crimson,brocade,.049);
      });
    });
    local(-1.385,0,-.111,0,()=>{
      for(const side of [-1,1]){
        pin(side*.75,1.059,0,.034,2.12,walnut,wood);
        pin(side*.75,2.104,0,.052,.069,gold);
        box(side*.75,.043,0,.125,.08,.444,walnut);
      }
      pin(0,2.01,.006,.028,1.625,amber,wood,'x');
      robe(0,1.89,.005,0x52415c,true);
      local(0,.008,.452,-.065,()=>{
        shadow(0,0,1.12,.696);
        box(0,.164,0,1.004,.30,.582,0x703724,wood,.034);
        box(0,.316,0,.952,.031,.538,0x301d1b,cloth,.013);
        for(let j=0;j<3;j++)box(-.188,.354+.059*j,0,.442,.06,.386,[ivory,teal,sage][j],cloth,.027);
        box(.258,.359,-.024,.313,.072,.371,0xb6825b,wood,.016);
        for(const a of [-1,1]){
          box(a*.334,.165,.293,.069,.283,.012,dark);
          box(a*.334,.258,.301,.076,.082,.01,gold,brass);
        }
        thread([[-.116,.203,.285],[-.078,.192,.375],[.087,.192,.375],[.116,.203,.285]],.018,dark,wood);
        const angle=1.154;
        place(new RoundedBoxGeometry(1.002,.085,.58,1,.033),wood,0x733c2a,0,.314+.29*sin(angle),-.29+.29*cos(angle),-angle);
        place(new RoundedBoxGeometry(.927,.034,.496,1,.015),cloth,0x9e6d58,0,.294+.29*sin(angle),-.245+.29*cos(angle),-angle);
      });
    });
  });

  local(2.25,upper+.02,6.51,PI/2,()=>{
    box(0,1.834,0,2.927,3.65,.034,0xe6ce9f,cloth);
    for(let j=-1;j<=1;j++)box(j*1.425,1.84,0,.08,3.67,.115,dark);
    for(const y of [.085,.609,2.59,3.64])box(0,y,0,2.928,.112,.114,walnut);
    for(const side of [-1,1]){
      box(0,.349,side*.028,2.81,.45,.015,amber);
      for(let j=-7;j<=7;j++)box(j*.179,1.581,side*.029,.023,1.855,.019,walnut);
      for(let j=0;j<8;j++)box(0,.814+.23*j,side*.033,2.85,.024,.036,walnut);
      for(let j=-7;j<=7;j++)for(const sign of [-1,1])
        place(new T.BoxGeometry(.026,.94,.016),wood,amber,j*.178,3.11,side*(.034+sign*.009),0,0,sign*.188);
      for(const x of [-.11,.11])box(x,1.186,side*.052,.047,.13,.009,iron,brass);
    }
  });
  local(-3.557,upper+.02,3.538,0,()=>{
    for(let j=0;j<5;j++){
      local((j-2)*.756,0,0,.095*(j%2?1:-1),()=>{
        box(0,1.008,0,.751,1.989,.041,dark);
        box(0,1.065,0,.684,1.777,.051,j%2?0xdcbd87:0xe7c998,cloth);
        for(let k=0;k<6;k++)box(0,.298+k*.312,.029,.687,.012,.009,amber);
        for (const y of [.128,1.95])box(0,y,.029,.718,.036,.019,gold,brass);
      });
    }
  });
  finish('寝室与梳妆间');

  const half=(exitDoor.south-exitDoor.north)/2;
  local(main.west+.09,0,exitDoor.north+half,PI/2,()=>{
    for(const side of [-1,1]){
      const hinge=side*(half+.068);
      for(const y of [.273,1.24,2.222]){
        box(hinge,y,-.029,.079,.14,.045,iron,brass);
        pin(hinge,y,0,.027,.183,gold);
      }
      local(hinge,.052,0,-side*.43*PI,()=>{
        const w=half+.066, x=side*w/2, h=exitDoor.height-.075;
        box(x,h/2,0,w,h,.058,walnut,wood,.006);
        for(const face of [-1,1]){
          box(x,1.507,face*.033,w-.11,1.67,.012,0xe6cda2,cloth);
          for(let k=-5;k<=5;k++)box(x+(w-.16)*k/10,1.507,face*.05,.017,1.67,.025,amber);
          for(const y of [.651,1.77,2.343])box(x,y,face*.058,w-.065,.046,.028,walnut);
          box(x,.341,face*.04,w-.105,.53,.024,dark);
          box(x,.341,face*.057,w-.163,.467,.013,walnut);
          const pull=side*(w-.036);
          box(pull,1.018,face*.035,.046,.236,.014,iron,brass);
          for(const y of [.94,1.096])pin(pull,y,face*.066,.009,.056,gold,brass,'z');
          pin(pull,1.018,face*.094,.011,.174,gold);
        }
      });
    }
  });
  local(-5.49,0,-5.99,PI/2,()=>{
    box(.046,.018,.912,2.67,.034,1.242,0x9b8366,brocade);
    box(.046,.036,1.514,2.66,.008,.029,dark);
    for(const side of [-1,1]){
      local(-.524+.134*side,.036,.985,side*.155,()=>{
        shadow(0,0,.276,.437);
        box(0,.088,0,.104,.173,.065,crimson,lacquer,.01);
        box(0,.184,0,.138,.035,.296,0x772023,lacquer,.013);
        box(0,.201,0,.134,.011,.29,0xbb4334,lacquer,.005);
        for(const edge of [-1,1])thread([[0,.207,-.095],[edge*.021,.251,-.045],[edge*.049,.249,.038],[edge*.057,.21,.069]],.012,iron,cloth);
      });
      local(-1.031+.10*side,.036,1.04,.3+side*.12,()=>{
        shadow(0,0,.207,.349);
        box(0,.023,0,.114,.04,.267,amber,wood,.017);
        box(0,.046,0,.11,.019,.258,ivory,cloth,.009);
        const arch=new T.CylinderGeometry(.058,.065,.115,20,1,true,-PI*.5,PI);
        place(arch,cloth,teal,0,.053,-.048,-PI*.5);
      });
    }
    for(const x of [-1.48,-.761])box(x,1.919,-.032,.068,.089,.181,dark);
    box(-1.122,1.919,.106,1.072,.096,.124,walnut);
    for(let j=0;j<5;j++)pin(-1.536+.211*j,1.919,.215,.021,.137,gold,brass,'z');
    robe(-1.314,1.802,.222,0x46646a,false);
    thread([[-.942,1.138,.47],[-.809,1.657,.295],[-.689,1.93,.225],[-.617,1.538,.32],[-.565,1.04,.428]],.018,0x703822,wood);
    box(-.752,1.002,.451,.422,.317,.151,0x743d25,wood,.036);
    box(-.752,1.067,.532,.419,.176,.037,0x90522f,wood,.018);
    for(const side of [-1,1]) {
      box(-.752+.12*side,1.02,.556,.045,.169,.016,dark);
      box(-.752+.12*side,1.005,.564,.052,.04,.016,gold,brass);
    }
    place(new T.TorusGeometry(.053,.006,6,22),brass,gold,-.562,1.54,.214);
    box(-.562,1.604,.051,.059,.032,.342,iron,brass);
    for(const side of [-1,1]){
      pin(-.562+side*.015,1.448,.216,.006,.1,gold);
      box(-.562+side*.018,1.409,.214,.024,.019,.015,gold,brass);
    }

    local(1.609,0,1.294,0,()=>{
      shadow(0,0,.462,.47);
      pin(0,.235,0,.153,.459,dark,wood);
      for(let i=0;i<24;i++)box(.159*sin(tau*i/24),.24,.159*cos(tau*i/24),.022,.444,.021,amber);
      for(const y of [.066,.104,.405,.436])pin(0,y,0,.176,.018,gold);
      for(const side of [-1,1]){
        const x=side*.068;
        pin(x,.796,0,.013,.849,walnut,wood);
        place(new T.CylinderGeometry(.057,.023,.58,16),cloth,side<0?crimson:teal,x,.74,0);
        for(let j=0;j<12;j++) {
          const dx=sin(tau*j/12),dz=cos(tau*j/12);
          thread([[x+.027*dx,.47,.027*dz],[x+.057*dx,1.035,.057*dz]],.0027,amber,wood);
        }
        pin(x,.866,0,.054,.044,dark,cloth);
        pin(x,1.24,0,.02,.181,walnut,wood);
        pin(x,1.327,0,.021,.016,gold);
      }
    });
  });
  finish('玄关');

  local(-22.95,0,5.595,PI,()=>{
    box(0,2.044,.034,2.703,.128,.059,walnut,wood,.006);
    box(0,2.081,.066,2.69,.006,.004,gold,brass);
    for (const x of [-1.27,0,1.27]){
      pin(x,2.035,.079,.042,.022,gold,brass,'z');
      pin(x,2.035,.112,.015,.089,iron,brass,'z');
    }
    pin(0,2.035,.146,.019,2.653,amber,wood,'x');
    for(const s of [-1,1])pin(1.326*s,2.035,.146,.026,.042,gold,brass,'x');
    const komon=standard({roughness:.87,side:T.DoubleSide,map:textile(256,(u,v)=>{
      const x=(u*9+.5*Math.floor(v*17))%1-.5, y=(v*17)%1-.5;
      const radius=.218+.072*cos(5*Math.atan2(y,x));
      return (Math.hypot(x,y)<radius?.94:.58)+.058*noise();
    })});
    robe(-.681,1.918,.143,0x456179,true,brocade);
    robe(.681,1.918,.143,0xc78a75,true,komon);
    for (const s of [-1,1]){
      thread([[0,2.055,.151],[.026*s,1.935,.169],[.059*s,1.493,.167],
        [.057*s,1.324,.179],[.042*s,1.233,.179]],.0036,crimson,cloth);
    }
    ellipse(0,1.129,.186,.103,.115,.082,teal,brocade);
    pin(0,1.216,.186,.069,.043,teal,brocade);
    pin(0,1.201,.186,.071,.012,gold,cloth);
    thread([[0,1.202,.254],[.028,1.196,.269],[.037,1.142,.273]],.004,crimson,cloth);
    ellipse(.037,1.138,.273,.011,.013,.011,gold,brass);
  });
  finish('更衣间浴衣');
}

