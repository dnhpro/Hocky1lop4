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
let html=await fs.readFile('index.html','utf8');
const js=html.match(/<script>([\s\S]*?)<\/script>/),css=html.match(/<style>([\s\S]*?)<\/style>/);
if(!js||!css)throw Error('Missing app source');
const script=js[1].replace(/^const AUDIO_FILES=.*;$/m,()=>`const AUDIO_FILES=${JSON.stringify(audio)};`);
await fs.writeFile('public/app-v33.js',script);
await fs.writeFile('public/app-v33.css',css[1]);
html=html.replace('<script src="https://cdn.tailwindcss.com"></script>','').replace(js[0],'<script defer src="/app-v33.js"></script>').replace(css[0],'<link rel="stylesheet" href="/app-v33.css">');
await fs.writeFile('public/index.html',html);
