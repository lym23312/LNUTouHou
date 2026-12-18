export const columns = 84, rows = 22;
const subjects = {
  shrine: ['summer-at-hakurei', 'honest-judge', 'rest'],
  mountain: ['sky', 'morning', 'mortal-world', 'what-if', 'wind-notes-1', 'wind-notes-2', 'wind-notes-3'],
  feather: ['wind', 'earth', 'tired-bird', 'hatching', 'icarus', 'wind-notes-0', 'wind-notes-4', 'wind-notes-5', 'autumn-day'],
  crane: ['paper-crane'],
  bamboo: ['bamboo-blossom'],
  lake: ['summer-ice', 'illusion', 'beginning', 'ending'],
  sea: ['seashell', 'dream', 'ebb-tide', 'on-the-road', 'sketch-1'],
  city: ['encounter', 'what-for', 'love', 'dr-latency', 'flight', 'as-usual', 'present-world', 'reunion'],
};

export function chapterArt(slug: string) {
  const subject = Object.entries(subjects).find(([, titles]) => titles.includes(slug))?.[0] ?? 'mountain';
  let seed = 17;
  for (const letter of slug) seed = Math.imul(31,seed) + letter.charCodeAt(0);
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const cells = Array.from({length: rows}, () => Array<string>(columns).fill(' '));
  const tone = Array.from({length: rows}, () => new Uint8Array(columns));
  function put(x:number, y:number, text:string, ink=2) {
    if (!cells[y]) return;
    for (let i=0; i<text.length; i++) {
      const col = x+i;
      if (col<0 || col>=columns || text[i]===' ') continue;
      cells[y][col] = text[i];
      tone[y][col] = ink;
    }
  }
  function stamp(x:number, y:number, lines:string[], ink=2) {
    lines.forEach((line, i) => put(x,y+i,line,ink));
  }
  function breeze() {
    for (let i=0; i<42; i++) {
      const x = Math.floor(random()*79);
      const y = Math.round(15 - .13*x + 5*Math.sin(x*.09) + (random()-.5)*10);
      put(x,y,['.','-','..',"'",',','~','--'][i%7],i%3 ? 0 : 1);
    }
  }

  function feather() {
    breeze();
    const phase = random()*2;
    for (let x=5; x<=76; x++) {
      const t=(x-5)/71;
      const spine=19-15*t-2.4*Math.sin(Math.PI*t)-.95*Math.sin(t*5+phase);
      const width=6.7*Math.sin(Math.PI*Math.max(0,(t-.19)/.81))**.75;
      for(let y=0; y<rows; y++) {
        const d=y-spine;
        const v=Math.abs(d)/(width*(d<0?1:.8)+.001);
        if(v>1 || t<.19) continue;
        const barb=x-Math.abs(d)*(d<0?1.15:2.2)-2*v*v;
        const notch = [16,24,32,39,52,57,70].some(n=>Math.abs(barb-n)<.85);
        if ((notch && v>.25) || random()<v**4*.48) continue;
        const ramp = d<0 ? "MW#%8Xo+;:,'." : "8Xxo+//;:,.";
        const shade = .22+.63*v + .12*Math.sin(2.2*barb) + .22*(random()-.5);
        const char = ramp[Math.max(0, Math.min(ramp.length-1, Math.floor(shade*ramp.length)))];
        put(x,y,char,d<0 || v<.23 ? 2 : 1);
      }
      put(x,Math.floor(spine),spine%1 < .32 ? "'" : spine%1 < .68 ? '-' : '_',2);
    }
  }

  function birds(x:number,y:number) {
    put(x,y,'__     __');
    put(x+2,y+1,"'-._.-'");
    put(x+12,y-2,"'.v.'",1);
    put(x-7,y+2,"'v'",1);
  }

  function wings(x:number, y:number) {
    stamp(x,y,[
      "                     __..-___..--'",
      "               _.-+###XX++=-.--'",
      "  ___        .+###M##XXXX==--'",
      "    \\_    _x#####MXxx+=--'",
      "   'x##+..o#####MX+--'       _.--",
      "     '+##########Xo.._   .-+++.'",
      "       '+#######XX##XXxxXX###='",
      "          ''=-.  ''==+#Xxx=-'",
    ]);
  }

  function peaks(horizon:number) {
    const phase=random()*5;
    for (let x=1;x<columns-1;x++) {
      const ridge=Math.round(horizon - 3.2*Math.sin(.133*x+phase)-1.3*Math.sin(.32*x+.7*phase)-random()*1.2);
      const near=Math.round(horizon+4+2.8*Math.sin(x*.086+1+phase)-1.8*Math.cos(.23*x)-random()*1.4);
      for (let y=ridge; y<rows-1; y++) {
        const d=y-Math.min(near,ridge);
        const edge=Math.min(x,columns-1-x);
        if (random()*7>edge || random()<(y-15)*.13) continue;
        const flank=Math.cos(.133*x+phase)+Math.cos(.32*x+.7*phase);
        const hatch=flank>0?'/':'\\';
        if (y<near) {
          const mark = d===0 ? (Math.abs(flank)>.56?hatch:'_') : ".:' ."[Math.floor(random()*5)];
          put(x,y,mark,d===0 ? 1 : 0);
        } else {
          const mark = y===near ? '^' : random()>.67 ? hatch : "i:;. "[Math.floor(random()*5)];
          put(x,y,mark,y===near?1:0);
        }
      }
    }
  }

  function moon(x:number,y:number,r:number) {
    for(let j=-r;j<=r;j++) for(let i=-2*r;i<=2*r;i++){
      const d=Math.hypot(i/1.5,j);
      if(d<=r+.15)put(x+i,y+j,d>r-.6?'+':random()>.27?'#':'8',2);
    }
  }

  function ripples(horizon:number, light:number) {
    for(let y=horizon;y<rows;y++) {
      const spread=4+(y-horizon)*.52;
      for(let x=3;x<columns-4;x++) {
        const glow=Math.abs(x-light)<spread*(.5+random());
        if (random() > (glow ? .76 : .16)) continue;
        put(x,y,glow?['~','-','=','_'][x%4]:['--','_','~', '.', '-'][x%5],glow?2:y%2);
      }
    }
  }

  function shrine() {
    peaks(14);
    if(slug==='honest-judge') {
      stamp(18,3,[
        '                     /\\',
        "               __.-'++++'.-.__",
        "        __..-''///////////////''-..__",
        "  \\==++#############################++==/",
        "    '--==__________________________==--'",
        '        || :|       ||       |: ||',
        '        || :|  |[]| || |[]|  |: ||',
        '        || :|  |[]| || |[]|  |: ||',
        '        || :|_______||_______|: ||',
        '    ----++==+================+==++----',
      ]);
    } else {
      stamp(slug==='rest'?16:28,2,[
        "\\__                                   __/",
        "  '===--.._____________________..--==='",
        '    \\################################/',
        '         |M|        #        |M|',
        '      ===|M|========#========|M|===',
        '         |M|                 |M|',
        "         |M|'--.    _    .--'|M|",
        "         |M|   /''-/ \\-''\\   |M|",
        '         |M|  /           \\  |M|',
        '         |M|                 |M|',
        '         |M|                 |M|',
        '        .#M#.               .#M#.',
        '    ____|###|_______________|###|____',
      ]);
    }
  }

  function skyline() {
    const light = 12 + Math.floor(random()*58);
    moon(light,5,3);
    for(let i=0;i<24;i++) {
      const x=Math.floor(random()*76)+4;
      if(Math.abs(light-x)>6) put(x,Math.floor(random()*6),'.',1);
    }
    for(let x=3;x<78;) {
      const w=3+Math.floor(random()*5);
      const y=7+Math.floor(random()*9);
      if(y<10) put(x+1,y-1,'|',1);
      put(x,y,'_'.repeat(w-1),1);
      for(let j=y+1; j<18; j++){
        put(x,j,'|',1);
        for(let i=1;i<w-1;i++) {
          const lit=random()>.54;
          put(x+i,j,lit ? (random()>.5?'=':':') : '.',lit?2:0);
        }
      }
      x+=w;
    }
    if (slug==='reunion') {
      stamp(47,1,[
        "         __",
        "         \\ '-._",
        "  __      \\    '-..____________",
        "  \\ '-.____'  . . . . . . .   '-.",
        "   '-------.    .---------------'",
        "          /_.-'",
      ]);
    }
    ripples(18,light);
  }

  function sea() {
    const phase=random()*6;
    birds(41+Math.round(random()*16),4);
    for(let i=0;i<8;i++) for(let x=2;x<columns-3;x++){
      const wave = Math.sin(.118*x + phase - i*.29) + .43*Math.sin(.26*x - i*.36);
      const y = Math.round(9 + i*1.45 + wave*(1.7 + i*.075));
      if(y>20 || Math.abs(x-42)>38+random()*3-i || random()<.21) continue;
      const slope = Math.cos(.118*x+phase-i*.29) + Math.cos(.26*x-i*.36);
      const foam = wave < -.84;
      const char=foam ? (random()>.6?'o':'+') : slope>.66 ? '\\' : slope<-.66 ? '/' : ['_','~','-','.'][i%4];
      put(x,y,char,foam?2:i%2);
      if(foam && random()<.46) put(x,y-1,"'",1);
    }
  }

  function crane() {
    breeze();
    type Point = [number, number];
    function facet(a:Point, b:Point, c:Point, hatch:string, ink:number) {
      const cross=([x,y]:Point,[u,v]:Point,i:number,j:number)=>(i-x)*(v-y)-(j-y)*(u-x);
      for(let y=0;y<rows;y++) for(let x=0;x<columns;x++) {
        const p=cross(a,b,x,y),q=cross(b,c,x,y),r=cross(c,a,x,y);
        if(Math.min(p,q,r)<0 && Math.max(p,q,r)>0) continue;
        put(x,y,hatch[(x+y)%hatch.length],ink);
      }
    }
    facet([32,14],[51,1],[46,15],'/.',2);
    facet([40,15],[51,1],[46,15],'|',1);
    facet([44,14],[78,5],[49,16],':=/',2);
    for (let x=45; x<78; x++) put(x,Math.round(14-(x-44)*9/34),'-',2);
    facet([12,5],[18,6],[7,9],'+',2);
    facet([12,5],[18,6],[34,16],'\\',2);
    facet([18,6],[28,14],[34,16],'##.',1);
    facet([27,13],[40,10],[55,14],'+',2);
    facet([27,13],[55,14],[41,18],'M#',1);
    facet([35,12],[49,14],[15,21],'/|',2);
    facet([43,14],[49,14],[15,21],'__/',1);
  }

  function bamboo() {
    breeze();
    function leaf(x:number, y:number, dx:number, dy:number, ink:number) {
      const length = Math.hypot(dx,dy*1.5);
      const angle = Math.atan2(dy*1.5,dx);
      for (let j=0;j<rows;j++) for (let i=0;i<columns;i++) {
        const u = i-x, v=(j-y)*1.5;
        const t = (u*Math.cos(angle) + v*Math.sin(angle))/length;
        if(t<0 || t>1) continue;
        const bend = Math.sin(t*Math.PI);
        const depth = v*Math.cos(angle) - u*Math.sin(angle) + Math.sign(dx)*bend*1.7;
        const width = 1.7*bend**.7;
        if (Math.abs(depth)>width+.36) continue;
        const shade = Math.abs(depth) / (width+.36);
        put(i,j,shade<.42 ? 'X' : shade<.8 ? '+' : '.',ink);
      }
    }
    for(let x=6;x<=72;x++) {
      const y= Math.round(19-.47*(x-6)+.0045*(x-6)**2);
      put(x,y,x<24?'=':'-',1);
      if(x%14===9) put(x,y,'o',2);
    }
    leaf(18,14,-10,-9,1);
    leaf(18,14,6,-12,2);
    leaf(30,10,-4,10,1);
    leaf(30,10,12,8,2);
    leaf(40,8,16,-5,1);
    leaf(41,8,6,12,2);
    leaf(51,7,16,9,1);
    leaf(55,7,16,-6,2);
    leaf(64,7,14,6,2);
    stamp(34,6,[".*   .", "  :*", "   :"],2);
  }

  switch (subject) {
    case 'feather': feather(); break;
    case 'mountain':
      if (slug==='morning') moon(54,7,5);
      peaks(slug==='wind-notes-3'?16:13);
      if (slug==='morning') birds(16,5);
      else if (slug==='wind-notes-3') birds(47,5);
      else {
        const x=11+Math.floor(random()*29);
        wings(x,1);
        if (slug==='sky' || slug==='mortal-world') birds(x<26?57:10,5);
      }
      break;
    case 'shrine': shrine(); break;
    case 'crane': crane(); break;
    case 'bamboo': bamboo(); break;
    case 'city': skyline(); break;
    case 'sea': sea(); break;
    case 'lake': {
      const light=slug==='ending'?31:55;
      moon(light,6,5);
      ripples(13,light);
      if(slug==='beginning') stamp(13,9,["      /|","     /:|","    /__|","\\______|_____/"," '--======-'"]);
      if(slug==='illusion') birds(18,5);
      if(slug==='ending') stamp(60,8,['   /\\',' _/==\\_','  |[]|','__|__|___']);
      break;
    }
  }
  return {subject,cells,tone};
}
