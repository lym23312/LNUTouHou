import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { sunGLSL, sunUniforms } from './museum-light';
import { museumSun } from './museum-bounce';
import { main, study, bath } from './museum-plan';

const vertexShader = `
  varying vec2 st;
  void main() {
    st=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }
`;

const depth = `
  uniform sampler2D zBuffer;
  uniform mat4 invProjection;
  uniform vec2 pixel;
  varying vec2 st;
  vec3 eyePoint(vec2 uv) {
    vec4 p=invProjection*vec4(uv*2.-1.,texture2D(zBuffer,uv).r*2.-1.,1.);
    return p.xyz / p.w;
  }
  float dither(vec2 uv) {
    return fract(52.982*fract(dot(uv,vec2(.06711056,.00583715))));
  }
`;

const ambient = depth + `
  void main(){
    vec3 p=eyePoint(st);
    float z=-p.z;
    if(z>34.) {gl_FragColor=vec4(1.,z,0.,1.);return;}
    vec2 stepUV=pixel*2.;
    vec3 l=p-eyePoint(st-vec2(stepUV.x,0.));
    vec3 r=eyePoint(st+vec2(stepUV.x,0.))-p;
    vec3 up=eyePoint(st+vec2(0.,stepUV.y))-p;
    vec3 down=p-eyePoint(st-vec2(0.,stepUV.y));
    vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(up.z)<abs(down.z)?up:down));
    vec2 reach=vec2(.15/invProjection[0][0],.15/invProjection[1][1])/max(.8,z);
    float sum=0.;
    float rot=dither(gl_FragCoord.xy)*6.2831853;
    for(int i=0;i<12;i++) {
      float a=rot+float(i)*2.39996;
      vec2 uv=st+reach*vec2(cos(a),sin(a))*(float(i)+.9)/12.;
      vec3 d=eyePoint(uv)-p;
      float dist=max(.001,length(d));
      sum+=max(0.,dot(d,n)/dist-.08)*(1.-smoothstep(.025,.44,dist));
    }
    gl_FragColor=vec4(max(.35,1.-sum*.26),z,0.,1.);
  }
`;

const shafts = depth + sunGLSL + `
  uniform mat4 cameraWorld;
  void main(){
    vec3 p=eyePoint(st);
    vec3 start=cameraWorld[3].xyz;
    vec3 ray=mat3(cameraWorld)*normalize(p);
    float len=min(length(p),42.);
    vec3 advance=ray*(len/32.);
    vec3 hash=fract(gl_FragCoord.xyx*.1031);
    hash+=dot(hash,hash.yzx+33.33);
    vec3 q=start+advance*fract((hash.x+hash.y)*hash.z);
    vec3 uv=(uSunMatrix*vec4(q,1.)).xyz;
    vec3 stepSun=mat3(uSunMatrix)*advance;
    float sum=0.;
    for(int i=0;i<32;i++){
      bool west=q.x<${main.west.toFixed(1)};
      if(q.x<${bath.west.toFixed(1)} || q.x>${main.east.toFixed(1)} || q.y<0.)break;
      if(q.x<${study.west} && (q.z<${bath.north.toFixed(1)} || q.y>${bath.height}))break;
      if(abs(q.z)>(west?${study.south.toFixed(1)}:${main.south.toFixed(1)}))break;
      if(q.y>(west?${study.height}:${main.height}))break;
      sum+=shadowAt(uv);
      q+=advance;
      uv+=stepSun;
    }
    float mu=max(0.,dot(ray,uSun));
    float phase=.0028+.011*pow(mu,8.)+.026*pow(mu,55.);
    gl_FragColor=vec4(sum*(len/32.)*phase,-p.z,0.,1.);
  }
`;

const soften = `
  varying vec2 st;
  uniform sampler2D beams;
  void main(){
    vec2 stepUV=1./vec2(textureSize(beams,0));
    vec2 sample0=texture2D(beams,st).rg;
    float sum=0., weight=0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 q=texture2D(beams,st+vec2(i,j)*stepUV).rg;
      float w=(i==0?2.:1.)*(j==0?2.:1.) / (1.+abs(sample0.y-q.y)*6.);
      sum+=q.x*w;
      weight+=w;
    }
    gl_FragColor=vec4(sum/weight,sample0.y,0.,1.);
  }
`;

