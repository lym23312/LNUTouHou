import type { Grain } from './grain';

export function torii(): Grain[] {
  const dots: Grain[] = [];
  const put = (x:number, y:number, z:number, ink:number, sway=0) => dots.push({x,y,z,ink,sway});
  const rise = (x:number) => .109 * (Math.abs(x) / .864) ** 2.8;
  const axis = (y:number) => .53 - .08*y;

  function beam(base:number, rows:number, halfWidth:number, flare:number, depth:number, light:number) {
    const curved = flare > 0;
    for (let j=0; j<rows; j++) {
      const top = j===rows-1;
      const width = halfWidth + flare*j/(rows-1);
      const count = Math.round(width/.0145);
      const line = base + .014*j;
      for (let i=-count; i<=count; i++) {
        const x = i*width/count;
        const y = line + (curved ? rise(x) : 0);
        if (!curved && Math.abs(Math.abs(x)-axis(y)) < .064) continue;
        put(x,y,depth,top ? .98 : light + .16*j/rows - .07*x);
        if (i%2===0 || top) put(x,y,-depth,top ? .42 : .23);
      }
      for (const side of [-1,1]) {
        for (let k=-3; k<=3; k++) {
          put(side*width,line + (curved ? rise(width) : 0),k*depth/4,side<0 ? .47 : .29);
        }
      }
    }
  }
  beam(.606,6,.805,.059,.109,.71);
  beam(.536,5,.728,.05,.079,.43);
  beam(.29,6,.719,0,.044,.61);

  for (const side of [-1,1]) {
    for (let j=0; j<=87; j++) {
      const y = -.692 + .014*j;
      const plinth = j<11;
      const band = j<2 || j===10 || j===85 || j===87;
      const radius = plinth ? (j<2 ? .108 : .089) : j>=85 ? .094 : .070 - .009*y;
      const cx = side*axis(y);
      const half = Math.round(radius/.014);
      for (let i=-half; i<=half; i++) {
        const u = i/half;
        const v = Math.sqrt(1-u*u);
        const light = .31 + .59*Math.max(0,.83*v-.55*u);
        put(cx+u*radius,y,v*radius,band ? .85 : plinth ? light*.56 : light);
        if (i%2===0 && v>0) put(cx+u*radius,y,-v*radius,.25-.09*u);
      }
    }
  }

  for (let j=0; j<14; j++) {
    for (let i=-5; i<=5; i++) {
      const edge = Math.abs(i)===5 || j===0 || j===13;
      put(i*.014,.366+j*.013,edge ? .103 : .082,edge ? .91 : .24);
    }
  }

  const sag = (x:number) => .14 + .46*x*x;
  for (let i=-56; i<=56; i++) {
    const x = i*.0088;
    const r = .0175-.035*x*x;
    for (let k=0; k<3; k++) {
      const a = .64*i + k*2*Math.PI/3;
      put(x,sag(x)+r*Math.cos(a),.045+r*Math.sin(a),.65+.27*Math.cos(a),.25-x*x);
    }
  }

  for (const x of [-.352,-.123,.123,.352]) {
    for (let fold=0; fold<4; fold++) {
      const back = fold%2===1;
      for (let j=0; j<4; j++) {
        const t = j/4;
        const bend = back ? 1-t : t;
        const drop = (fold+t)*.042;
        for (let i=-2; i<=2; i++) {
          put(x + .30*drop - .038*bend + .012*i, sag(x)-.02-drop-.004*i,
              .052+.042*bend+.004*i, back ? .58 : .97, .35 + .65*(fold+t)/3.75);
        }
      }
    }
  }

  for (let j=0; j<3; j++) {
    for (let i=-52; i<=52; i++) {
      const x = .015*i;
      const fade = 1 - (x/.8)**2;
      if (Math.cos(i*1.76+j*6.8) > .9*fade) continue;
      put(x,-.716-j*.035,.072*j-.009,.14+.31*fade-.05*j);
    }
  }
  return dots;
}
