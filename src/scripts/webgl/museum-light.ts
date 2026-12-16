import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { bounceGLSL, loadBounce, museumIrradiance, museumSun } from './museum-bounce';
import { timberTexture } from './museum-timber';
import { bath, main, study, opening, panelWidth, panelTop } from './museum-plan';

export function lightAssets(signal:AbortSignal) {
  const wood = new T.DataTexture(new Uint8Array([132,128,128,255]),1,1);
  const sky = new T.DataTexture(new Uint8Array([231,239,255,255]),1,1);
  const bounce = new T.Data3DTexture(new Uint8Array([103,85,71,255]),1,1,1);
  const wall = ['#868686','#8080ff','#dadada'].map(color=>{
    const sample=document.createElement('canvas');
    sample.width=sample.height=1;
    const ctx=sample.getContext('2d')!;
    ctx.fillStyle=color;
    ctx.fillRect(0,0,1,1);
    return new T.Texture(sample);
  });
  for(const map of [wood,...wall,sky,bounce]) map.needsUpdate=true;

  // Keep the texture objects referenced by the shaders while replacing their storage.
  async function upgrade(texture:T.Texture, loading:Promise<T.Texture>) {
    try {
      const next=await loading;
      if (signal.aborted) {next.dispose();return;}
      texture.dispose();
      texture.copy(next);
    } catch (error) {
      if (!signal.aborted) console.warn('展厅材质未能载入。',error);
    }
  }
  async function panorama() {
    const { HDRLoader }=await import('three/addons/loaders/HDRLoader.js');
    signal.throwIfAborted();
    const response=await fetch('/images/museum/sunrise.hdr',{signal,priority:'low'});
    if (!response.ok) throw new Error('无法读取天空全景。');
    const data=await response.arrayBuffer();
    signal.throwIfAborted();
    const hdr=new HDRLoader().parse(data);
    const map=new T.DataTexture(hdr.data,hdr.width,hdr.height,T.RGBAFormat,hdr.type);
    map.wrapS=T.RepeatWrapping;
    map.minFilter=map.magFilter=T.LinearFilter;
    map.flipY=true;
    map.colorSpace=T.LinearSRGBColorSpace;
    return map;
  }
  function walls() {
    const loader=new T.TextureLoader();
    return ['','-normal','-roughness'].map((suffix,i)=>upgrade(wall[i],
      loader.loadAsync('/images/museum/limestone'+suffix+'.webp').then(map=>{
        map.wrapS=map.wrapT=T.RepeatWrapping;
        map.anisotropy=4;
        return map;
      })));
  }
  return {wood, wall, sky, bounce,
    interior:()=>Promise.all([upgrade(bounce,loadBounce(signal)),upgrade(wood,timberTexture(signal)),...walls()]),
    horizon:()=>upgrade(sky,panorama()),
    dispose() {
      for(const map of [wood,...wall,sky,bounce]) map.dispose();
    },
  };
}
export type LightAssets = ReturnType<typeof lightAssets>;

export function sunLight(renderer:T.WebGLRenderer) {
  const sun = new T.DirectionalLight(museumIrradiance,1);
  sun.target.position.set((bath.west+main.east)/2,3.15,-2.4);
  sun.position.copy(sun.target.position).addScaledVector(museumSun,42);
  sun.castShadow = true;
  const shadow = sun.shadow;
  const side = Math.min(renderer.capabilities.maxTextureSize, innerWidth <= 800 ? 2048 : 4096);
  shadow.mapSize.set(side,side/2);
  Object.assign(shadow.camera, {left:-23,right:23,bottom:-9.4,top:11.2,near:6,far:72});
  shadow.camera.updateProjectionMatrix();
  shadow.bias = -.000065;
  shadow.normalBias = .012;
  shadow.radius = 2.45;
  shadow.autoUpdate = false;
  shadow.needsUpdate = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  return sun;
}

export function sunUniforms(sun:T.DirectionalLight) {
  return {
    uSun: {value:museumSun},
    uPower: {value:museumIrradiance},
    uSunMatrix: {value:sun.shadow.matrix},
    uMap: {value:sun.shadow.map.depthTexture},
    uPixel: {value:1 / sun.shadow.mapSize.x},
  };
}

