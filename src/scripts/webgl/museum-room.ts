import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { floorMirror, eveningSky, landscapeFar, plaster, footprint,
  interiorMaterial, sunLight, sunUniforms, sunGLSL, type LightAssets } from './museum-light';
import { museumSun } from './museum-bounce';
import { panelWidth, panelTop, height, mounts, upper, main, study } from './museum-plan';
import { kitchen } from './aya-kitchen';
import { privateRooms } from './aya-private';
import { noticeboard } from './aya-notice';
import { washroom } from './aya-wash';
import { darkroom } from './aya-darkroom';
import { buildDesk } from './aya-desk';
import { furnish } from './museum-furniture';
import { architecture } from './museum-architecture';
import { afterCanvasFonts, canvasSans } from '../canvas-fonts';
import { textureFromPicture } from './picture-texture';

const { min } = Math;

function layoutStation(image:HTMLImageElement,i:number) {
  const width = Number(image.dataset.width) || image.naturalWidth;
  const height = Number(image.dataset.height) || image.naturalHeight;
  const dryRoom = mounts[i].area===3;
  const scale = min((dryRoom?2.02:2.64) / width, (dryRoom?1.5:1.79) / height);
  const w = scale * width;
  const plaqueX = min(w / 2 + .32, panelWidth / 2 - .21);
  return { ...mounts[i], w, h: scale * height, plaqueX };
}

