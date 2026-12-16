import { cpSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';

function* elements(node) {
  if (node.tagName) yield node;
  for (const child of node.childNodes ?? []) yield* elements(child);
}

function renderedAssets(out) {
  const images=new Set();
  let works;
  let memo;
  function preview(url) {
    const file=url?.split(/[?#]/,1)[0];
    if (/^\/images\/(?:preview\/qiongyoo-\d+|collection\/[^/]+-preview)\.webp$/.test(file) ||
        /^\/images\/edits\/(?:7[5-9]|8[0-2])\.[a-z]+$/.test(file)) images.add(file);
  }
  for (const path of readdirSync(out,{recursive:true})) {
    if (!path.endsWith('.html')) continue;
    const html=parse(readFileSync(resolve(out,path),'utf8'));
    for (const node of elements(html)) {
      const attr=name=>node.attrs.find(a=>a.name===name)?.value;
      if (node.tagName==='img') {
        if (attr('data-picture')==='85') memo=attr('src').split(/[?#]/,1)[0];
        preview(attr('src'));
        preview(attr('data-src'));
      } else if (node.tagName==='a' && attr('data-view-art')!==undefined) {
        images.add(attr('href').split(/[?#]/,1)[0]);
      } else if (node.tagName==='video') {
        preview(attr('poster'));
      } else if (node.tagName==='div' && attr('id')==='swup' && attr('data-swup-route')==='about') {
        preview(JSON.parse(attr('data-pictures') ?? '{}')[44]);
      } else if (node.tagName==='script' && attr('id')==='gallery-collection' &&
                 path.split(sep).join('/')==='gallery/index.html') {
        works=JSON.parse(node.childNodes[0].value);
      }
    }
  }
  if (!works?.length) throw new Error('艺术馆没有可用的布展清单');
  for (const work of works) {
    for (const page of [work,...(work.pages ?? [])]) {
      for (const path of [page.src,page.preview]) images.add(path.split(/[?#]/,1)[0]);
    }
  }
  return { works, images, memo };
}

export const exhibitionAssets = {
  name:'exhibition-assets',
  hooks: {
    'astro:build:setup': ({ vite }) => {
      vite.build.copyPublicDir=false;
    },
    'astro:build:done': ({dir,logger}) => {
      const out=fileURLToPath(dir);
      const root=resolve('public');
      const {works,images,memo}=renderedAssets(out);
      if (!memo) throw new Error('艺术馆没有指定留言板便签');
      for (const file of [memo,...images]) {
        if (!file.startsWith('/images/') || !existsSync(resolve(root,'.'+file))) {
          throw new Error('找不到展品图片 '+file);
        }
      }
      cpSync(root,out,{
        recursive:true,
        filter:source=>{
          const url='/'+relative(root,source).split(sep).join('/');
          if (url==='/images/museum/momiji-note.png' || url.startsWith('/images/edits/85.')) return url===memo;
          const artwork=/^\/images\/(?:exhibition|collection)\//.test(url) ||
            /^\/images\/preview\/qiongyoo-\d+\.webp$/.test(url) || /^\/images\/edits\/(?:7[5-9]|8[0-2])\./.test(url);
          return !artwork || images.has(url);
        },
      });
      logger.info('布展 '+works.length+' 件，发布 '+images.size+' 个图像文件（含缩略图）');
    },
  },
};