export const sunGLSL = `
  uniform vec3 uSun, uPower;
  uniform highp sampler2DShadow uMap;
  uniform mat4 uSunMatrix;
  uniform float uPixel;
  float shadowAt(vec3 projected) {
    if(any(lessThan(projected,vec3(.0))) || any(greaterThan(projected,vec3(1.))))return 1.;
    return texture(uMap,projected);
  }
  float sunlight(vec3 pos, vec3 n) {
    vec3 q=(uSunMatrix*vec4(pos+n*.012,1.)).xyz;
    q.z-=.00011;
    float value=0.;
    vec2 delta=vec2(uPixel,uPixel*2.)*2.2;
    for(int i=0;i<8;i++) {
      float a = float(i)*2.39996;
      vec2 tap=delta*vec2(cos(a),sin(a))*sqrt((.5+float(i))*.125);
      value+=shadowAt(q+vec3(tap,0.));
    }
    return value*.125;
  }
`;

export function interiorMaterial(material:T.MeshStandardMaterial, bounce:T.Data3DTexture, finish:'plain'|'plaster'|'display'|'wood'='plain') {
  const wash=finish==='display',wall=finish==='plaster'||wash;
  material.shadowSide=T.DoubleSide;
  material.customProgramCacheKey=()=> 'gallery-'+finish;
  material.onBeforeCompile=shader=>{
    shader.uniforms.uBounce={value:bounce};
    const varyings='varying vec3 vRoom;\n'+(wash?'varying vec2 vPanel;\n':'');
    const mappedUV=wall ? `
      vec3 axis=abs(inverseTransformDirection(transformedNormal,viewMatrix));
      vec2 pair=axis.y>.71 ? vRoom.xz : (axis.x>axis.z ? vRoom.zy : vRoom.xy);
      vMapUv=pair * .32;
      vNormalMapUv=vMapUv;
      vRoughnessMapUv=vMapUv;
      ${wash ? 'vPanel=uv;' : ''}
    ` : finish==='wood' ? `
      #ifdef USE_INSTANCING
        vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        vec3 beam=position*dims;
        vec2 strip=(dims.x>=max(dims.y,dims.z)) ? vec2(beam.x,beam.y+beam.z)
          : (dims.y>dims.z ? vec2(beam.y,beam.x+beam.z) : vec2(beam.z,beam.x+beam.y));
        vMapUv=strip*vec2(.36,1.18)+instanceMatrix[3].xy*.431+instanceMatrix[3].zz*.217;
      #else
        vMapUv=vec2(vRoom.x+vRoom.z, vRoom.y*.8+vRoom.z*.12)*vec2(.37,1.2);
      #endif
    ` : '';
    shader.vertexShader=varyings+shader.vertexShader.replace(
      '#include <worldpos_vertex>',`#include <worldpos_vertex>
      vRoom=worldPosition.xyz;
      ${mappedUV}`);
    shader.fragmentShader=bounceGLSL+varyings+shader.fragmentShader;
    const washer = wash ? `
      vec2 p=(vPanel-.5)*vec2(${panelWidth},${panelTop});
      float drop=${panelTop/2}-p.y;
      float edge=${panelWidth/2}-abs(p.x);
      float depth2=.68*.68+drop*drop;
      vec2 ends=1.43+vec2(-p.x,p.x);
      vec2 span=ends*inversesqrt(ends*ends+depth2);
      float aim=max(0.,(.926*drop+.37*.68)*inversesqrt(depth2));
      float wash=.70*(span.x+span.y)*pow(aim,5.)/(1.+drop*drop*.12);
      irradiance+=vec3(1.,.931,.823)*wash;
      float occlusion=(.62+.38*smoothstep(0.,.41,vPanel.y*${panelTop}))
                     *(.84+.16*smoothstep(0.,.13,edge));
      material.diffuseContribution *= occlusion;
    ` : '';
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`
      vec3 roomNormal = inverseTransformDirection(normal,viewMatrix);
      irradiance += PI * bounceAt(vRoom,roomNormal);
      iblIrradiance = vec3(0.);
      ${washer}
      #include <lights_fragment_end>`);
    if(finish==='wood') {
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        vec3 grain=texture2D(map,vMapUv).rgb;
        diffuseColor.rgb*=clamp(.25+grain.x*1.43+grain.y*.105,.28,1.36);`);
    }
    if(wall) {
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        float aggregate=texture2D(map,vMapUv).g;
        float detail=texture2D(map,vMapUv*3.27).g;
        diffuseColor.rgb *= clamp(.99+.72*(aggregate-.524)+.29*(detail-.524),.75,1.22);`);
    }
  };
  return material;
}

