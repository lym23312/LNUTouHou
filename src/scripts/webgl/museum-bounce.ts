import * as T from 'three';
import { bath, bathDoor, main, study, galleryEdge, opening, upper, slab, stairs } from './museum-plan.ts';

export const museumSun = new T.Vector3(.46, .32, -.86).normalize();
export const museumIrradiance = new T.Color(8.4, 6.18, 3.98);

const pitch = .4;
export const grid = {
  pitch, west:bath.west + pitch/2, north:main.north + pitch/2, bottom:.16,
  width:Math.ceil((main.east-bath.west)/pitch),
  depth:Math.ceil((main.south-main.north)/pitch),
  rows:Math.ceil(main.height/pitch),
};
const {width,depth,rows,west,north,bottom} = grid;

export async function loadBounce(signal:AbortSignal): Promise<T.Data3DTexture> {
  const response = await fetch('/images/museum/bounce.bin',{signal});
  const data = new Uint8Array(await response.arrayBuffer());
  if (!response.ok || data.length !== width * rows * depth * 6 * 4) {
    throw new Error('展厅间接光数据不完整，请运行 node scripts/bake-museum.mjs');
  }
  const field = new T.Data3DTexture(data, width, rows * 6, depth);
  field.format = T.RGBAFormat;
  field.type = T.UnsignedByteType;
  field.minFilter = field.magFilter = T.LinearFilter;
  field.needsUpdate = true;
  return field;
}

export const bounceGLSL = `
  uniform highp sampler3D uBounce;
  vec3 bounceLobe(vec3 cell, float face) {
    vec3 uvw = vec3(cell.x, cell.y + face * ${rows}.0, cell.z)
             / vec3(${width}.0, ${rows * 6}.0, ${depth}.0);
    vec3 encoded = texture(uBounce, uvw).rgb;
    return encoded * encoded * 2.0;
  }
  vec3 bounceAt(vec3 worldPosition, vec3 worldNormal) {
    vec3 n = normalize(worldNormal);
    vec3 p = worldPosition + n * .075;
    bool westRoom = p.x < ${main.west.toFixed(1)};
    if (p.z < ${opening.north} || p.z > ${opening.south} || p.y > ${opening.height}) {
      p.x = westRoom ? min(p.x,${main.west-pitch/2}) : max(p.x,${main.west+pitch/2});
    }
    if (p.z < ${bathDoor.north} || p.z > ${bathDoor.south} || p.y > ${bathDoor.height}) {
      p.x = p.x < ${study.west} ? min(p.x,${(study.west-pitch/2).toFixed(3)}) : max(p.x,${(study.west+pitch/2).toFixed(3)});
    }
    if (!westRoom && (p.x > ${stairs.end} || p.z > ${galleryEdge.toFixed(1)})) {
      p.y = p.y < ${upper-slab/2} ? min(p.y,${bottom+pitch*Math.floor((upper-slab-bottom)/pitch)}) :
                                    max(p.y,${bottom+pitch*Math.ceil((upper-bottom)/pitch)});
    }
    vec3 g = (p - vec3(${west},${bottom},${north})) / ${pitch};
    vec3 cell = clamp(g, vec3(0.), vec3(${width-1}.,${rows-1}.,${depth-1}.)) + .5;
    vec3 face = vec3(1.,3.,5.) - step(vec3(0.), n);
    vec3 w = n * n;
    return w.x * bounceLobe(cell, face.x) + w.y * bounceLobe(cell, face.y) + w.z * bounceLobe(cell, face.z);
  }
`;
