import type { Grain } from './grain';

const { sin, cos, abs, sqrt, PI } = Math;

export function fan(): Grain[] {
  const dots: Grain[] = [];
  const tilt = .235;
  const lengths = [.996,.912,.867,.783];
  const put = (x:number, y:number, z:number, ink:number, sway=0) =>
    dots.push({ x:x*cos(tilt)-y*sin(tilt)+.055, y:y*cos(tilt)+x*sin(tilt)-.126, z, ink, sway });
  for (let rib=-3; rib<=3; rib++) {
    const angle = rib*.458;
    const length = lengths[abs(rib)];
    for (let i=4; i<=72; i++) {
      for (let k=-12; k<=12; k++) {
        const side = k*.013;
        const r = length*i/72 + abs(side)*.57;
        const u = r/length;
        if (u>1) continue;
        const half = .165*sin(PI*u)**.72;
        if (abs(side)>half || (rib*Math.sign(side)<3 && abs(side)>.209*r)) continue;
        if (abs(k)>3 && (i===42+rib*2 || i===55-rib || (i===33-rib*3 && k<0))) continue;
        const bend = .023*sin(PI*u)*rib + .013*u*u;
        const x = r*sin(angle)+(side+bend)*cos(angle);
        const y = r*cos(angle)-(side+bend)*sin(angle);
        const z = .096*sin(PI*u) - .087*abs(side)/.165 - .012*abs(rib) + side*.23;
        const light = k===0 ? 1 : abs(k)===1 ? .18 : k<0 ? .78 : .48;
        const ink = light*(.78+.22*sin(PI*u))*(i%3===0 && k!==0 ? .71 : 1);
        put(x,y,z,ink,u*u);
      }
    }
  }
  for (let i=0;i<46;i++) {
    const collar = i<8 || i>39;
    const radius = i<8 ? .063-.003*i : i>39 ? .046 : .029;
    const n = Math.round(radius/.012);
    for (let j=-n;j<=n;j++) {
      const x = j/n;
      const z = sqrt(1-x*x);
      const light = .32 + .53*z - .2*x;
      put(x*radius,.052-i*.012,.01+z*radius,collar && i%3===1 ? 1 : light);
    }
  }
  const tip = .055+.49*sin(tilt);
  const end = -.126-.49*cos(tilt);
  for (let i=0;i<25;i++) {
    const a = PI*2*i/25;
    dots.push({x:tip+.032*sin(a),y:end-.044+.05*cos(a),z:.015*cos(a),ink:.78});
  }
  for (let k=-3;k<=3;k++) {
    for (let i=0;i<=12-abs(k);i++) {
      const t=i/12;
      dots.push({ x:tip+k*(.006+.009*t)+.037*t*t, y:end-.096-.151*t,
        z:.01*k+.024*sin(PI*t), ink:i===2 ? .99 : .72-.09*abs(k), sway:t });
    }
  }
  return dots;
}

export function broom(): Grain[] {
  const dots: Grain[] = [];
  const angle=.66;
  const put = (x:number,y:number,z:number,ink:number,sway=0) =>
    dots.push({x:x*cos(angle)-y*sin(angle)+.022, y:x*sin(angle)+y*cos(angle)+.015, z, ink, sway});
  const shaft = (x:number) => .029*sin(5*x+1)+.011*sin(12*x);
  for (let i=0;i<=97;i++) {
    const x=-.225+i*.0127;
    const radius=.029+.008*cos(6*x)+.008*cos(19*x);
    for(let j=-2;j<=2;j++){
      const u=j*.5, z=sqrt(1-u*u);
      put(x,shaft(x)+radius*u,radius*z+.031*sin(x*5), .43+.32*z+.26*u);
    }
  }
  for(let lock=-4;lock<=4;lock++) {
    for(let i=-2;i<=2;i++) {
      const u=(lock*5+i)/22;
      const phase=lock*2.39+i*1.84;
      const length=.66+.06*cos(lock*2.3)+.035*sin(phase)-.06*u*u;
      const root=.214+.009*cos(phase);
      const steps=Math.ceil(length/.0128);
      for(let j=0;j<=steps;j++) {
        const t=j/steps;
        const radius=.056+.206*(1-cos(PI*t))*.5;
        if ((radius<.114 && i%2!==0) || (radius<.076 && i!==0)) continue;
        const x=-root-length*t;
        const y=u*radius+.055*t*t-.029*sin(PI*t)+.018*sin(6*t+lock)*t+.008*sin(phase)*t*t;
        const z=.53*radius*sqrt(1-u*u)+.009*cos(i*1.25)+.014*sin(phase+t*5)*t;
        const ink=(.55+.19*cos(i*1.03)+.12*sin(lock*3.6)+.10*u)*(1-.37*t**4);
        put(x,y,z,ink,t*t);
      }
    }
  }
  for (let i=0;i<15;i++) {
    const x=-.175-i*.012;
    const radius=.048+.0025*i;
    const band=i<4 || i>9;
    for(let k=-5;k<=5;k++) {
      const u=k/5, z=sqrt(1-u*u);
      put(x+.012*u,radius*u,z*radius,band ? .61+.29*z+.14*u : .32);
    }
  }
  for (const side of [-1,1]) {
    for (let i=0;i<=34;i++) {
      const t=i/34;
      const a=sin(PI*t);
      for(let j=-2;j<=2;j++){
        const x=-.102-.072*a+.057*sin(2*PI*t)+j*.010;
        put(x,side*(.021+.155*a),.062+.041*cos(2*PI*t)+.008*j,.62+.26*cos(2*PI*t));
      }
    }
    for(let i=1;i<=29;i++){
      const t=i/29;
      const y=.02+.154*sin(t*2.35)+.053*t;
      for(let j=-2;j<=2;j++){
        if (i>27+abs(j)) continue;
        put(-.129-t*(side>0 ? .31 : .39),side*y+j*.012,.024*cos(t*6),.64+.22*sin(t*7+side),t);
      }
    }
  }
  for(const [x,y,r] of [[-.7,.12,.078],[-.52,.37,.043],[.2,.51,.055],[.68,-.11,.072],[.47,-.35,.045]]){
    const steps=Math.round(r/.011);
    for(let i=-steps;i<=steps;i++){
      const t=i/steps;
      const n=Math.round(2*(1-abs(t))**3);
      for(let j=-n;j<=n;j++){
        dots.push({x:x+r*t*.82,y:y+r*j*.16,z:-.13,ink:.97-.48*abs(t)});
        if(abs(i)>1) dots.push({x:x+r*j*.13,y:y+r*t*1.24,z:-.13,ink:.97-.48*abs(t)});
      }
    }
  }
  return dots;
}
