import {limitRequest} from '../lib/rate-limit.js';
import {readJournal,appendJournal,deleteJournal,validInput,sha} from '../lib/family-data.js';
import {readJsonBody,InvalidJsonBody} from '../lib/request-body.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store');res.setHeader('X-Content-Type-Options','nosniff');
 const code=String(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{32})$/)?.[1];if(!code)return res.status(401).json({error:'auth'});
 const base='family/v1/'+sha(code)+'/',path='family/v1/'+sha(code)+'.json';
 try{
 if(req.method==='DELETE'){await deleteJournal(base,path);return res.status(200).json({ok:true})}
 if(req.method==='GET'){let d=await readJournal(base,path);if(!d.updated&&!d.history.length&&!d.drafts.length)return res.status(404).json({error:'not found'});delete d.devices;return res.status(200).json(d)}
 if(req.method!=='PUT')return res.status(405).json({error:'method'});
 const raw=readJsonBody(req.body);if(!validInput(raw))return res.status(400).json({error:'invalid data or size'});
 await limitRequest(req,'sync',sha(code));
 const data=await appendJournal(base,path,raw,'legacy');return res.status(200).json({ok:true,historyCount:data.history.length});
 }catch(e){if(e.retryAfter){res.setHeader('Retry-After',String(e.retryAfter));return res.status(429).json({error:e.message})}if(e instanceof InvalidJsonBody)return res.status(400).json({error:e.message});console.error('legacy sync failed',e?.name);return res.status(e.status||503).json({error:'storage unavailable'})}
}