const blur = `
  varying vec2 st;
  uniform vec2 texel;
  uniform sampler2D source;
  uniform bool brightPass;
  void main(){
    vec3 c=vec3(0.);
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec4 light=texture2D(source,st+vec2(float(i),float(j))*texel*1.32);
      vec3 tap=light.rgb*light.a;
      if(brightPass){
        float lum=dot(tap,vec3(.25,.65,.1));
        tap*=smoothstep(.56,1.92,lum)*min(1.,6./max(.01,lum));
      }
      c+=tap*(i==0?2.:1.)*(j==0?2.:1.);
    }
    gl_FragColor=vec4(c*.0625,1.);
  }
`;

const filmVertex = `
  uniform sampler2D zBuffer;
  uniform mat4 invProjection;
  uniform vec3 solar;
  uniform vec2 pixel;
  varying vec2 st;
  varying float visibility;
  void main(){
    st=uv;
    gl_Position=vec4(position.xy,0.,1.);
    visibility=0.;
    if(solar.z<=.01 || any(greaterThan(abs(solar.xy-.5),vec2(.5))))return;
    for(int i=0;i<16;i++){
      float angle=float(i)*2.39996;
      vec2 offset=vec2(cos(angle)*pixel.x/pixel.y,sin(angle))*.006*sqrt((float(i)+.5)/16.);
      vec2 uvSun=solar.xy+offset;
      float z=textureLod(zBuffer,uvSun,0.).r;
      vec4 p=invProjection*vec4(uvSun*2.-1.,z*2.-1.,1.);
      visibility+=smoothstep(72.,94.,-p.z/p.w)/16.;
    }
  }
`;

const finish = depth + `
  uniform sampler2D sceneColor, occlusion, rays, blur0, blur1, blur2, blur3, blur4;
  uniform vec3 solar;
  uniform float clock;
  varying float visibility;
  float filterDepth(sampler2D map, float z) {
    vec2 size=vec2(textureSize(map,0)), at=st*size-.5;
    vec2 origin=floor(at), f=fract(at);
    float total=.0001, value=0.;
    for (int i=0;i<=1;i++)for(int j=0;j<=1;j++){
      vec2 k=vec2(float(i),float(j));
      vec2 tap=texture2D(map,(origin+k+.5)/size).rg;
      vec2 weight=mix(1.-f,f,k);
      float w=weight.x*weight.y/(1.+abs(z-tap.y)*12./max(.45,z));
      value+=tap.x*w;
      total+=w;
    }
    return value/total;
  }
  vec3 disk() {
    if(visibility<=0.)return vec3(0.);
    vec2 r=(st-solar.xy)*vec2(pixel.y/pixel.x,1.);
    float d=length(r);
    float a=atan(r.y,r.x);
    float spikes=pow(abs(cos(a*5.+.35)),74.)*exp(-32.*d);
    return visibility*vec3(1.,.53,.22)*(.21*exp(-5.8*d)+.41*exp(-22.*d)+1.23*spikes);
  }
  void main(){
    float z=-eyePoint(st).z;
    vec4 scene=texture2D(sceneColor,st);
    float atmosphere=mix(.22,1.,scene.a);
    vec3 radiance=scene.rgb;
    radiance*=filterDepth(occlusion,z);
    float beam=filterDepth(rays,z);
    vec3 halo=texture2D(blur0,st).rgb*.14+texture2D(blur1,st).rgb*.19+
              texture2D(blur2,st).rgb*.23+texture2D(blur3,st).rgb*.26+texture2D(blur4,st).rgb*.32;
    float fog=1.-exp(-min(20.,z)*.0048);
    radiance=mix(radiance,vec3(.37,.345,.31),fog*atmosphere);
    radiance+=(vec3(1.,.61,.29)*beam+disk()+halo*.089)*atmosphere;
    vec2 norm=st*2.-1.;
    vec3 x=max(vec3(0.),radiance*(1.1-.103*dot(norm,norm))-.003);
    float brightness=dot(x,vec3(.24,.68,.08));
    x=mix(x,vec3(brightness),smoothstep(1.,4.,brightness)*.13);
    vec3 tone=clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);
    float luminance=dot(tone,vec3(.22,.7,.08));
    tone=mix(vec3(luminance),tone,1.-.07*scene.a);
    tone+=vec3(.003,.006,.012)*(1.-smoothstep(.04,.31,luminance))*scene.a;
    gl_FragColor=vec4(tone,1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb+=(dither(gl_FragCoord.xy+floor(clock*9.))-.5)*(.019-luminance*.009);
  }
`;