export function plaster({wall,bounce}:LightAssets, wash=true) {
  const [map,normalMap,roughnessMap]=wall;
  return interiorMaterial(new T.MeshStandardMaterial({
    color:0xe1d6be, map, normalMap, normalScale:new T.Vector2(.45,.45),roughnessMap,roughness:1,
  }),bounce,wash?'display':'plaster');
}

export function footprint() {
  const shape=new T.Shape();
  shape.moveTo(main.west,-main.north);
  shape.lineTo(main.east,-main.north);
  shape.lineTo(main.east,-main.south);
  shape.lineTo(main.west,-main.south);
  shape.lineTo(main.west,-study.south);
  shape.lineTo(bath.west,-bath.south);
  shape.lineTo(bath.west,-bath.north);
  shape.lineTo(study.west,-bath.north);
  shape.lineTo(study.west,-study.north);
  shape.lineTo(main.west,-study.north);
  shape.closePath();
  return shape;
}

export function floorMirror({wood,bounce}:LightAssets) {
  const floor = new Reflector(new T.ShapeGeometry(footprint()), {
    textureWidth: 768, textureHeight: 480, multisample: 0, clipBias: .002,
    shader: {
      uniforms: { tDiffuse:{value:null},color:{value:null},textureMatrix:{value:null} },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 reflection;
        varying vec3 surface;
        void main() {
          surface=(modelMatrix*vec4(position,1.)).xyz;
          reflection=textureMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse, wood;
        varying vec4 reflection;
        varying vec3 surface;
        ${bounceGLSL}
        ${sunGLSL}
        void main() {
          vec2 p=surface.xz;
          vec3 v=normalize(cameraPosition-surface);
          float row=floor(p.y/.238);
          float shift=fract(sin(row*31.04)*751.1);
          float board=p.x/3.84+shift;
          vec2 cell=fract(vec2(board,p.y/.238));
          vec2 border=min(cell,1.-cell)*vec2(3.84,.238);
          float dist=min(border.x,border.y);
          float px=max(fwidth(p.x),fwidth(p.y));
          float joint=(1.-smoothstep(.0007,.0027+px*.48,dist))*(1.-smoothstep(.008,.083,px));
          vec2 uv=vec2(p.x*.31,p.y*.94)+vec2(shift,fract(row*.381+floor(board)*.283));
          vec3 grain=texture2D(wood,uv).rgb;
          float patina=.91+.16*shift+.07*sin(row*7.1+floor(board));
          vec2 slope=vec2((grain.g-.5)*.054,(grain.b-.5)*.19+joint*.105);
          vec3 n=normalize(vec3(slope.x,1.,slope.y));
          float rough=clamp(.29+(grain.g-.5)*.38+joint*.14,.16,.54);
          vec2 mirrorUV=reflection.xy/reflection.w;
          mirrorUV+=vec2(dot(slope,vec2(viewMatrix[0][0],viewMatrix[2][0])),dot(slope,v.xz))*.095;
          float level=clamp(rough*8.7+v.y*.8-.94,0.,4.9);
          vec3 reflected=textureLod(tDiffuse,mirrorUV,level).rgb;
          float west=${main.west.toFixed(1)};
          bool sideRoom=p.x<west;
          float outer=sideRoom ? p.x-(${study.west.toFixed(1)}) : ${main.east.toFixed(1)}-p.x;
          float wall=sideRoom ? ${study.south.toFixed(1)}-abs(p.y) : ${main.south.toFixed(1)}-abs(p.y);
          float jamb=length(vec2(abs(p.x-west),max(0.,${opening.south}-abs(p.y))));
          if(p.x<${study.west}) {
            outer=p.x-(${bath.west});
            wall=min(p.y-(${bath.north.toFixed(1)}),${bath.south}-p.y);
          }
          float door=length(vec2(p.x-(${study.west}),max(0.,1.03-abs(p.y-3.53))));
          float perimeter=min(door,min(jamb,min(outer,wall)));
          if (p.x<west && p.x>=${study.west}) perimeter=min(door,min(jamb,wall));
          float ao=.42+.58*smoothstep(.0,.56,perimeter);
          vec2 delta=max(vec2(0.),abs(p-vec2(-11.2,-3.85))-vec2(1.34,.59));
          ao*=.52+.48*smoothstep(.0,.7,length(delta));
          vec3 albedo=vec3(.278,.142,.071)*patina*clamp(.19+1.63*grain.r,.24,1.38);
          vec3 indirect=bounceAt(surface,n);
          float sun=sunlight(surface,vec3(0,1,0));
          float nl=max(dot(n,uSun),0.);
          float nv=max(dot(n,v),.01);
          float nh=max(dot(n,normalize(uSun+v)),0.);
          float a2=pow(rough,4.);
          float g=nh*nh*(a2-1.)+1.;
          float spec=a2/max(.0001,3.14159*g*g);
          vec3 direct=(albedo*nl*.31831+.016*spec*nl/max(.16,nv))*uPower*sun;
          float fresnel=.048+.48*pow(1.-nv,4.);
          vec3 result=mix(albedo*indirect+direct,reflected,fresnel*(1.-.68*rough));
          result*=ao*(1.-.58*joint);
          gl_FragColor=vec4(result,1.);
          #include <colorspace_fragment>
        }
      `
    },
  });
  floor.rotation.x=-Math.PI/2;
  Object.assign(floor.material.uniforms,{
    wood:{value:wood},uBounce:{value:bounce},
  });
  const target=floor.getRenderTarget();
  target.texture.generateMipmaps=true;
  target.texture.minFilter=T.LinearMipmapLinearFilter;
  const sections=[main,study,bath].map(r=>new T.Box3(
    new T.Vector3(r.west,0,r.north),new T.Vector3(r.east,0,r.south)));
  const frustum=new T.Frustum();
  const projection=new T.Matrix4(), reflected=new T.Matrix4();
  const reflect=floor.onBeforeRender;
  let updated=-Infinity;
  floor.onBeforeRender=function(renderer,scene,camera,...args) {
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    if (!sections.some(b=>frustum.intersectsBox(b))) return;
    const now=performance.now();
    if (!floor.forceUpdate && projection.equals(reflected) && now-updated<120) return;
    reflect.call(this,renderer,scene,camera,...args);
    reflected.copy(projection);
    updated=now;
  };
  return floor;
}

export const landscapeFar=620;

export function eveningSky(panorama:T.Texture) {
  return new T.Mesh(new T.SphereGeometry(550,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{ panorama:{value:panorama},sun:{value:museumSun} },
    vertexShader: `
      varying vec3 sight;
      void main(){
        sight=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D panorama;
      uniform vec3 sun;
      varying vec3 sight;
      void main(){
        vec3 v=normalize(sight);
        float elev=asin(clamp(v.y,-1.,1.));
        float azimuth=atan(v.z,v.x)-atan(sun.z,sun.x);
        float rise=asin(sun.y);
        float lift=(rise-.0399)*(1.-smoothstep(rise,1.55,elev));
        vec2 uv=vec2(.60034+azimuth*.159155,.5+(elev-lift)*.31831);
        vec3 hdr=texture2D(panorama,uv).rgb;
        float d=distance(v,sun);
        vec3 upper=hdr*vec3(.34,.41,.55);
        vec3 glow=vec3(1.,.52,.16)*(.019/(d*d+.009)+.48*exp(-2.9*d));
        vec3 low=mix(vec3(1.31,.77,.45),vec3(.41,.6,.89),smoothstep(.01,.46,v.y));
        vec3 sky=mix(low,upper,smoothstep(.18,.59,v.y))+glow;
        sky+=vec3(15.,11.,6.5)*(1.-smoothstep(.006,.009,d));
        gl_FragColor=vec4(min(sky,vec3(24.)),1.);
        #include <colorspace_fragment>
      }
    `
  }));
}
