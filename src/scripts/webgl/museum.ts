import * as T from 'three';
import { createFrameLimiter } from './frame-limiter';
import { buildMuseum, nextFrame, refreshPlaque } from './museum-room';
import { landscapeFar, lightAssets } from './museum-light';
import { height, upper } from './museum-plan';
import { areaAt, cameraPath, hiddenBehindWall, nearestFloor, stairExit, views, walkStep, type Pose } from './museum-paths';
import { cameraFilm } from './museum-film';
import { outdoors, trailLevel } from './museum-trail';

export type MuseumPosition = { pose: Pose; reading: boolean; walking: boolean };

interface Visit {
  room: HTMLElement;
  stage: HTMLElement;
  index: number;
  original: (src:string)=>HTMLImageElement;
  show: (index: number, keepView?:boolean) => void;
  inspect: () => void;
  onArea: (area:number) => void;
  onVisit: (area:number) => void;
  startArea: number;
  resume?: MuseumPosition;
  replacePicture?: (id:string)=>void;
  replace?: (index:number) => void;
  busy: () => boolean;
  routeSignal: AbortSignal;
}

const { sin, cos, atan2, hypot, max, min } = Math;
const { damp, clamp, degToRad, radToDeg } = T.MathUtils;
const shortest = (a: number) => atan2(sin(a),cos(a));
const eye = 1.54;

