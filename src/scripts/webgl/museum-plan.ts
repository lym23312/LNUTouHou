export const main = {west:-5.6,east:12,north:-8,south:8,height:7.85};
export const study = {west:-16.8,east:-5.6,north:-5.6,south:5.6,height:3.95};
export const studyFrame={...study,east:main.west-.21};
export const bath = {west:-25.2,east:study.west,north:-3,south:study.south,height:3.46};
export const terrace = {west:bath.west,east:bath.east,north:-12.85,south:bath.north};
export const bathDoor = {north:2.5,south:4.56,height:2.48};
export const partition = {z:1.53,west:-21,east:-19.23};
export const outsideDoor = {west:-22.35,east:-19.65};
export const upper=3.64, slab=.32, galleryEdge=3.2;
export const opening={north:-2.2,south:2.2,height:2.82};
export const exitDoor={north:-7.39,south:-5.93,height:2.5};
export const porchGate={west:-8.18,east:-6.12};
export const groveTrees=[
  {x:-9.72,z:-11.04,h:6.45,lean:-.57,red:true},
  {x:-3.18,z:-12.34,h:7.1,lean:.56,red:false},
  {x:5.15,z:-14.72,h:7.46,lean:-.98,red:false},
  {x:-14.58,z:-9.85,h:5.75,lean:-.17,red:false},
  {x:-13.29,z:-15.22,h:7.36,lean:.44,red:true},
  {x:-5.92,z:-17.81,h:6.1,lean:-.61,red:true},
  {x:-1.46,z:-16.49,h:5.43,lean:.39,red:true},
  {x:1.24,z:-17.7,h:7.12,lean:.12,red:false},
  {x:4.51,z:-11.42,h:5.63,lean:.22,red:true},
  {x:7.95,z:-13.16,h:7.21,lean:.4,red:true},
  {x:7.67,z:-16.96,h:5.83,lean:-.27,red:false},
  {x:-9.62,z:-22.54,h:5.8,lean:.68,red:true},
];
export const stairs={start:-1.6,end:6.8,north:-5.08,south:-2.68,steps:22};
export const columns = [
  {x:7.23,z:3.66,radius:.18}, {x:-3.23,z:3.66,radius:.18}, {x:7.23,z:-6.38,radius:.18},
];
export const desk={west:-12.625,east:-9.775,north:-4.5,south:-3.2};
export const living={west:.25,east:3.95,north:-1.2,south:1.70};
export const lowerFurniture=[
  living, desk,
  {west:-12.35,east:-11.55,north:-3.24,south:-2.37},
  {west:-16.55,east:-13.95,north:-4.95,south:-3.18},
  {west:-6.6,east:-6.10,north:-5.38,south:-2.64},
  {west:-4.95,east:-2.5,north:7.34,south:7.94},
  {west:-5.55,east:-3.96,north:-7.82,south:exitDoor.north},
  {west:-5.55,east:-3.88,north:exitDoor.south,south:-4.22},
  {west:4.66,east:6.51,north:-2.51,south:-1.74},
  {west:4.45,east:11.94,north:7.06,south:7.96},
  {west:11.05,east:11.96,north:4.58,south:7.96},
  {west:5.32,east:8.78,north:4.54,south:5.90},
  {west:-24.97,east:-23.79,north:-2.86,south:1.32},
  {west:-25.16,east:-24.50,north:1.77,south:5.46},
  {west:-19.02,east:-16.82,north:-.63,south:2.05},
  {west:-17.59,east:-16.82,north:-2.92,south:-.64},
  {west:-21.33,east:-17.61,north:4.79,south:5.58},
  {west:-23.38,east:-22.5,north:-6.79,south:-6.17},
  {west:-16.75,east:-16.12,north:-1.52,south:1.51},
  {west:-10.35,east:-8.97,north:-1.03,south:1.03},
];
export const readingNook={west:8.8,east:11.65,north:4.6,south:7.86};
export const upperFurniture=[
  readingNook,
  {west:-5.40,east:-2.63,north:4.48,south:7.81},
  {west:-2.58,east:2.03,north:6.68,south:7.98},
  {west:2.19,east:2.31,north:5.04,south:7.98},
  {west:-5.48,east:-1.65,north:3.46,south:3.62},
];
export const panelWidth=3.82, panelTop=3.02, height=1.7;
export const mounts = [
  {x:main.east,z:-3.56,angle:Math.PI/2,area:0},
  {x:main.east,z:2.28,angle:Math.PI/2,area:0},
  {x:.6,z:main.south,angle:Math.PI,area:0},
  {x:main.east,z:-1.4,angle:Math.PI/2,area:1},
  {x:5.53,z:main.south,angle:Math.PI,area:1},
  {x:-8.52,z:study.south,angle:Math.PI,area:2},
  {x:-13.70,z:study.south,angle:Math.PI,area:2},
  {x:-23.09,z:partition.z+.11,angle:0,area:3},
];

export const rooms = [
  {key:'living',label:'起居间'}, {key:'library',label:'藏书室'}, {key:'study',label:'文的书房'},
  {key:'dressing',label:'更衣间'}, {key:'kitchen',label:'厨房'}, {key:'bedroom',label:'寝室'},
  {key:'entry',label:'玄关'}, {key:'bath',label:'洗浴间'}, {key:'onsen',label:'露天温泉'},
  {key:'notes',label:'留言板'}, {key:'darkroom',label:'冲印台'}, {key:'shogi',label:'将棋席'},
  {key:'grove',label:'枫林'}, {key:'lookout',label:'望瀑台'},
  {key:'bridge',label:'朱桥'}, {key:'trail',label:'下山道'},
];
export const exhibitionAreas = rooms.slice(0,4).map(({label},area)=>{
  const slots = mounts.flatMap((mount,i)=>mount.area===area ? [i+1] : []);
  return {label, slots, first:slots[0]-1};
});
