import {build} from 'vite';
import {readFile, writeFile, readdir, mkdir, rename, rm} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../',import.meta.url));
const publicDir = path.join(root,'public');
const destination = path.join(root,'dist','남새.html');
const mime = {'.svg':'image/svg+xml','.webp':'image/webp','.hdr':'application/octet-stream','.glb':'model/gltf-binary','.woff2':'font/woff2'};
async function imageData(file) {
  const bytes = await readFile(path.join(publicDir,file));
  return 'data:'+mime[path.extname(file)]+';base64,'+bytes.toString('base64');
}
// Keep artwork out of the executable module. A duplicate photograph only needs one data block.
const packed = new Map();
const blocks = [];
const tables = {};
const builtNames = {};
function addBytes(bytes,type){
  const body=Buffer.from(bytes).toString('base64');
  const key=type+':'+body;
  let id=packed.get(key);
  if(id===undefined){
    id=blocks.length;
    packed.set(key,id);
    blocks.push('<script type="'+type+'" id="namsae-art-'+id+'">'+body+'</script>');
  }
  return id;
}
for(const [group,extensions] of Object.entries({specimens:['.webp'],surfaces:['.webp','.hdr'],props:['.glb']})){
  const table=tables[group]={};
  for(const name of await readdir(path.join(publicDir,group))){
    const ext=path.extname(name);
    if(extensions.includes(ext))table[path.parse(name).name]=addBytes(await readFile(path.join(publicDir,group,name)),mime[ext]);
  }
}
const botanicalDir=path.join(root,'src/botanical/art');
tables.botanical={};
for(const name of await readdir(botanicalDir)){
  if(name.endsWith('.webp'))tables.botanical['./art/'+name]=addBytes(await readFile(path.join(botanicalDir,name)),mime['.webp']);
}

const built = await build({
  root,
  define:{
    'import.meta.env.NAMSAE_PORTABLE':'true',
    __NAMSAE_SPECIMENS__:'namsaePortable.specimens',
    __NAMSAE_SURFACES__:'namsaePortable.surfaces',
    __NAMSAE_PROPS__:'namsaePortable.props'
  },
  experimental:{
    renderBuiltUrl(file,{hostType}){
      if(hostType==='js'&&file.endsWith('.webp'))return {runtime:'namsaePortable.asset('+JSON.stringify(file)+')'};
    }
  },
  logLevel:'error',
  build:{
    write:false,modulePreload:false,cssCodeSplit:false,
    assetsInlineLimit:file=>file.endsWith('.webp')?false:undefined,
    rolldownOptions:{output:{codeSplitting:false}}
  }
});
const entries=built.output;
const js=entries.filter(e=>e.type==='chunk');
const stylesheet=entries.find(e=>e.type==='asset' && e.fileName.endsWith('.css'));
const document=entries.find(e=>e.fileName==='index.html');
if(js.length!==1 || !stylesheet || !document) throw new Error('독립 실행판을 하나의 프로그램으로 묶을 수 없습니다.');

let css=String(stylesheet.source);
const artwork = new Map();
for (const reference of css.matchAll(/url\((['"]?)(\/[^)'"]+)\1\)/g)) {
  artwork.set(reference[0],reference[2]);
}
for (const [match,file] of artwork) {
  const embedded=await imageData(file.slice(1));
  css=css.replaceAll(match,()=> 'url("'+embedded+'")');
}
for(const entry of entries)if(entry.type==='asset'&&entry.fileName.endsWith('.webp')){
  builtNames[entry.fileName]=addBytes(entry.source,'image/webp');
}
// A blob URL stays valid across materials and screens until this document unloads.
// Opening a specimen later decodes only its compressed file, once.
const helper=`const namsaePortable=(()=>{
  const images=new Map(),files=${JSON.stringify(builtNames)},tables=${JSON.stringify(tables)};
  function get(id){
    if(images.has(id))return images.get(id);
    const node=document.getElementById('namsae-art-'+id),data=node.textContent;
    let bytes;
    if(typeof Uint8Array.fromBase64==='function')bytes=Uint8Array.fromBase64(data);
    else{
      const binary=atob(data);
      bytes=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
    }
    const url=URL.createObjectURL(new Blob([bytes],{type:node.type}));
    images.set(id,url);node.remove();return url;
  }
  const api={asset:name=>get(files[name])};
  for(const [group,table] of Object.entries(tables)){
    const entries=api[group]=Object.create(null);
    for(const [key,id] of Object.entries(table))Object.defineProperty(entries,key,{get:()=>get(id)});
  }
  return api;
})();`;
// A literal closing tag inside a JavaScript string would end the HTML script.
const code=js[0].code.replace(/<\/script/gi,'<\\/script');
const favicon=await imageData('leaf.svg');
const fontLicense=(await Promise.all(['OFL.txt','NanumMyeongjo-OFL.txt'].map(name=>readFile(path.join(publicDir,'fonts',name),'utf8')))).join('\n\n');
const html=String(document.source)
  .replace(/<script\b[^>]*\bsrc="[^"]+"[^>]*><\/script>/g,'')
  .replace(/<link\b[^>]*rel="stylesheet"[^>]*>/g,()=>'<style>'+css+'</style>')
  .replace('href="/leaf.svg"',()=> 'href="'+favicon+'"')
  .replace('</head>',()=>'<script type="text/plain" id="font-license">'+fontLicense+'</script>\n</head>')
  .replace('</body>',()=>blocks.join('')+'<script type="module">'+helper+code+'</script>\n</body>');
await mkdir(path.dirname(destination),{recursive:true});
const temporary=destination+'.'+randomUUID()+'.tmp';
try {
  await writeFile(temporary,html,{flag:'wx'});
  await rename(temporary,destination);
} finally {
  await rm(temporary,{force:true});
}
console.log('독립 실행판  dist/남새.html  '+(Buffer.byteLength(html)/1024/1024).toFixed(2)+' MiB');
