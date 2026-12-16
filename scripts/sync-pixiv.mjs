import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join, extname } from 'node:path';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { tagsFor } from './pixiv-tags.mjs';

const userId = '84505601';
const archive = resolve('../ToolsMaterials/Assets/Pixiv');
const source = join(archive, 'bookmarks.json');
const destination = resolve('content/pixiv.json');
const featured = JSON.parse(await readFile('src/data/exhibition.json','utf8'));
const previous = existsSync(destination) ? JSON.parse(await readFile(destination,'utf8')).works : [];
const index = new Map(previous.map(w=>[w.id,w]));
const readJSON = async url => {
  const response = await fetch(url, {signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw new Error('Pixiv HTTP ' + response.status);
  const result = await response.json();
  if (result.error) throw new Error(result.message);
  return result.body;
};

async function bookmarks() {
  const { readBookmarks } = await import('./pixiv-bookmarks.mjs');
  const found = new Map();
  const cache = existsSync(source) ? JSON.parse(await readFile(source,'utf8')).works : [];
  const selections=await readBookmarks(userId);
  for (const item of selections) {
    if (item.isMasked || item.xRestrict !== 0 || !item.tags.some(t=>/^(?:東方|东方|touhou)(?:\s*project)?$/i.test(t))) continue;
    const {id,title,userName:artist,userId:author,tags,aiType} = item;
    if (!/^\d+$/.test(id)) throw new Error('Pixiv 作品编号无效');
    const version=item.url?.split('/img/')[1]?.slice(0,19);
    const prior=cache.find(w=>w.id===id);
    let pages=prior?.pages;
    if(!version || pages?.length!==item.pageCount || !pages[0].url.includes('/img/'+version+'/')) {
      const data=await readJSON('https://www.pixiv.net/ajax/illust/'+id+'/pages?lang=zh');
      if (!data.length || data.length !== item.pageCount) throw new Error('组图不完整 '+id);
      pages=data.map(p=>({url:p.urls.original,width:p.width,height:p.height}));
    }
    found.set(id,{id,title,artist,userId:author,tags,aiType,pages});
  }
  if (!found.size) throw new Error('没有可读的东方收藏，未改动现有画展。');
  return {userId,works:[...found.values()]};
}

async function save(file,data) {
  await writeFile(file+'.tmp',data);
  await rename(file+'.tmp',file);
}
async function rendition(id,p,page) {
  const url = new URL(page.url);
  if (url.origin !== 'https://i.pximg.net' || !url.pathname.startsWith('/img-original/img/') ||
      !url.pathname.endsWith('/'+id+'_p'+p+extname(url.pathname)) || !/^\.\w+$/.test(extname(url.pathname))) {
    throw new Error('原图地址与作品不符 '+id);
  }
  const key = id+'_p'+p+'-'+createHash('sha256').update(url.href).digest('hex').slice(0,10);
  const file = join(archive,'original',key+extname(url.pathname));
  const src = '/images/pixiv/'+key+'.webp';
  const preview = '/images/pixiv/'+key+'-s.webp';
  const cached = index.get(id);
  const hit = cached?.pages?.[p] ?? (p === 0 ? cached : null);
  if (hit?.src === src && existsSync(file) && existsSync('public'+src) && existsSync('public'+preview)) {
    const {width,height} = hit;
    return {src,preview,width,height};
  }
  let bytes;
  if (existsSync(file)) bytes = await readFile(file);
  else {
    if (useCache) throw new Error('缺少原件 '+file+'，请先运行 npm run sync:pixiv。');
    const res = await fetch(url,{headers:{Referer:'https://www.pixiv.net/artworks/'+id},signal:AbortSignal.timeout(90000)});
    if (!res.ok) throw new Error(id+' p'+p+' HTTP '+res.status);
    bytes = Buffer.from(await res.arrayBuffer());
  }
  const original=sharp(bytes).rotate();
  const {width,height} = (await original.metadata()).autoOrient;
  if (width !== page.width || height !== page.height) throw new Error(id+' p'+p+' 原图尺寸不符 '+width+'x'+height);
  if (!existsSync(file)) await save(file,bytes);
  const web = async (max,quality,path) => {
    if (existsSync(path)) return;
    const data=await original.clone().resize(max,max,{fit:'inside',withoutEnlargement:true}).webp({quality,effort:4}).toBuffer();
    await save(path,data);
  };
  await web(2800,93,'public'+src);
  await web(1000,86,'public'+preview);
  return {src,preview,width:Math.min(width,Math.round(2800*width/Math.max(width,height))),height:Math.min(height,Math.round(2800*height/Math.max(width,height)))};
}

await mkdir(join(archive,'original'),{recursive:true});
await mkdir('public/images/pixiv',{recursive:true});
const useCache = process.argv.includes('--from-cache');
const data = useCache ? JSON.parse(await readFile(source,'utf8')) : await bookmarks();
const works = new Map();
const queue=[...data.works];
const failures=[];
async function worker(){
  while(queue.length){
    const item=queue.shift();
    const {id,title,artist,userId,aiType}=item;
    const original=featured.find(w=>w.id===id);
    const url='https://www.pixiv.net/artworks/'+id;
    try {
      const pages=[];
      for(const [i,page] of item.pages.entries()) {
        if(original && i===0) {
          const {src,width,height}=original;
          pages.push({src,width,height,preview:'/images/preview/'+id+'.webp'});
        } else pages.push(await rendition(id,i,page));
      }
      works.set(id,{id,title,artist,userId,url,...pages[0],pageCount:pages.length,...(pages.length>1?{pages}:{}),
        tags:tagsFor(item),originalTags:item.tags,aiType});
      if(works.size%10===0) console.log(works.size+'/'+data.works.length);
    } catch(error) {
      failures.push(id); console.error(error.message,error.cause?.code??'');
      if (error.message.includes('HTTP 429')) queue.length=0;
    }
  }
}
await Promise.all([worker(),worker(),worker()]);
if(failures.length) throw new Error('未完成原图处理，保留原有目录。'+failures.join('、'));
const order=new Set([...featured,...previous,...data.works].map(w=>w.id));
const records=[...order].map(id=>works.get(id)??index.get(id)).filter(Boolean);
if(!useCache)await save(source,JSON.stringify(data,null,2)+'\n');
await save(destination,JSON.stringify({works:records},null,2)+'\n');
console.log('东方收藏 '+works.size+' 件，本机馆藏 '+records.length+' 件。');

