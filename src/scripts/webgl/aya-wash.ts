import * as T from 'three';
import { joinery } from './aya-kitchen';

const { PI,sin,cos }=Math;

export function washroom(scene:T.Scene) {
  const {at,put,box,oval,post,loop,arc,form,ao,finish,random,texture,standard,
    wood,dry,textile,porcelain,metal,hinoki,maple,walnut,dark,brass,iron,copper,white,indigo,jade,red}=joinery(scene);
  const blue=0x526a75;
  const silver=standard({metalness:.84,roughness:.18,emissive:0x101519});
  const cloth=[white,0xc8d1c9,0xe9d3a8,0xafc4cc];
  const towel=(x:number,y:number,z:number,w:number,c:number)=>{
    box(x,y+.034,z,w,.069,.281,c,textile,.016);
    for(const side of [-1,1]){
      box(x+side*(w/2-.05),y+.034,z-.141,.013,.047,.003,blue,textile);
      box(x+side*(w/2-.05),y+.069,z,.013,.003,.25,blue,textile);
    }
  };
  function toiletries(x:number,y:number,z:number,c:number,h:number,pump=true) {
    at(x,y,z,0,()=>{
      ao(0,0,0,.13,.12);
      form([[0,0],[.041,0],[.048,.012],[.048,h*.68],[.043,h*.73],[.017,.8*h],[.017,h*.87],[0,h*.87]],c,porcelain,14);
      post(0,h*.39,0,.0485,h*.28,white,dry);
      post(0,h*.87,0,.02,.02,brass);
      if(pump) {
        post(0,h*.966,0,.008,.035,iron);
        box(.013,h+.013,.003,.074,.014,.018,iron,metal,.003);
      } else post(0,h*.95,0,.017,.026,dark,wood);
    });
  }
  function mirror(x:number,y:number,z:number,w:number,h:number){
    box(x,y,z,w+.11,h+.11,.081,walnut,wood,.021);
    box(x,y,z-.041,w+.026,h+.026,.018,brass,metal,.008);
    box(x,y,z-.053,w,h,.016,0x94abae,silver,.006);
    for(const side of [-1,1])box(x,y+side*(h/2+.016),z-.067,w+.06,.016,.034,brass);
  }
  function bucket(x:number,z:number) {
    at(x,0,z,.06,()=>{
      ao(0,0,0,.407,.396);
      form([[0,.006],[.144,.006],[.174,.202],[.159,.202],[.132,.021],[0,.021]],hinoki,wood);
      for(const y of [.05,.157])loop(0,y,0,.145+y*.156,.0065,brass);
      for(let j=0;j<16;j++) {
        const a=2*PI*j/16;
        arc([[.143*sin(a),.012,.143*cos(a)],[.174*sin(a),.2,.174*cos(a)]],.0014,walnut,wood);
      }
    });
  }

  const tiles=texture((u,v)=>{
    const x=(u*8)%1, y=(v*8)%1;
    const gap=Math.min(x,1-x,y,1-y);
    const base=.83+.068*cos(Math.floor(u*8)*16.1+Math.floor(v*8)*72.1);
    return gap<.014?.45:base+.08*random()+(gap<.038?.073:0);
  });
  tiles.repeat.set(3,2);
  const tile=standard({map:tiles,roughness:.27});
  at(-25.13,0,-.77,-PI/2,()=>{
    box(0,1.324,-.043,4.078,2.648,.053,0x518185,tile);
    box(0,2.662,-.057,4.105,.052,.112,hinoki);
    box(0,.035,-.066,4.087,.07,.117,iron);
    for(const s of [-1,1])at(.996*s,0,0,0,()=>{
      mirror(0,1.42,-.141,.79,1.27);
      box(0,.665,-.258,1.59,.065,.332,hinoki,wood,.009);
      for(const x of [-.651,.651])box(x,.563,-.19,.053,.143,.236,walnut);
      for(let i=0;i<3;i++)toiletries(.304+.15*i,.698,-.284,[white,jade,0xab6646][i],.211+i*.023);
      box(-.332,.717,-.308,.178,.037,.109,indigo,porcelain,.015);
      oval(-.334,.742,-.31,.068,.023,.04,0xe5c789,dry);
      post(0,.476,-.277,.043,.32,brass,metal,'x');
      for(const side of [-1,1]) {
        post(.125*side,.476,-.173,.026,.2,copper,metal,'z');
        post(.162*side,.476,-.277,.048,.054,white,porcelain,'x');
        post(.192*side,.476,-.277,.015,.011,side<0?red:blue,porcelain,'x');
      }
      arc([[0,.48,-.295],[0,.48,-.405],[0,.444,-.478]],.019,brass);
      post(-.628,1.523,-.189,.019,1.619,brass);
      for(const y of [.767,1.261,2.212])post(-.628,y,-.126,.042,.114,brass,metal,'z');
      arc([[-.628,2.328,-.189],[-.628,2.405,-.239],[-.628,2.405,-.546],[-.628,2.333,-.604]],.022,brass);
      post(-.628,2.308,-.604,.139,.038,copper);
      post(-.628,2.284,-.604,.126,.013,iron);
      for(let i=0;i<12;i++)post(-.628+.106*cos(i*PI/6),2.276,-.604+.106*sin(i*PI/6),.005,.005,brass,metal,'y',5);
      arc([[-.099,.449,-.259],[-.327,.136,-.254],[-.836,.224,-.285],[-.871,.851,-.312],[-.717,1.178,-.292]],.012,0xbda273);
      post(-.717,1.259,-.287,.022,.238,brass);
      post(-.717,1.395,-.309,.069,.07,brass,metal,'z');
      post(-.717,1.395,-.35,.059,.015,white,porcelain,'z');
      post(-.697,1.25,-.224,.036,.124,brass,metal,'z');
      at(-.028,0,-.98,s*.105,()=>{
        ao(0,0,0,.556,.455);
        for(const side of [-1,1]){
          put(new T.BoxGeometry(.056,.29,.274),wood,maple,side*.159,.147,0,0,side*.117);
          box(0,.166,side*.087,.32,.065,.034,walnut);
          box(0,.301,side*.093,.49,.047,.162,hinoki,wood,.013);
        }
      });
      bucket(s*.619,-.759);
      box(0,.004,-.584,1.646,.008,.147,iron);
      for(let j=0;j<19;j++)box(-.75+.083*j,.01,-.584,.057,.006,.143,0x86745e,metal);
    });
  });

  at(-16.89,0,-1.783,PI/2,()=>{
    box(0,1.467,-.126,2.113,.076,.229,hinoki);
    for(let j=0;j<6;j++)toiletries(-.883+j*.174,1.506,-.14,[jade,white,0x735234][j%3],.217+.047*random());
    for(const x of [-.942,.942])post(x,1.31,-.17,.032,.285,brass,metal,'z');
    post(0,1.31,-.309,.021,1.99,brass,metal,'x');
    for(const [i,x] of [-.594,0,.601].entries()){
      const p=new T.PlaneGeometry(.466,.721,16,8), points=p.attributes.position;
      for(let j=0;j<points.count;j++){
        const a=points.getX(j),b=points.getY(j);
        points.setXYZ(j,a,b+.015*sin(13*a),.018*cos(a*47)-.094*Math.max(0,b));
      }
      p.computeVertexNormals();
      put(p,textile,cloth[i],x,.949,-.313);
      box(x,1.301,-.31,.466,.048,.089,cloth[i],textile,.015);
      box(x,.656,-.348,.452,.016,.001,indigo,textile);
    }
    for(const x of [-.856,.83]){
      box(x,.216,-.234,.074,.425,.345,maple);
    }
    box(0,.435,-.272,2.03,.056,.488,hinoki,wood,.009);
    for(let j=0;j<3;j++)towel(-.638+.61*j,.463,-.274,.451,cloth[j]);
  });

  at(-25.12,0,3.613,-PI/2,()=>{
    box(0,1.225,-.041,3.477,2.45,.063,dark);
    for(let i=0;i<5;i++)box(-1.728+.864*i,1.225,-.305,.055,2.45,.515,walnut);
    for(let j=0;j<5;j++) {
      box(0,.11+.563*j,-.305,3.529,.056,.53,maple);
      if(j===4)break;
      for(let i=0;i<4;i++){
        const x=-1.294+i*.864,y=.139+.563*j;
        if(j===3 || j===2&&i%2===0){
          for(let k=0;k<(i+3)%4+2;k++)towel(x,y+.071*k,-.314,.602,cloth[(i+k)%4]);
        } else {
          box(x,y+.182,-.31,.728,.362,.416,0x96653d,wood,.026);
          for(let k=0;k<11;k++)box(x-.322+.0644*k,y+.183,-.52,.018,.317,.009,hinoki);
          for(let k=0;k<10;k++)box(x,y+.043+k*.03,-.527,.699,.018,.012,k%2?maple:hinoki);
          box(x,y+.351,-.314,.747,.046,.451,hinoki,wood,.011);
          box(x,y+.225,-.536,.238,.067,.014,dark,wood,.007);
          arc([[x-.103,y+.217,-.546],[x,y+.173,-.574],[x+.103,y+.217,-.546]],.012,brass);
        }
      }
    }
  });
  at(-19.47,0,5.488,0,()=>{
    box(0,.411,-.289,3.49,.771,.534,dark);
    box(0,.817,-.324,3.591,.077,.619,0xdccbb0,porcelain,.009);
    for(let i=0;i<6;i++){
      const x=-1.45+.58*i;
      box(x,.416,-.573,.562,.696,.051,walnut);
      box(x,.416,-.604,.496,.634,.021,maple);
      post(x,.671,-.631,.014,.146,brass,metal,'x');
    }
    for(const side of [-1,1]){
      const x=side*.801;
      mirror(x,1.741,-.117,1.23,1.157);
      at(x,.858,-.371,0,()=>{
        ao(0,0,0,.572,.469);
        form([[0,.002],[.125,.002],[.193,.033],[.231,.095],[.235,.143],[.222,.145],[.208,.088],[.152,.038],[.04,.019],[0,.019]],jade,porcelain,36);
        post(0,.021,0,.026,.004,brass);
        loop(0,.143,0,.231,.004,brass,metal,32);
        arc([[0,0,.255],[0,.311,.255],[0,.355,.192],[0,.352,.064],[0,.295,.035]],.014,brass);
        for(const s of [-1,1])post(.133*s,.033,.244,.025,.063,brass);
      });
      for(let k=0;k<3;k++)toiletries((1.201+k*.177)*side,.858,-.202,[0xa87877,white,0xa78e5f][k],.132+.086*random(),k===1);
    }
    box(0,.902,-.164,.404,.088,.219,red,porcelain,.012);
    box(0,.947,-.164,.413,.019,.223,0x65281c,porcelain,.006);
    post(0,.965,-.164,.014,.017,brass);
    at(-.02,.864,-.408,.41,()=>{
      box(0,.002,0,.215,.01,.031,hinoki,wood,.004);
      for(let i=0;i<24;i++)box(-.1+i*.0086,.002,-.035,.004,.008,.074,hinoki);
    });
    for(let i=0;i<2;i++)at(-1.334,.862,-.424+.065*i,-.14,()=>{
      post(0,0,0,.005,.268,brass,metal,'x');
      oval(.13,.014,0,.024,.024,.024,i?red:jade,porcelain);
    });
  });

  at(-16.97,0,.714,PI/2,()=>{
    ao(0,0,-.493,.667,1.021);
    box(0,.408,-.155,.455,.808,.272,white,porcelain,.056);
    box(0,.818,-.16,.465,.045,.291,white,porcelain,.021);
    post(0,.845,-.117,.034,.011,brass);
    box(0,.197,-.476,.34,.393,.477,white,porcelain,.082);
    oval(0,.316,-.544,.222,.116,.326,white,porcelain);
    oval(0,.402,-.544,.228,.043,.331,white,porcelain);
    box(0,.385,-.288,.34,.091,.091,white,porcelain,.021);
    box(1.194,.801,-.74,.101,.104,.238,walnut,wood,.013);
    post(1.119,.726,-.74,.078,.167,white,dry,'z');
    box(1.066,.622,-.74,.013,.121,.165,white,dry);
    mirror(-.009,1.336,-.089,.466,.56);
  });
  finish();
}
