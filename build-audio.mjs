import {build} from 'esbuild';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import audio from './assets/audio-files.json' with {type:'json'};

if(audio.length!==27||new Set(audio).size!==27)throw Error('Thiếu tệp bài nghe.');
for(const [i,file] of audio.entries()){
 const data=await fs.readFile('assets/audio/'+file);
 const hash=createHash('sha256').update(data).digest('hex').slice(0,12);
 if(file!==`english-${i+1}.${hash}.mp3`||data.length<10000)throw Error('Tệp bài nghe không khớp: '+file);
}
await fs.mkdir('public',{recursive:true});
await fs.cp('assets','public/assets',{recursive:true});
const result=await build({
 entryPoints:['src/app.js','src/app.css'],bundle:true,format:'esm',splitting:true,minify:true,
 outdir:'public/bundles',entryNames:'[name]-[hash]',chunkNames:'[name]-[hash]',
 external:['/assets/*'],metafile:true,logLevel:'info',
});
let html=await fs.readFile('src/index.html','utf8');
for(const [file,meta] of Object.entries(result.metafile.outputs)){
 if(meta.entryPoint==='src/app.js')html=html.replace('__APP_JS__',file.slice('public/'.length));
 if(meta.entryPoint==='src/app.css')html=html.replace('__APP_CSS__',file.slice('public/'.length));
}
if(html.includes('__APP_'))throw Error('Không tìm thấy gói giao diện.');
await fs.writeFile('public/index.html',html);
