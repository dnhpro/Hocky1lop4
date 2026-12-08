import fs from 'node:fs/promises';
import text2wav from 'text2wav';
import { Mp3Encoder } from '@breezystack/lamejs';
import scripts from './listening.json' with {type:'json'};
function decodeWav(buf){
 const b=Buffer.from(buf);if(b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WAVE')throw Error('Invalid WAV');let rate,channels,bits,format,pcm;
 for(let i=12;i+8<=b.length;){const type=b.toString('ascii',i,i+4),size=b.readUInt32LE(i+4),start=i+8;
  if(type==='fmt '){format=b.readUInt16LE(start);channels=b.readUInt16LE(start+2);rate=b.readUInt32LE(start+4);bits=b.readUInt16LE(start+14)}
  if(type==='data'){const len=Math.min(size,b.length-start);pcm=new Int16Array(Math.floor(len/2));for(let j=0;j<pcm.length;j++)pcm[j]=b.readInt16LE(start+j*2);break}
  i=start+size+(size%2);
 }
 if(!pcm||format!==1||channels!==1||bits!==16)throw Error('Unexpected PCM');return {rate,pcm};
}
await fs.mkdir('public/audio',{recursive:true});
await fs.cp('assets','public/assets',{recursive:true});
let html=await fs.readFile('index.html','utf8');const js=html.match(/<script>([\s\S]*?)<\/script>/),css=html.match(/<style>([\s\S]*?)<\/style>/);if(!js||!css)throw Error('Missing app source');await fs.writeFile('public/app-v33.js',js[1]);await fs.writeFile('public/app-v33.css',css[1]);html=html.replace('<script src="https://cdn.tailwindcss.com"></script>','').replace(js[0],'<script defer src="/app-v33.js"></script>').replace(css[0],'<link rel="stylesheet" href="/app-v33.css">');await fs.writeFile('public/index.html',html);
for(let i=0;i<scripts.length;i++){
 const lines=scripts[i].match(/Number \d+\..*?(?=Number \d+\.|$)/g)||[];if(lines.length!==(i<7?8:4))throw Error('Invalid listening script '+(i+1));
 const parts=[];let rate;
 for(const l of lines){
   let t=l.trim().replace(/[’]/g,"'");const wav=await text2wav(t,{voice:'en-us',speed:135});const decoded=decodeWav(wav);rate=decoded.rate;
   parts.push(decoded.pcm,new Int16Array(Math.round(rate*1.3)),decoded.pcm,new Int16Array(rate*4));
 }
 const encoder=new Mp3Encoder(1,rate,64),chunks=[];
 for(const p of parts)for(let j=0;j<p.length;j+=1152){const bytes=encoder.encodeBuffer(p.subarray(j,j+1152));if(bytes.length)chunks.push(Buffer.from(bytes));}
 chunks.push(Buffer.from(encoder.flush()));const mp3=Buffer.concat(chunks);if(mp3.length<10000)throw Error('Audio too short '+i);
 await fs.writeFile('public/audio/english-'+(i+1)+'.mp3',mp3);console.log('MP3',i+1,mp3.length);
}
console.log('Generated '+scripts.length+' MP3s');
