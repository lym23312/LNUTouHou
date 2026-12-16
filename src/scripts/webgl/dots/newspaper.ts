import { sampleDots } from '../../dot-shapes';
import type { Grain } from './grain';

export const masthead = {
  text: '文々。新聞',
  family: '"Noto Serif JP", "Yu Mincho", serif',
  weight: '400',
};

const { sin, cos, PI, abs, min } = Math;

function print(u:number, v:number) {
  const margin = min(u,1-u);
  if (margin < .083 || v < .08 || v > .92) return 0;
  if (v < .25) {
    if (abs(v - .223) < .009) return .94;
    if (u > .76) return 0;
    const pen = .134 + .015*sin(31*u) + .008*cos(64*u);
    return abs(v-pen) < .021 ? 1 : 0;
  }
  if (abs(u-.5) < .045) return 0;
  const col = u > .5 ? 1 : 0;
  const x = (u - .083 - .46*col)/.37;
  const row = Math.round((v-.294)/.073);
  if (row < 0 || row > 8 || (row === 4 && !col)) return 0;
  const length = row%4===3 ? .58 : .95 + .05*sin(row*5+col);
  if (x > length) return 0;
  const wave = .294 + row*.073 + .009*sin(15*x+row+col) + .004*cos(32*x-row);
  return abs(v-wave) < .0115 ? .95 : 0;
}

export function newspaper() {
  const dots:Grain[] = [];
  const leaves = [
    {x:-.067, y:.036, angle:.145},
    {x:.032, y:-.01, angle:-.026},
    {x:.078, y:-.065, angle:-.185},
  ];
  const width = 1.04, height = 1.33;
  const columns = 67, rows = 85;
  for (const [i, leaf] of leaves.entries()) {
    const above = leaves.slice(0,i);
    for (let j=0;j<=rows;j++) for (let k=0;k<=columns;k++) {
      const u=k/columns, v=j/rows;
      let a=(u-.5)*width, b=(.5-v)*height;
      const curl = Math.max(0,u+v-1.74);
      const fold = i===0 ? Math.max(0,u-v-.816) : 0;
      a-=fold*width + curl*curl*.67;
      b-=fold*height - curl*curl*.46;
      const x=leaf.x + a*cos(leaf.angle)-b*sin(leaf.angle);
      const y=leaf.y + b*cos(leaf.angle)+a*sin(leaf.angle);
      if (above.some(front=>{
        const dx=x-front.x,dy=y-front.y;
        const s=(dx*cos(front.angle)+dy*sin(front.angle))/width+.5;
        const t=.5-(-dx*sin(front.angle)+dy*cos(front.angle))/height;
        return s>-.008 && s<1.008 && t>-.006 && t<1.006 && s-t<.825;
      })) continue;
      const z=.056-.083*i+.045*cos(PI*u*1.64+.8*v)+.065*v+1.45*curl*curl+.19*fold;
      const edge = k===0 || j===0 || k===columns || j===rows;
      const paper=.55+.13*cos(PI*u*1.64+.8*v)-.09*v;
      let ink = i ? .29-.07*i+.06*sin(4*u+2*v) : paper*(1-.94*print(u,v));
      if (fold>0) ink=.76-.52*fold;
      if (edge) ink = [1,.73,.51][i];
      dots.push({ x, y, z, ink });
    }
  }
  return dots;
}

export function headline() {
  const scale=5, width=192, height=54;
  const canvas=document.createElement('canvas');
  canvas.width=width*scale;
  canvas.height=height*scale;
  canvas.lang='ja';
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
  ctx.scale(scale,scale);
  ctx.textAlign='center';
  const em=41;
  ctx.font=`${masthead.weight} ${em}px ${masthead.family}`;
  const bounds=ctx.measureText(masthead.text);
  const baseline=(height+bounds.actualBoundingBoxAscent-bounds.actualBoundingBoxDescent)*.5;
  ctx.lineWidth=.43;
  let left=(width-4.5*em)/2;
  for (const char of masthead.text) {
    const advance=char==='。' ? em/2 : em;
    const glyph=ctx.measureText(char);
    const center=left+(advance+glyph.actualBoundingBoxLeft-glyph.actualBoundingBoxRight)/2;
    ctx.strokeText(char,center,baseline);
    ctx.fillText(char,center,baseline);
    left+=advance;
  }
  return sampleDots(ctx,scale).map(dot=>({
    x: (dot.x+.5-width/2)/100,
    y: (height/2-dot.y-.5)/100,
    z: 0,
    ink:Math.pow(dot.z,.68),
  }));
}

