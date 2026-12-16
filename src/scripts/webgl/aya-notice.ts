import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function noticeboard(scene:T.Scene, source:HTMLImageElement, signal:AbortSignal) {
  const group=new T.Group();
  group.position.set(-13.66,1.52,-5.382);
  scene.add(group);
  const batches=new Map<T.Material,T.BufferGeometry[]>();
  const frame=new T.MeshStandardMaterial({color:0x764528,roughness:.61});
  const gilt=new T.MeshStandardMaterial({color:0xbda267,roughness:.39,metalness:.64});
  const backing=new T.MeshStandardMaterial({color:0x94734f,roughness:.98});
  const portrait=new T.MeshStandardMaterial({emissive:0x77695f,side:T.DoubleSide,roughness:.94});
  const refresh=()=>{
    const old=portrait.map;
    const texture=new T.Texture(source);
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=8;
    const side=Math.min(source.naturalWidth,source.naturalHeight);
    texture.repeat.set(side/source.naturalWidth,side/source.naturalHeight);
    texture.offset.set((1-texture.repeat.x)/2,(1-texture.repeat.y)/2);
    texture.needsUpdate=true;
    portrait.map=portrait.emissiveMap=texture;
    if (!old) portrait.needsUpdate=true;
    old?.dispose();
  };
  source.addEventListener('load',refresh,{signal});
  if(source.naturalWidth)refresh();
  const block=(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r=0)=>{
    const geo=new T.BoxGeometry(w,h,d).rotateZ(r).translate(x,y,z);
    if(!batches.has(mat))batches.set(mat,[]);
    batches.get(mat)!.push(geo);
  };
  block(backing,0,0,0,1.22,.833,.079);
  for(const sign of [1,-1]) {
    block(frame,0,sign*.416,.025,1.284,.035,.087);
    block(frame,sign*.623,0,.025,.041,.869,.088);
    block(gilt,sign*.594,0,.055,.004,.800,.011);
  }
  const canvas=document.createElement('canvas');
  canvas.width=320;canvas.height=360;
  const c=canvas.getContext('2d')!;
  const shadows=new T.MeshBasicMaterial({color:0x3b2110,transparent:true,opacity:.29,depthWrite:false});
  const sheets=[
    [-.409,.142,.263,.334,.093],[-.401,-.156,.283,.19,-.138],
    [.319,-.126,.292,.257,.076],[.439,.16,.207,.277,-.078],[.186,.232,.193,.165,.13],
  ];
  sheets.forEach(([x,y,w,h,r],i)=>{
    c.fillStyle=['#efe3cf','#bfcfc9','#eadba6','#fff3d9','#d69a83'][i];c.fillRect(0,0,320,360);
    if(i===0 || i===3){
      const grad=c.createLinearGradient(0,20,0,291);
      grad.addColorStop(0,'#798481');grad.addColorStop(1,'#e5d9c2');
      c.fillStyle=grad;c.fillRect(16,18,288,273);
      c.fillStyle='#ffefca';c.beginPath();c.arc(i?223:92,90,20,0,6.29);c.fill();
      for(let k=0;k<4;k++){
        c.fillStyle=['#9b9e96','#80827a','#515f5b','#2e3c3c'][k];
        c.beginPath();c.moveTo(16,291);
        for(let u=16;u<=304;u++)c.lineTo(u,143+34*k+27*Math.sin(u*.019+1.7*k+i)+5*Math.sin(.137*u+1.26*k)+2*Math.cos(u*.46));
        c.lineTo(304,291);c.fill();
      }
      c.fillStyle='#263233';
      for(const v of [177,200])c.fillRect(v,186,4,84);
      c.fillRect(166,176,49,11); c.fillRect(171,193,39,5);
    }else{
      c.lineWidth=3;
      for(let j=0;j<6;j++){
        c.strokeStyle=j===0?'#aa4432':'#66543d'; c.beginPath();
        for(let k=0;k<(j===5?130:245);k++)c.lineTo(32+k,64+41*j+6*Math.sin(.183*k+j)+2*Math.cos(.33*k));
        c.stroke();
      }
    }
    const print=document.createElement('canvas');
    print.width=320;print.height=360;print.getContext('2d')!.drawImage(canvas,0,0);
    const map=new T.CanvasTexture(print);map.colorSpace=T.SRGBColorSpace;
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map,roughness:.93}));
    mesh.position.set(x,y,.052+.003*i);
    mesh.rotation.z=r;
    group.add(mesh);
    block(shadows,x+.006,y-.008,.042,w,h,.002,r);
    block(gilt,x,y+h*.39,.073,.022,.022,.022,.24*i);
    if(i%2)for(const k of [-1,1])block(gilt,x+w*.33+.006*k,y+h*.38,.073,.003,.064,.004,.31);
  });
  const side=.404;
  const card=new T.PlaneGeometry(side,side,20,20);
  const pos=card.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), y=pos.getY(i);
    pos.setZ(i,.025*Math.pow(.5-y/side,3)+Math.max(0,x-y-.26)**2*.52);
  }
  card.computeVertexNormals();
  const note=new T.Mesh(card,portrait);
  note.userData.memo=true;
  note.position.set(-.072,-.035,.079);
  note.rotation.z=-.067;
  group.add(note);
  block(shadows,-.065,-.053,.042,side+.003,side+.007,.002,-.067);
  block(new T.MeshStandardMaterial({color:0xc79e6b,roughness:.93}),-.082,.173,.084,.15,.044,.004,.039);
  for(const [mat,parts] of batches)group.add(new T.Mesh(mergeGeometries(parts),mat));
  return note;
}