function paper(width: number, height: number, draw?: (c: CanvasRenderingContext2D) => void) {
  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  draw?.(surface.getContext('2d')!);
  const texture = new T.CanvasTexture(surface);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function refreshPlaque(map:T.CanvasTexture, index:number, caption:HTMLElement, signal:AbortSignal) {
  const ctx=map.image.getContext('2d')!;
  const number = caption.closest('.art-base')!.querySelectorAll<HTMLElement>('.art-number b')[index];
  function line(field:HTMLElement, size:number, baseline:number) {
    const span = field.querySelector('span') ?? field;
    const text = span.textContent!;
    const fallback = field === number ? canvasSans(text) : '"Noto Serif JP", "LNU Reading", serif';
    const family = span.style.fontFamily ? getComputedStyle(span).fontFamily : fallback;
    const scale = parseFloat(span.style.fontSize || '100') / 100;
    const weight = span.style.fontWeight || (field === number ? '700' : '400');
    const color = span.style.color || (field === number ? '#232425' : '#332a25');
    return { text, family, weight, color, baseline, size:min(size*scale,66) };
  }
  const lines = [
    line(number,53,94),
    line(caption.querySelector<HTMLElement>('.art-credit')!,64,253),
  ];
  function draw() {
    ctx.fillStyle = '#ecece8';
    ctx.fillRect(0, 0, 720, 360);
    ctx.fillStyle = '#232425';
    ctx.fillRect(42, 132, 635, 2);
    for (const entry of lines) {
      ctx.font = `${entry.weight} ${entry.size}px ${entry.family}`;
      ctx.fillStyle = entry.color;
      ctx.fillText(entry.text,40,entry.baseline,640);
    }
    map.needsUpdate = true;
  }
  draw();
  const version = map.version;
  afterCanvasFonts(lines, signal, () => {
    if (map.version === version) draw();
  });
}

function printMaterial(thumb:T.Texture) {
  const material = new T.MeshStandardMaterial({map:thumb,roughness:.84});
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 ink=clamp(diffuseColor.rgb*.935,0.,.955);
      vec3 b=.59*ink-.03;
      vec3 a=2.51-2.43*ink;
      vec3 exposure=(b+sqrt(b*b+.56*a*ink))/(2.*a);
      vec2 inset=min(vMapUv,1.-vMapUv);
      float edge=smoothstep(0.,.013,min(inset.x,inset.y));
      outgoingLight=exposure*(.836+.125*vMapUv.y)*(.72+.28*edge)+.002;
      outgoingLight+=.21*reflectedLight.directDiffuse+.5*reflectedLight.directSpecular;
      gl_FragColor=vec4(outgoingLight,0.);`);
  };
  return material;
}

function motes(sun:T.DirectionalLight) {
  const seeds = new Float32Array(1200*3);
  for(let i=0;i<seeds.length;i+=3) {
    const bounds = i%4 === 0 ? study : main;
    seeds[i]=bounds.west+Math.random()*(bounds.east-bounds.west);
    seeds[i+1]=Math.random()*bounds.height;
    seeds[i+2]=bounds.north+Math.random()*(bounds.south-bounds.north);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(seeds,3));
  return new T.Points(geometry,new T.ShaderMaterial({
    uniforms:sunUniforms(sun),transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:sunGLSL+`
      varying float intensity;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        vec4 eye=viewMatrix*p;
        float lit=shadowAt((uSunMatrix*p).xyz);
        float seed=fract(position.x*85.73);
        float front=max(dot(normalize(p.xyz-cameraPosition),uSun),0.);
        intensity=(.009+lit*(.26+.88*pow(front,4.)))*(.25+.75*seed)*smoothstep(.24,1.,-eye.z);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((5.+seed*6.)/max(.5,-eye.z),1.,5.);
      }`,
    fragmentShader:`
      varying float intensity;
      void main(){
        vec2 r=2.*gl_PointCoord-1.;
        gl_FragColor=vec4(1.,.75,.45,intensity*exp(-4.*dot(r,r)));
      }`,
  }));
}

export async function nextFrame(signal:AbortSignal) {
  await new Promise<void>(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
  signal.throwIfAborted();
}

export async function buildMuseum(scene:T.Scene, previews:HTMLImageElement[], captions:HTMLElement[], renderer:T.WebGLRenderer, assets:LightAssets, signal:AbortSignal, source:HTMLImageElement, cover:HTMLImageElement) {
  const stations=previews.map(layoutStation);
  const floor = floorMirror(assets);
  const sun = sunLight(renderer);
  scene.add(sun, sun.target, eveningSky(assets.sky));
  const {plasterWall:wall,surfaces,bell} = architecture(scene,assets);
  await nextFrame(signal);
  const synth=furnish(scene);
  const simmer=kitchen(scene);
  privateRooms(scene);
  await nextFrame(signal);
  washroom(scene);
  darkroom(scene);
  const memo=noticeboard(scene,source,signal);
  const papers=buildDesk(scene,signal,cover);
  await nextFrame(signal);
  const deskLight=new T.PointLight(0xffcd88,.34,1.48,2);
  deskLight.position.set(-12,1.31,-4.13);
  scene.add(deskLight);
  const roomLight=new T.PointLight(0xffdbaf,13.5,7.5,2);
  roomLight.position.set(2.2,4.2,.21);
  scene.add(roomLight);
  const readingLight=new T.PointLight(0xffc883,1.9,3.4,2);
  readingLight.position.set(9.47,upper+1.49,6.25);
  scene.add(readingLight);
  const plasterWall = plaster(assets);
  const brass = new T.MeshStandardMaterial({color:0xb68b54,roughness:.37,metalness:.68});
  const dark = new T.MeshStandardMaterial({color:0x51301a, map:assets.wood, roughness:.46, metalness:.05});
  const slate = new T.MeshStandardMaterial({color:0x644329, map:assets.wood, roughness:.56});
  const mat=new T.MeshStandardMaterial({color:0xe5d9bf,roughness:.92});
  const shadow = paper(512,384,c=>{
    c.shadowColor='rgba(13,6,2,.95)';
    c.shadowBlur=14;
    c.shadowOffsetY=6;
    c.fillStyle='#211911';
    c.fillRect(30,28,452,328);
  });
  const penumbra = new T.MeshBasicMaterial({map:shadow,opacity:.68,transparent:true,depthWrite:false});
  const frames: T.Mesh[] = [];
  const textures: T.Texture[] = [];
  const plaques: T.Mesh[] = [];
  const trim = new Map<T.Material, T.BufferGeometry[]>();
  const tmp = new T.Object3D();
  function place(parent:T.Object3D, mat:T.Material, x:number, y:number, z:number, part:T.BufferGeometry) {
    tmp.position.set(x,y,z);
    tmp.updateMatrix();
    part.applyMatrix4(tmp.matrix.premultiply(parent.matrixWorld));
    if(!trim.has(mat)) trim.set(mat,[]);
    trim.get(mat)!.push(part);
  }
  function box(parent:T.Object3D, mat:T.Material, x:number, y:number, z:number, w:number, h:number, d:number) {
    place(parent,mat,x,y,z,new RoundedBoxGeometry(w,h,d,1,min(.005,w*.23,h*.23,d*.23)));
  }
  function border(parent:T.Object3D, material:T.Material, face:T.Mesh, width:number, depth:number) {
    const {x,y,z}=face.position;
    const w=face.scale.x*.5,h=face.scale.y*.5;
    const a=w+width,b=h+width;
    const rim=new T.Shape();
    rim.moveTo(-a,-b).lineTo(-a,b).lineTo(a,b).lineTo(a,-b).closePath();
    const opening=new T.Path();
    opening.moveTo(-w,-h).lineTo(w,-h).lineTo(w,h).lineTo(-w,h).closePath();
    rim.holes.push(opening);
    place(parent,material,x,y,z-depth,new T.ExtrudeGeometry(rim,{depth,bevelEnabled:false}));
  }
  const plane = new T.PlaneGeometry(1,1);
  function panel(parent:T.Object3D,mat:T.Material,x:number,y:number,z:number,w:number,h:number) {
    const item = new T.Mesh(plane, mat);
    item.scale.set(w,h,1);
    item.position.set(x,y,z);
    parent.add(item);
    return item;
  }
  for (const [i,station] of stations.entries()) {
    const {w,h,plaqueX,x,z,angle,area} = station;
    const bay=new T.Group();
    bay.rotation.y=-angle;
    bay.position.set(x,area===1 ? upper : 0,z);
    scene.add(bay);
    bay.updateMatrixWorld();
    panel(bay,plasterWall,0,panelTop/2,.099,panelWidth,panelTop);
    for(const sign of [-1,1]) {
      box(bay,slate,sign*panelWidth/2,panelTop/2-.006,.103,.094,panelTop+.012,.109);
      const px=sign*w*.34;
      const high=height+h/2;
      box(bay,brass,px,(high+2.948)/2,.135,.006,2.948-high,.009);
      box(bay,brass,px,2.946,.147,.036,.032,.029);
    }
    box(bay,slate,0,.314,.129,panelWidth,.612,.084);
    box(bay,dark,0,.635,.133,panelWidth+.018,.056,.157);
    box(bay,dark,0,2.992,.116,panelWidth,.097,.115);
    panel(bay,penumbra,0,height-.015,.108,(w+.148)*512/452,(h+.148)*384/328);
    box(bay,dark,0,height,.154,w+.16,h+.16,.115);
    box(bay,brass,0,height,.211,w+.085,h+.085,.011);
    const thumb = new T.Texture();
    textures.push(thumb);
    const painting=panel(bay,printMaterial(thumb),0,height,.227,w,h);
    const image=previews[i];
    const responsive=!!image.srcset;
    void textureFromPicture(image).catch(error=>{
      if(signal.aborted || !responsive)throw error;
      image.removeAttribute('srcset');
      return textureFromPicture(image);
    }).then(map=>{
      if(signal.aborted) {map.dispose();return;}
      map.colorSpace=T.SRGBColorSpace;
      map.anisotropy=6;
      textures[i]=map;
      if(painting.material.map===thumb) painting.material.map=map;
      thumb.dispose();
      floor.forceUpdate=true;
    },error=>{
      if(!signal.aborted) console.warn('展品预览未能载入。',error);
    });
    border(bay,mat,painting,.036,.013);
    painting.userData.index = i;
    frames.push(painting);
    const card = paper(720,360);
    refreshPlaque(card,i,captions[i],signal);
    const label = new T.MeshStandardMaterial({map:card,emissiveMap:card,
      emissive:new T.Color(.16,.15,.14),roughness:.74});
    const nameplate=panel(bay,label,plaqueX,1.26,.141,.328,.164);
    border(bay,brass,nameplate,.005,.0335);
    nameplate.userData.plaqueIndex=i;
    plaques.push(nameplate);
  }

  for(const [material,parts] of trim) scene.add(new T.Mesh(mergeGeometries(parts),material));
  const finishes=new Set<T.MeshStandardMaterial>();
  scene.traverse(item=>{
    if(!item.isMesh || !item.material.isMeshStandardMaterial) return;
    item.castShadow=item.userData.index===undefined && !item.material.transparent;
    item.receiveShadow=true;
    if(item.castShadow && item.material!==plasterWall && item.material!==wall) finishes.add(item.material);
  });
  for(const finish of finishes)interiorMaterial(finish,assets.bounce,finish.map===assets.wood?'wood':'plain');

  function captureEnvironment(size:number) {
    const capture=new T.WebGLCubeRenderTarget(size,{type:T.HalfFloatType});
    const probe=new T.CubeCamera(.06,landscapeFar,capture);
    probe.position.set(-.5,2.7,-.6);
    const ground=new T.Mesh(new T.ShapeGeometry(footprint()),new T.MeshBasicMaterial({color:0x39332f}));
    ground.rotation.x=-Math.PI/2;
    scene.environment=null;
    floor.visible=false;
    sun.shadow.needsUpdate=true;
    scene.add(ground);
    probe.update(renderer,scene);
    ground.removeFromParent();
    ground.geometry.dispose();
    ground.material.dispose();
    const pmrem=new T.PMREMGenerator(renderer);
    const target=pmrem.fromCubemap(capture.texture);
    scene.environment=target.texture;
    pmrem.dispose();
    capture.dispose();
    floor.visible=true;
    floor.forceUpdate=true;
    return target;
  }
  await nextFrame(signal);
  let environment=captureEnvironment(32);
  scene.environmentIntensity=1.05;
  function refineLighting() {
    const coarse=environment;
    environment=captureEnvironment(256);
    coarse.dispose();
  }
  renderer.domElement.addEventListener('webglcontextrestored',refineLighting,{signal});
  Object.assign(floor.material.uniforms,sunUniforms(sun));
  floor.rotation.x=-Math.PI/2;
  scene.add(floor);
  surfaces.push(floor);
  let landscapeMotion: ((time:number)=>void) | undefined;
  let springMotion: ((time:number)=>void) | undefined;
  async function surroundings() {
    const [{landscape},{onsen},{buildGarden},{buildBridge}]=await Promise.all([
      import('./museum-landscape'),import('./aya-onsen'),import('./aya-garden'),import('./aya-bridge'),
    ]);
    signal.throwIfAborted();
    let resumed=performance.now();
    landscapeMotion=await landscape(scene,museumSun,async()=>{
      if(performance.now()-resumed<9)return;
      await nextFrame(signal);
      resumed=performance.now();
    });
    await nextFrame(signal);
    const spring=onsen(scene,assets);
    springMotion=spring.update;
    surfaces.push(...spring.surfaces);
    await nextFrame(signal);
    surfaces.push(...buildGarden(scene,assets),...buildBridge(scene,assets));
    sun.shadow.needsUpdate=true;
    floor.forceUpdate=true;
  }
  const dust=motes(sun);
  scene.add(dust);
  function update(time:number){
    synth.time.value=time;
    landscapeMotion?.(time);
    simmer(time);
    springMotion?.(time);
    bell.rotation.z=.075*Math.sin(2.7*time)+.051*Math.sin(time*4.1);
    bell.rotation.y=.52*Math.sin(.91*time);
  }
  return {frames, textures, plaques, surfaces, papers, memo, stations, floor, dust, sun, synth, exterior:update,
    surroundings, refineLighting,
    disposeEnvironment:()=>environment.dispose()};
}
