import { revealManualTexts } from '../titles';
import { savedPosition } from '../page-history';

let stopStrip: (() => void) | null = null;
let run = 0;
let stopFitting: (()=>void) | undefined;

function fitTitle(root:Element) {
  const heading=root.querySelector<HTMLElement>('.p-home-mv__titles .title')!;
  const field=heading.querySelector<HTMLElement>('input,.c-text-reveal')!;
  const measure=document.createElement('canvas').getContext('2d')!;
  const fit=()=>{
    const style=getComputedStyle(field);
    const text=field instanceof HTMLInputElement ? field.value || field.placeholder
      : field.querySelector('.c-text-reveal__label')!.textContent!;
    const scale=parseFloat(field.style.fontSize || '100')/100;
    measure.font=style.fontWeight+' 100px '+style.fontFamily;
    measure.fontKerning='none';
    const width=measure.measureText(text).width * scale - Array.from(text).length*5.8;
    const limit=Math.min((heading.clientWidth-8)*100/Math.max(1,width),innerHeight*.17/scale);
    heading.style.setProperty('--headline-limit', Math.max(1,limit)+'px');
  };
  const observer=new ResizeObserver(fit);
  observer.observe(heading);
  field.addEventListener('headline-change',fit);
  document.fonts.ready.then(()=>{if(heading.isConnected)fit();});
  fit();
  return ()=>{
    observer.disconnect();
    field.removeEventListener('headline-change',fit);
  };
}

export async function setupHomeEditor(root: HTMLElement) {
  if (!root.querySelector('#webgl')) return;
  fitTitle(root);
  const { startHomeStrip } = await import('../webgl/home-strip');
  startHomeStrip({ editing: true });
}

const startStrip = async (revisit: boolean) => {
  const id = ++run;
  const initialSlide = savedPosition()?.slide;
  const { startHomeStrip } = await import('../webgl/home-strip');
  if (id === run) stopStrip = startHomeStrip({ revisit, initialSlide });
};

export const home = {
  enter() {
    const section = document.querySelector('.p-home-mv');
    if (!section) return;
    stopFitting = fitTitle(section);
    const root = document.documentElement;
    const firstVisit = root.getAttribute('data-home-intro') === '';
    if (firstVisit) root.setAttribute('data-home-intro', 'play');
    revealManualTexts(section);
    startStrip(!firstVisit);
  },
  leave() {
    run += 1;
    stopFitting?.();
    stopStrip?.();
    stopStrip = null;
  },
};
