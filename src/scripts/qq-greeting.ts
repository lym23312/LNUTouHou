import { matchDots, sampleDots, type Dot } from './dot-shapes';
import { canvasSans } from './canvas-fonts';

const columns = 160, rows = 64, sampling = 4;
export const greetingDuration = 1950;
const { sin, cos, PI } = Math;

function smooth(start:number, end:number, value:number) {
  const t = Math.max(0, Math.min(1, (value-start)/(end-start)));
  return t*t*(3-2*t);
}

function penguinInk(x:number, y:number) {
  const eye = Math.hypot((Math.abs(x)-.096)/.078,(y-.245)/.094);
  if (eye<1) return eye<.42 ? .025 : 1;
  if (Math.hypot(x/.19,(y-.37)/.043)<1) return 1;
  if (Math.abs(y-.47+.06*x)<.037) return .17;
  if (y>.92) return Math.abs(x)<.04 ? .15 : .96;
  if (Math.hypot(x/.235,(y-.665)/.215)<1) return .97;
  return .55;
}

export function createGreeting(source: HTMLElement) {
  const logo = source.querySelector('img')!;
  const mask = document.createElement('canvas');
  mask.width = columns * sampling;
  mask.height = rows * sampling;
  const brush = mask.getContext('2d', { willReadFrequently:true })!;
  brush.scale(sampling, sampling);
  const base = parseFloat(getComputedStyle(source).fontSize);

  const forms = ['[data-qq-brand]', '[data-qq-welcome]'].map((selector, i) => {
    const field = source.querySelector<HTMLElement>(selector)!;
    const label = field.querySelector('span') ?? field;
    const style = getComputedStyle(label);
    const text = field.textContent!.trim();
    const size = (i === 0 ? 26 : 22) * parseFloat(style.fontSize) / base;
    const family = label.style.fontFamily ? style.fontFamily : canvasSans(text);
    const weight = label.style.fontWeight || (i === 0 ? '700' : '600');
    const icon = i === 0 && logo.naturalWidth > 0;
    const ratio = icon ? logo.naturalWidth / logo.naturalHeight : 0;
    const iconHeight = icon ? Math.round(Math.min(30,26/ratio)) : 0;
    const iconWidth = Math.round(iconHeight * ratio);
    const prefix = icon ? iconWidth + 5 : 0;
    brush.clearRect(0,0,columns,rows);
    brush.font = weight + ' ' + size + 'px ' + family;
    const width = brush.measureText(text).width;
    const fit = Math.min(1, (columns-16-prefix)/Math.max(1,width), 40/size);
    brush.font = weight + ' ' + size*fit + 'px ' + family;
    const metrics = brush.measureText(text);
    const x = Math.round((columns-prefix-metrics.width)/2);
    const y = (rows+metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2;
    if (icon) brush.drawImage(logo,x,(rows-iconHeight)/2,iconWidth,iconHeight);
    brush.fillText(text, x+prefix, y);
    const dots = sampleDots(brush,sampling);
    if (icon && logo.getAttribute('src')==='/icons/qq.svg') {
      for (const dot of dots) {
        const u = (dot.x+.5-x)/iconWidth;
        if (u<=1) dot.z *= penguinInk(u-.5,(dot.y+.5-rows/2)/iconHeight+.5);
      }
    }
    return { text, family, weight, color:style.color, dots };
  });
  const [a,b] = matchDots(forms.map(f=>f.dots),columns,rows);
  const particles = a.map((start,i)=>trajectory(start,b[i],i));
  return {
    labels: forms.map(f=>f.text),
    fonts: forms.map(({ text, family, weight }) => ({ text, family, weight })),
    draw(ctx:CanvasRenderingContext2D, progress:number) {
      ctx.setTransform(ctx.canvas.width/columns,0,0,ctx.canvas.height/rows,0,0);
      paint(ctx,particles,forms[0].color,forms[1].color,progress);
    },
  };
}

function trajectory(start:Dot, end:Dot, index:number) {
  const seed = (index*.61803398875)%1;
  const spread = (index*.754877666)%1;
  const x = (end.x+.5-columns/2)/(columns/2);
  const lane = start.y+seed*7 < rows/2+3.5 ? 0 : PI;
  return {
    start, end,
    delay: .08*Math.abs(x) + .06*seed,
    finish: .82 + .12*(.5+x*.5) + .06*spread,
    phase: lane + 3.6*x + (seed-.5)*.84,
    depth: .72 + .46*spread,
    grain: .82 + .18*seed,
  };
}

type Particle = ReturnType<typeof trajectory>;

function paint(ctx:CanvasRenderingContext2D, particles:Particle[], first:string, last:string, progress:number) {
  ctx.clearRect(0,0,columns,rows);
  ctx.fillStyle = first;
  if (first!==last) {
    const ink=ctx.createLinearGradient(0,0,columns,0);
    const edge=smooth(.22,.86,progress)*1.3;
    ink.addColorStop(Math.max(0,edge-.3),last);
    ink.addColorStop(Math.min(1,edge),first);
    ctx.fillStyle=ink;
  }
  for (const {start,end,delay,finish,phase,depth,grain} of particles) {
    const t = (progress-delay)/(finish-delay);
    const pull = sin(PI*smooth(0,.23,t));
    const travel = smooth(.085,.885,t);
    const lift = sin(PI*travel);
    const theta = phase - 4.2*travel;
    const z = cos(theta)*depth;
    const landing = smooth(.73,1,t);
    const settle = sin(2*PI*landing)*(1-landing);
    const ax = start.x+.5-columns/2, ay = start.y+.5-rows/2;
    const bx = end.x+.5-columns/2, by = end.y+.5-rows/2;

    const x = ax + (bx-ax)*travel - ax*.19*pull + lift*(.15*bx+6*z) + (bx-ax)*.08*settle;
    const y = (ay+(by-ay)*travel)*(1-.66*lift) - ay*.19*pull
      + lift*(16*depth*sin(theta)+3*sin(phase*2.7)) + by*.19*settle;
    const coverage = start.z + (end.z-start.z)*travel;
    const alpha = coverage*(1-.52*lift) + lift*(.34+.23*z);
    const radius = .405 + .048*pull + .117*lift*z + .073*settle;
    ctx.globalAlpha = Math.min(1,alpha*grain);
    ctx.beginPath();
    ctx.arc(columns/2+x,rows/2+y,radius,0,2*PI);
    ctx.fill();
  }
}
