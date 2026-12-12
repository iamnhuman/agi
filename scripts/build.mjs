import {build} from 'vite';
import {copyFile,readFile,rename,writeFile} from 'node:fs/promises';
import {validateCatalog} from '../server/catalog.mjs';

const pages = process.argv.includes('--pages');
const catalog = validateCatalog(JSON.parse(await readFile('data/catalog.json','utf8')));

if (!pages) {
  await build({mode:'production'});
  await copyFile('dist/local/site.html','dist/local/index.html');
  await rename('dist/local/brutalist-site.html','dist/local/brutalist.html');
} else {
  const output = 'dist/pages';
  const entries = [
    {source:'site.html', entry:'client/site.tsx', bundle:'atlas', global:'ArtistAtlas', page:'index.html'},
    {source:'brutalist-site.html', entry:'client/brutalist.tsx', bundle:'brutalist', global:'BrutalistAtlas', page:'brutalist.html'},
  ];
  // Each document has an independent script and stylesheet, including on Pages
  // which publishes the self-contained HTML files from the repository root.
  for (const design of entries) {
    const firstBuild = design === entries[0];
    await build({mode:'pages', build:{
      emptyOutDir:firstBuild, copyPublicDir:firstBuild, cssCodeSplit:false,
      lib:{entry:design.entry, name:design.global, formats:['iife'], fileName:design.bundle},
    }});
    const html = await inlinePage(design, output);
    await writeFile(`${output}/${design.page}`,html);
    await writeFile(design.page,withRootAssetPaths(html));
  }
  await writeFile(`${output}/catalog.json`,JSON.stringify(catalog,null,2)+'\n');
  await writeFile(`${output}/.nojekyll`,'');
  await copyFile(`${output}/favicon.svg`,'favicon.svg');
  await copyFile(`${output}/social-preview-v5.jpg`,'social-preview-v5.jpg');
  const rootCatalog = structuredClone(catalog);
  for(const item of [...rootCatalog.artists || [],...rootCatalog.videos || []]){
    if(typeof item.image==='string'&&item.image.startsWith('./avatars/'))
      item.image=item.image.replace('./avatars/','./public/avatars/');
    if(typeof item.media==='string'&&item.media.startsWith('./videos/'))
      item.media=item.media.replace('./videos/','./public/videos/');
  }
  await writeFile('catalog.json',JSON.stringify(rootCatalog,null,2)+'\n');
  await writeFile('.nojekyll','');
}

async function inlinePage(design, output) {
  let [javascript,styles,html] = await Promise.all([
    readFile(`${output}/${design.bundle}.iife.js`,'utf8'),
    readFile(`${output}/${design.bundle}.css`,'utf8'),
    readFile(design.source,'utf8'),
  ]);
  // Vite places CSS next to JS in assets/ when resolving public URLs. Once
  // inlined, these URLs resolve relative to the HTML document instead.
  styles = styles.replaceAll('url(../','url(./');
  if(/^\s*(import|export)\s/m.test(javascript)) throw new Error('Pages-бандл содержит import/export; ожидается обычный скрипт.');
  // A closing script tag inside React's embedded strings would terminate an inline script in HTML.
  javascript = javascript.replace(/<\/script/gi,'<\\/script');
  const sourceScript = `<script type="module" src="/${design.entry}"></script>`;
  if(!html.includes(sourceScript)) throw new Error(`Не найдена точка входа ${design.entry}.`);
  html = html.replace(sourceScript,()=>`<script>\n${javascript}\n</script>`);
  if (html.includes('href="./favicon.svg"')) {
    const icon = await readFile('public/favicon.svg');
    html = html.replace('href="./favicon.svg"',`href="data:image/svg+xml;base64,${icon.toString('base64')}"`);
  }
  return html.replace('</head>',()=>`<style>\n${styles}\n</style></head>`);
}

function withRootAssetPaths(html) {
  return html
    .replaceAll('./avatars/','./public/avatars/')
    .replaceAll('./badges/','./public/badges/')
    .replaceAll('./videos/','./public/videos/')
    .replaceAll('href="./fonts/','href="./public/fonts/')
    .replaceAll('url(./fonts/','url(./public/fonts/')
    .replaceAll('url(./textures/','url(./public/textures/')
    .replaceAll('./textures/command-monitor-armored.webp','./public/textures/command-monitor-armored.webp')
    .replaceAll('./ai-conquer-ra2-','./public/ai-conquer-ra2-')
    .replaceAll('./radar-world-red.webp','./public/radar-world-red.webp')
    .replaceAll('./radar-battlefield.webp','./public/radar-battlefield.webp')
    .replaceAll('./radar-landmarks.webp','./public/radar-landmarks.webp')
    .replaceAll('./video-fallback.svg','./public/video-fallback.svg')
    .replaceAll('url(./cursor-','url(./public/cursor-');
}
