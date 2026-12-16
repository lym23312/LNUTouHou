import * as T from 'three';

export async function timberTexture(signal:AbortSignal) {
  const width=1024, height=512;
  const data=new Uint8Array(width*height*4);
  let state=17371;
  const random=()=>((state=Math.imul(1664525,state)+1013904223)>>>0)/4294967296;
  const {sin,cos,exp,sqrt,PI}=Math;
  const tau=PI*2;
  const knots=[[.21,.32,.08,.034],[.66,.73,.063,.039],[.83,.12,.04,.023]];
  const streaks=Float32Array.from({length:height},()=>random()-.5);
  let start=performance.now();
  for(let i=0;i<width;i++){
    if (i%32===0 && performance.now()-start>9) {
      await new Promise(resolve=>setTimeout(resolve,0));
      signal.throwIfAborted();
      start=performance.now();
    }
    const u=i/width, a=tau*u;
    const drift=.009*sin(a)+.004*cos(3*a)-.0013*cos(7*a);
    for(let j=0;j<height;j++){
      const v=j/height;
      let f=v+drift*sin(11*tau*v)+.004*sin(tau*v*5+a*2)+.0017*sin(3*a+31*v);
      let heart=0;
      for(const [x,y,w,h] of knots) {
        const dx=(u-x)/w,dy=(v-y)/h;
        const d=dx*dx+dy*dy;
        if(d>14)continue;
        f-=.07*dy*exp(-.68*d);
        heart+=exp(-2*d)*(.21+.15*cos(sqrt(d)*19));
      }
      const waves=f*88+.41*sin(3*tau*f+a)+.22*cos(13*tau*f);
      const fine=cos(waves*tau);
      const fibre=streaks[(Math.floor(f*height)+height)%height];
      const pores=random()-.5;
      const base=.53-.13*Math.pow((1+fine)*.5,6)+.052*sin(18*tau*f)
        +.081*fibre+.052*sin(43*tau*f)+.088*pores-heart;
      const k=(j*width+i)*4;
      data[k]=255*T.MathUtils.clamp(base,0,1);
      data[k+1]=128+38*sin(19*tau*f)+18*cos(a*6+27*v)+55*fibre+25*pores;
      data[k+2]=128+20*sin(tau*waves)+39*fibre+32*pores;
      data[k+3]=255;
    }
  }
  const map=new T.DataTexture(data,width,height);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=8;
  map.needsUpdate=true;
  return map;
}