export function cameraFilm(renderer:T.WebGLRenderer, scene:T.Scene, camera:T.PerspectiveCamera, sun:T.DirectionalLight) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const counts=(format:number):Int32Array=>gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES);
  const colourSamples=counts(gl.RGBA16F), depthSamples=counts(gl.DEPTH_COMPONENT24);
  const limit=innerWidth<=800 ? 2 : 4;
  const frame = new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,
    depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType),
    samples:Math.max(0,...colourSamples.filter(n=>n<=limit && depthSamples.includes(n))),
  });
  const target = (format = T.RGBAFormat) => new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format,depthBuffer:false});
  const contacts=target(T.RGFormat);
  const beams=target(T.RGFormat);
  const volume=target(T.RGFormat);
  const levels=Array.from({length:5},()=>target());
  const pixel=new T.Vector2();
  const solar=new T.Vector3();
  const shared={
    zBuffer:{value:frame.depthTexture},invProjection:{value:camera.projectionMatrixInverse},
    cameraWorld:{value:camera.matrixWorld},pixel:{value:pixel},
  };
  const quad=new FullScreenQuad();
  function pass(fragmentShader:string, uniforms:Record<string,{value:unknown}>) {
    return new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false});
  }
  const ao=pass(ambient,shared);
  const mist=pass(shafts,{...shared,...sunUniforms(sun)});
  const smooth=pass(soften,{beams:{value:beams.texture}});
  const downsample=pass(blur,{source:{value:null},texel:{value:new T.Vector2()},brightPass:{value:false}});
  const film=pass(finish,{
    ...shared,solar:{value:solar},clock:{value:0},
    sceneColor:{value:frame.texture},occlusion:{value:contacts.texture},rays:{value:volume.texture},
    ...Object.fromEntries(levels.map((level,i)=>['blur'+i,{value:level.texture}])),
  });
  film.vertexShader=filmVertex;
  function draw(material:T.ShaderMaterial, buffer:T.WebGLRenderTarget|null) {
    renderer.setRenderTarget(buffer);
    quad.material=material;
    quad.render(renderer);
  }
  return {
    resize(){
      const {width,height}=renderer.domElement;
      pixel.set(1/width,1/height);
      frame.setSize(width,height);
      contacts.setSize(Math.ceil(width/2),Math.ceil(height/2));
      volume.setSize(Math.ceil(width/4),Math.ceil(height/4));
      beams.setSize(volume.width,volume.height);
      levels.forEach((t,i)=>t.setSize(Math.max(1,width>>(i+1)),Math.max(1,height>>(i+1))));
    },
    render(time:number){
      renderer.setRenderTarget(frame);
      renderer.render(scene,camera);
      draw(ao,contacts);
      draw(mist,beams);
      draw(smooth,volume);
      let prev=frame;
      for(const level of levels) {
        downsample.uniforms.source.value=prev.texture;
        downsample.uniforms.brightPass.value=prev===frame;
        downsample.uniforms.texel.value.set(1/prev.width,1/prev.height);
        draw(downsample,level);
        prev=level;
      }
      solar.copy(museumSun).transformDirection(camera.matrixWorldInverse);
      const front=-solar.z;
      solar.applyMatrix4(camera.projectionMatrix).multiplyScalar(.5).addScalar(.5);
      solar.z=front;
      film.uniforms.clock.value=time;
      draw(film,null);
    },
    dispose(){
      quad.dispose();
      for (const item of [ao,mist,smooth,downsample,film,frame,beams,volume,contacts,...levels])item.dispose();
    },
  };
}
