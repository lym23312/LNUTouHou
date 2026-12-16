# LNU 东方社 · LNU Touhou

辽宁大学东方社官网。首页的作品画带通往《偶见幻想乡》艺术馆和《Aya 杂感记录》书架。在艺术馆里，可以沿石路走到朱桥，也可以在射命丸文的书桌上翻开社刊。

本网站的设计受到 [4WIDE](https://4wide.jp/) 的启发。

## 本地开发

推荐使用 Node.js 24。在仓库根目录运行以下命令。

```sh
npm ci
npm run dev
```

打开终端显示的地址即可浏览。点击页头的「编辑页面」可以修改文字、替换图片和调整布展。编辑器会把改动保存到本地项目，提交前请检查文件变化。

## 项目结构

网站使用 Astro 和 TypeScript 构建，三维场景使用 Three.js，页面切换和动效使用 Swup、GSAP 与 Lenis。

| 开发内容 | 相关文件 |
| --- | --- |
| 页面、布局与组件 | `src/pages/`、`src/layouts/`、`src/components/` |
| 样式与交互 | `src/styles/`、`src/scripts/pages/` |
| 首页画带与三维艺术馆 | `src/scripts/webgl/` |
| 社团资料、文章与默认展品 | `src/data/site.ts`、`src/data/essays.json`、`src/data/exhibition.json` |
| 页面编辑记录与图库 | `content/edits.json`、`content/pixiv.json` |
| 图片、字体与图标 | `public/` |
| 本地编辑器与构建脚本 | `dev/`、`scripts/` |

## 协作与预览

修改文章或展品时，请保留已有的篇目标识和作品 ID，以免影响原有链接和阅读进度。更换图片时，请一并提交对应的数据和资源文件，保留画师署名与原作链接。

```sh
npm run build
npm run preview
```

提交前在预览中检查改动涉及的页面和手机布局。正式部署只需上传 `dist/` 内的内容。发布版不包含本地编辑器或写入接口。
