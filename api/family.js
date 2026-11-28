import {del} from '@vercel/blob';
import {load,mutate,merge,validInput,sha} from '../lib/family-data.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store');res.setHeader('X-Content-Type-Options','nosniff');
 const code=String(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{32})$/)?.[1];if(!code)return res.status(401).json({error:'auth'});
 const path='family/v1/'+sha(code)+'.json';
 try{
 if(req.method==='DELETE'){const old=await load(path);if(old)await del(path,{ifMatch:old.etag});return res.status(200).json({ok:true})}
 if(req.method==='GET'){let old=await load(path);if(!old)return res.status(404).json({error:'not found'});let d=merge(old.data,null);delete d.devices;return res.status(200).json(d)}
 if(req.method!=='PUT')return res.status(405).json({error:'method'});
 let raw=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!validInput(raw))return res.status(400).json({error:'invalid data or size'});
 const data=await mutate(path,old=>merge(old,raw));return res.status(200).json({ok:true,historyCount:data.history.length});
 }catch(e){console.error('legacy sync failed',e?.name);return res.status(e.status||503).json({error:'storage unavailable'})}
}