import {put,get} from '@vercel/blob';
import {createHash} from 'node:crypto';
const sha=s=>createHash('sha256').update(s).digest('hex');
const valid=s=>/^[a-f0-9]{64}$/.test(s||'');
async function read(path){let r=await get(path,{access:'private',useCache:false});return r?.statusCode===200?new Response(r.stream).json():null}
async function write(path,data){await put(path,JSON.stringify(data),{access:'private',addRandomSuffix:false,allowOverwrite:true,contentType:'application/json',cacheControlMaxAge:0})}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store');res.setHeader('X-Content-Type-Options','nosniff');
 const token=String(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(!valid(token))return res.status(401).json({error:'auth'});
 const id=token.slice(0,32),base='family/v3/'+sha(id)+'/',cfg=base+'profile.json',dataPath=base+'data.json';
 try{
 let p=await read(cfg),body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
 if(req.method==='POST'){
 if(p)return res.status(409).json({error:'exists'});
 if(!valid(body.childToken)||body.childToken.slice(0,32)!==id||body.childToken===token)return res.status(400).json({error:'invalid child'});
 p={name:String(body.name||'Học sinh lớp 4').slice(0,50),parent:sha(token),child:sha(body.childToken),assignment:null};
 await write(cfg,p);return res.status(200).json({ok:true});
 }
 if(!p)return res.status(404).json({error:'not found'});
 const role=sha(token)===p.parent?'parent':sha(token)===p.child?'child':null;
 if(!role)return res.status(403).json({error:'forbidden'});
 if(req.method==='GET')return res.status(200).json({role,name:p.name,assignment:p.assignment,...(role==='parent'?{data:await read(dataPath)}:{})});
 if(req.method==='PUT'&&role==='child'){
 let d=body.data;if(!d||d.version!==1||!Array.isArray(d.history)||!Array.isArray(d.drafts))return res.status(400).json({error:'bad data'});
 let safe={version:1,history:d.history.slice(-20),drafts:d.drafts.slice(0,8),examProgress:d.examProgress||null,updated:Date.now()};
 if(Buffer.byteLength(JSON.stringify(safe))>240000)return res.status(413).json({error:'too large'});
 await write(dataPath,safe);return res.status(200).json({ok:true});
 }
 if(req.method==='PATCH'&&role==='parent'){
 if('childToken'in body){if(!valid(body.childToken)||body.childToken.slice(0,32)!==id||body.childToken===token)return res.status(400).json({error:'invalid child'});p.child=sha(body.childToken)}
 if('assignment'in body){let a=body.assignment;if(a!==null){if(!a||!/^[a-f0-9]{32}$/.test(a.id)||!['toan','viet','khoa','su','cong','anh'].includes(a.sid)||!Number.isInteger(a.index)||a.index<0||a.index>=(a.sid==='anh'?27:26)||![15,20,25,30,35,40,45,50,60,75,90].includes(a.minutes)||!Number.isFinite(a.due)||a.due<=Date.now())return res.status(400).json({error:'invalid assignment'});a={id:a.id,sid:a.sid,index:a.index,minutes:a.minutes,due:a.due}}p.assignment=a}
 await write(cfg,p);return res.status(200).json({ok:true});
 }
 return res.status(403).json({error:'forbidden'});
 }catch(e){console.error('family v3 failed',e?.name);return res.status(503).json({error:'storage unavailable'})}
}