export async function enterMuseum({room, stage, index, original, show, inspect, replace, onArea, onVisit, startArea, resume, replacePicture, busy, routeSignal}: Visit) {
  const canvas = stage.querySelector<HTMLCanvasElement>('canvas')!;
  const thumbs = Array.from(room.querySelectorAll<HTMLImageElement>('.art-rail img'));
  const cover = room.querySelector<HTMLImageElement>('[data-journal-cover]')!;
  const gl = canvas.getContext('webgl2', {antialias:false, alpha:false});
  if (!gl?.getExtension('EXT_color_buffer_float')) {
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }
  const renderer = new T.WebGLRenderer({canvas, context:gl});
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(57,1,.075,landscapeFar);
  const captions=Array.from(room.querySelectorAll<HTMLElement>('.art-base [data-caption]'));
  const controller = new AbortController();
  const { signal } = controller;
  routeSignal.addEventListener('abort',()=>controller.abort(),{once:true});
  const source=room.querySelector<HTMLImageElement>('.memo-source img')!;
  const pose={...(resume?.pose ?? views[startArea])};
  const entryArea=areaAt(pose);
  cover.loading='eager';
  if(entryArea===9)source.loading='eager';
  const assets=lightAssets(signal);
  const finishes=assets.interior();
  const {frames,textures:previews,plaques,surfaces,papers,memo,stations,dust,floor,sun,exterior,
    surroundings,refineLighting,disposeEnvironment} =
    await buildMuseum(scene,thumbs,captions,renderer,assets,signal,source,cover).catch(error=>{
      controller.abort();
      assets.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      throw error;
    });
  const labels = replace && new MutationObserver(changes=>{
    const updated = new Set(changes.map(entry=>(entry.target instanceof Element ? entry.target : entry.target.parentElement)?.closest('[data-caption],.art-number b')));
    const numbers = room.querySelectorAll('.art-number b');
    captions.forEach((caption,i)=>{
      if(updated.has(caption) || updated.has(numbers[i])) refreshPlaque(plaques[i].material.map,i,caption,signal);
    });
  });
  labels?.observe(room.querySelector('.art-base')!,{subtree:true,characterData:true,childList:true,attributes:true,attributeFilter:['style']});
  const exhibits = surfaces;
  exhibits.push(...frames,...plaques,...papers,memo);
  const film=cameraFilm(renderer,scene,camera,sun);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const keys = new Set<string>();
  const ray = new T.Raycaster();
  const point = new T.Vector3();
  const desired = new T.Vector2();
  const cursor = new T.Vector2();
  const originals = new Map<number,T.Texture>();
  let textureTimer=0;
  const stick = room.querySelector<HTMLElement>('[data-stick]')!;
  let targetStick: number | null = null;
  let walking = true, disposed = false;
  let selected = index;
  let sway = 0, step = 0;
  let raf = 0, last = 0;
  let reading=false;
  let normalFov=55;
  let yawGoal=pose.yaw, pitchGoal=pose.pitch;
  let reportedArea=-1;
  let down: PointerEvent | null = null;
  let picked: number | undefined;
  let moving = false;
  let route: ((time: number) => void) | undefined;
  let elapsed = 0;
  let focused = true;
  const offset = new T.Vector2();
  const velocity = new T.Vector2();
  const right = new T.Vector2();
  const rays = new T.Vector2();

  function updateTextures(i: number) {
    clearTimeout(textureTimer);
    for(const [key,tex] of originals) {
      const steps = Math.abs(key-i);
      if (min(steps,frames.length-steps) > 1) {
        frames[key].material.map = previews[key];
        originals.delete(key);
        tex.dispose();
      }
    }
    if (originals.has(i)) return;
    textureTimer=window.setTimeout(async()=>{
      if (signal.aborted || selected!==i) return;
      const image=original(thumbs[i].dataset.original!);
      try { await image.decode(); }
      catch { return; }
      if (signal.aborted || selected!==i || originals.has(i))return;
      const tex=new T.Texture(image);
      tex.colorSpace=T.SRGBColorSpace;
      tex.anisotropy=min(8,renderer.capabilities.getMaxAnisotropy());
      tex.needsUpdate=true;
      originals.set(i,tex);
      frames[i].material.map=tex;
      floor.forceUpdate=true;
    },180);
  }

  let stageWidth=0,stageHeight=0;
  function reportArea() {
    const area=walking || route ? areaAt(pose) : stations[selected].area;
    if(area!==reportedArea) {
      if (reportedArea>=0 && walking && !route && !reading) onVisit(area);
      reportedArea=area;
      onArea(area);
    }
  }

  function setWalk(on:boolean) {
    walking=on;
    room.toggleAttribute('data-walk',on);
    if(!on) room.removeAttribute('data-away');
    room.querySelector('[data-explore]')!.setAttribute('aria-pressed',String(on));
  }

  function resize() {
    const w=stage.clientWidth,h=stage.clientHeight;
    if (!w || !h || (w===stageWidth && h===stageHeight)) return;
    stageWidth=w;
    stageHeight=h;
    camera.aspect=w/h;
    normalFov=clamp(radToDeg(2*Math.atan(.55/camera.aspect)),55,105);
    camera.fov=normalFov;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(min(devicePixelRatio,1.8,Math.sqrt(2400000/(w*h))));
    renderer.setSize(w,h,false);
    film.resize();
    const reflectionScale=min(.55,Math.sqrt(540000/(w*h)));
    floor.getRenderTarget().setSize(Math.ceil(w*reflectionScale),Math.ceil(h*reflectionScale));
    floor.forceUpdate=true;
    if (!walking) {
      const target=viewPainting(selected);
      if(route) travel(target,false);
      else Object.assign(pose,target);
    }
  }

  function viewPainting(i:number):Pose {
    const s=stations[i];
    const tan=Math.tan(degToRad(normalFov*.5));
    const distance=min(s.area===3 ? 3.36 : 4,max(2.38,(s.h*.5+.62)/tan,(s.plaqueX+.24)/(tan*camera.aspect))+.227);
    const side=min(.21,.12/camera.aspect);
    return {
      x:s.x-sin(s.angle)*distance+cos(s.angle)*side,
      z:s.z+cos(s.angle)*distance+sin(s.angle)*side,
      y:s.area===1?upper:0, yaw:s.angle, pitch:atan2(height-eye,distance-.227),
    };
  }

  function select(i:number, notify=true) {
    if(selected!==i && notify)show(i,true);
    selected=i;
  }

  function travel(to:Pose, free:boolean, arrival=false) {
    visiblePainting=-1;
    setWalk(free);
    if (free) room.setAttribute('data-away','');
    release();
    velocity.set(0,0);
    keys.clear();
    const path=cameraPath({...pose},to);
    const start=performance.now();
    const duration=reduced?0:arrival?1120:min(6800,
      max(720+path.length*112+path.turn*145,470+path.turn*590));
    route=now=>{
      const t=duration?clamp((now-start)/duration,0,1):1;
      const ramp=path.length>9 ? .18 : .43;
      const s=t<ramp ? .5*t*t/ramp : t>1-ramp ? 1-ramp-.5*(1-t)**2/ramp : t-.5*ramp;
      Object.assign(pose,path.sample(s/(1-ramp)));
      yawGoal=pose.yaw;
      pitchGoal=pose.pitch;
      if(t===1)route=undefined;
    };
    route(start);
    reportArea();
  }

  function setReading(value:boolean) {
    reading=value;
    room.toggleAttribute('data-reading',value);
  }
  function inspectPaper() {
    if(reading) { visit(2); return; }
    setReading(true);
    travel({x:-10.905,y:0,z:-2.91,yaw:-.156,pitch:-.773},true);
  }
  room.querySelector('[data-close-paper]')!.addEventListener('click',()=>visit(2),{signal});

  function focus(i:number, arrival=false) {
    setReading(false);
    select(i,false);
    updateTextures(i);
    const target=viewPainting(i);
    if (arrival) {
      const {yaw}=target;
      const approach=nearestFloor({
        x:target.x-cos(yaw)*.86-sin(yaw)*.4, y:target.y,
        z:target.z-sin(yaw)*.86+cos(yaw)*.4,
      });
      Object.assign(pose,approach,{yaw:yaw+.15,pitch:target.pitch+.05});
    }
    travel(target,false,arrival);
  }

  function visit(area:number) {
    setReading(false);
    const target=stations.findIndex(s=>s.area===area);
    if(target!==-1 && stations[selected].area!==area)select(target);
    onVisit(area);
    travel(views[area],true);
  }

  function takeControl() {
    if (!walking || route) onVisit(areaAt(pose));
    setReading(false);
    route=undefined;
    if (!walking)setWalk(true);
  }

  function key(event:KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing) return;
    if (event.target instanceof Element && event.target.closest('select, input, textarea, [data-edit], #edit-tools'))return;
    if (busy() || event.altKey || event.metaKey || event.ctrlKey) return;
    if (reading && event.code==='Escape') { event.preventDefault(); visit(2); return; }
    if (!['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight'].includes(event.code))return;
    event.preventDefault();
    if (!event.code.startsWith('Shift')) takeControl();
    keys.add(event.code);
  }

  function aim(e:PointerEvent) {
    const rect=canvas.getBoundingClientRect();
    rays.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(rays,camera);
    const hit=ray.intersectObjects(exhibits,false)[0];
    if(hit && hiddenBehindWall(camera.position,hit.point))return;
    if(hit) {
      const data=hit.object.userData;
      if(data.journal)return {journal:true};
      if(data.exit)return {exit:true};
      if(data.memo)return {memo:true};
      if(data.newspaper)return {paper:true};
      if(data.plaqueIndex!==undefined)return {index:data.plaqueIndex as number,plaque:true};
      if(data.index!==undefined)return {index:data.index as number,plaque:false};
    }
    if(e.pointerType==='touch'){
      for(const plaque of plaques) {
        plaque.getWorldPosition(point);
        if(hit && point.distanceTo(camera.position)>hit.distance+1)continue;
        if(hiddenBehindWall(camera.position,point))continue;
        point.project(camera);
        if(point.z<1 && point.z>0 && hypot((point.x-rays.x)*rect.width,(point.y-rays.y)*rect.height)<44) {
          return {index:plaque.userData.plaqueIndex as number,plaque:true};
        }
      }
    }
    if(hit && (hit.object===floor || hit.object.userData.stair || hit.face?.normal.y>0)) {
      return {surface:hit.point,stair:!!hit.object.userData.stair};
    }
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0 || !e.isPrimary || busy())return;
    picked=undefined;
    down=e;
    moving=false;
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({preventScroll:true});
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    if(!down) {
      if(e.pointerType==='mouse') {
        const hit=aim(e);
        canvas.style.cursor = hit?.journal ? 'pointer' : reading ? 'zoom-out' : !hit ? 'grab' : hit.paper || hit.memo ? 'zoom-in' : 'pointer';
        if (!reduced) cursor.copy(rays);
      }
      return;
    }
    if(down.pointerId!==e.pointerId)return;
    const dx=e.clientX-down.clientX,dy=e.clientY-down.clientY;
    if(!moving && hypot(dx,dy)<6)return;
    moving=true;
    takeControl();
    const rate=Math.PI/max(430,canvas.clientWidth*1.5);
    yawGoal-=dx*rate;
    pitchGoal=clamp(pitchGoal+dy*rate,-.93,1.28);
    canvas.style.cursor='grabbing';
    down=e;
  },{signal});
  canvas.addEventListener('pointerup',e=>{
    if(!down || down.pointerId!==e.pointerId)return;
    down=null;
    canvas.style.cursor='grab';
    if(moving)return;
    const hit=aim(e);
    if(hit?.journal){
      if(replacePicture) replacePicture(cover.dataset.picture!);
      else room.querySelector<HTMLAnchorElement>('[data-journal-link]')!.click();
      return;
    }
    if(reading || hit?.paper){inspectPaper();return;}
    if(!hit)return;
    if(hit.exit){
      visit(outdoors(pose.x,pose.z)?6:12);
      return;
    }
    if(hit.memo){
      if (replacePicture) replacePicture(source.dataset.picture!);
      else visit(areaAt(pose)===9 ? 2 : 9);
      return;
    }
    if(hit.surface) {
      const target=hit.stair?stairExit(pose):{...nearestFloor(hit.surface),yaw:pose.yaw,pitch:.04};
      travel(target,true);
      return;
    }
    if (replace && !hit.plaque) { replace(hit.index); return; }
    picked=hit.index;
  },{signal});
  // Open after the canvas click so the same tap cannot hit a dialog control.
  canvas.addEventListener('click',()=>{
    const index=picked;
    picked=undefined;
    if(index===undefined || busy())return;
    if(index!==selected || walking) { show(index); focus(index); }
    inspect();
  },{signal});
  canvas.addEventListener('pointerleave',()=>cursor.set(0,0),{signal});
  canvas.addEventListener('pointercancel',()=>{down=null;},{signal});
  canvas.addEventListener('keydown',event=>{
    if (!busy() && (event.code==='Enter' || event.code==='Space')) {
      event.preventDefault();
      if(walking && areaAt(pose)===9) {
        if (replacePicture) replacePicture(source.dataset.picture!);
        else visit(2);
      }
      else if(reading || (walking && Math.abs(pose.x-views[2].x)<1.7 && Math.abs(pose.z-views[2].z)<1.2 && Math.abs(shortest(pose.yaw-views[2].yaw))<.54)) inspectPaper();
      else if(room.hasAttribute('data-away')) return;
      else if(replace) replace(selected);
      else inspect();
    }
  },{signal});
  function steer(e:PointerEvent) {
    const box=stick.getBoundingClientRect();
    desired.set(e.clientX-box.left-box.width/2,e.clientY-box.top-box.height/2).divideScalar(box.width*.35).clampLength(0,1);
    stick.style.setProperty('--stick-x',desired.x*28+'px');
    stick.style.setProperty('--stick-y',desired.y*28+'px');
  }
  function release() {
    targetStick=null;
    desired.set(0,0);
    stick.style.removeProperty('--stick-x');
    stick.style.removeProperty('--stick-y');
  }
  stick.addEventListener('pointerdown',e=>{
    if(busy())return;
    takeControl();
    targetStick=e.pointerId;
    stick.setPointerCapture(e.pointerId);
    steer(e);
  },{signal});
  stick.addEventListener('pointermove',e=>{if(e.pointerId===targetStick)steer(e);},{signal});
  stick.addEventListener('lostpointercapture',release,{signal});
  window.addEventListener('keydown',key,{signal});
  window.addEventListener('keyup',e=>keys.delete(e.code),{signal});
  window.addEventListener('blur',()=>{keys.clear();down=null;release();},{signal});
  const pressed=(code:string)=>Number(keys.has(code));
  let visiblePainting=-1;
  function walk(dt:number) {
    yawGoal+=dt*1.75*(pressed('KeyE')-pressed('KeyQ'));
    pose.yaw=damp(pose.yaw,yawGoal,18,dt);
    pose.pitch=damp(pose.pitch,pitchGoal,18,dt);
    const side=pressed('KeyD')-pressed('KeyA')+desired.x;
    const forward=pressed('KeyW')-pressed('KeyS')-desired.y;
    right.set(cos(pose.yaw)*side+sin(pose.yaw)*forward,sin(pose.yaw)*side-cos(pose.yaw)*forward);
    right.clampLength(0,1).multiplyScalar((keys.has('ShiftLeft') || keys.has('ShiftRight')) ? 4.6 : 2.55);
    velocity.lerp(right,1-Math.exp(-12*dt));
    const {x,z}=pose;
    Object.assign(pose,walkStep(pose,velocity.x*dt,0));
    Object.assign(pose,walkStep(pose,0,velocity.y*dt));
    const travelled=hypot(pose.x-x,pose.z-z);
    step+=travelled*4.7;
    sway=damp(sway,reduced?0:min(1,travelled*24),9,dt);
    const area=areaAt(pose);
    let nearest=selected,best=Infinity;
    for(let i=0;i<stations.length;i++) {
      const station=stations[i];
      if(station.area!==area)continue;
      const dx=station.x-pose.x,dz=station.z-pose.z;
      const score=Math.abs(shortest(atan2(dx,-dz)-pose.yaw))+.02*hypot(dx,dz);
      if(score<best) {best=score;nearest=i;}
    }
    const away=best>Math.min(.88,camera.aspect*.74+.24);
    room.toggleAttribute('data-away',away);
    if(!away && nearest!==selected)select(nearest);
    if(!away && nearest!==visiblePainting)updateTextures(nearest);
    visiblePainting=away ? -1 : nearest;
  }

  const shouldRender = createFrameLimiter();
  function draw(now:number) {
    raf=requestAnimationFrame(draw);
    if(document.hidden || busy() || !focused || gl.isContextLost()) {
      last=now;
      keys.clear();
      return;
    }
    const active = route || down || keys.size || velocity.lengthSq()>.002 || desired.lengthSq();
    if(!active && now-last<1000/(reduced?10:30))return;
    if(!shouldRender(now))return;
    const dt=min(.25,(now-last)*.001);
    last=now;
    if(!reduced)elapsed+=dt;
    if(route)route(now);
    else if (walking && !reading) {
      const steps=max(1,Math.ceil(dt/.05));
      for(let i=0;i<steps;i++)walk(dt/steps);
    }
    reportArea();
    if(disposed || routeSignal.aborted)return;
    if(walking || route)offset.multiplyScalar(Math.exp(-5*dt));
    else offset.lerp(cursor,1-Math.exp(-5*dt));
    const side=offset.x*.12;
    const {x,y,z,yaw,pitch}=pose;
    const fov=reading ? clamp(radToDeg(2*Math.atan(.39/camera.aspect)),48,93) : normalFov;
    if(Math.abs(camera.fov-fov)>.002) {
      camera.fov=reduced?fov:damp(camera.fov,fov,7,dt);
      camera.updateProjectionMatrix();
    }
    camera.position.set(x+cos(yaw)*side,y+trailLevel(x,z)+eye+offset.y*.045+.022*sway*sin(step*2),z+sin(yaw)*side);
    camera.rotation.set(pitch-offset.y*.008,-yaw+side*.17,0,'YXZ');
    dust.position.y=sin(elapsed*.33)*.18;
    dust.rotation.y=elapsed*.02;
    exterior(elapsed);
    film.render();
  }
  resize();
  if(resume && !resume.walking)focus(index);
  else if(!resume && room.dataset.arrival==='focus')focus(index,true);
  else {
    select(index,false);
    setWalk(true);
    if(resume?.reading)setReading(true);
    room.setAttribute('data-away','');
    reportArea();
  }
  const stageSize = new ResizeObserver(resize);
  stageSize.observe(stage);
  const observer=new IntersectionObserver(([entry])=>{focused=entry.isIntersecting;});
  observer.observe(canvas);
  function releaseGraphics(contextLost?:Event) {
    const resources = new Set<{dispose:()=>void}>([...previews,...originals.values()]);
    scene.traverse(item=>{
      if (item.geometry) resources.add(item.geometry);
      if (item.material) {
        resources.add(item.material);
        if(item.material.map)resources.add(item.material.map);
      }
      if (item.isInstancedMesh)resources.add(item);
    });
    floor.getRenderTarget().dispose();
    film.dispose();
    sun.shadow.dispose();
    disposeEnvironment();
    assets.dispose();
    if(contextLost) for(const preview of previews)resources.delete(preview);
    resources.forEach(r=>r.dispose());
  }
  canvas.addEventListener('webglcontextlost',releaseGraphics,{signal});
  const outside=entryArea===8 || entryArea>=12;
  const details=(async()=>{
    if(!outside) await nextFrame(signal);
    source.loading='eager';
    await surroundings();
  })().catch(error=>{
    if(!signal.aborted)console.warn('室外景物未能载入。',error);
  });
  if(outside) await details;
  if(signal.aborted) {
    dispose();
    return null;
  }
  try {
    draw(performance.now());
  } catch (error) {
    dispose();
    throw error;
  }
  void nextFrame(signal).then(async()=>{
    await Promise.all([finishes,details,assets.horizon()]);
    await nextFrame(signal);
    if(!gl.isContextLost())refineLighting();
  }).catch(error=>{
    if(!signal.aborted)console.warn('展厅环境光未能更新。',error);
  });

  function dispose(){
    disposed=true;
    release();
    controller.abort();
    clearTimeout(textureTimer);
    cancelAnimationFrame(raf);
    observer.disconnect();
    stageSize.disconnect();
    labels?.disconnect();
    releaseGraphics();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return {
    position:():MuseumPosition|undefined=>route ? undefined : {pose:{...pose},reading,walking},
    go:(i:number)=>focus(i),
    toggle:()=>{
      if(walking) {
        show(selected);
        focus(selected);
      } else visit(stations[selected].area);
    },
    visit,
    dispose,
  };
}
