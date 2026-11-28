import { put, get, del } from '@vercel/blob';
import { createHash } from 'node:crypto';
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(!['GET','PUT','DELETE'].includes(req.method)){res.setHeader('Allow','GET, PUT, DELETE');return res.status(405).json({error:'method'});}
 const code=String(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{32})$/)?.[1];
 if(!code)return res.status(401).json({error:'invalid code'});
 const path='family/v1/'+createHash('sha256').update(code).digest('hex')+'.json';
 if(!process.env.BLOB_READ_WRITE_TOKEN)return res.status(503).json({error:'storage unavailable'});
 try{
  if(req.method==='DELETE'){const old=await get(path,{access:'private',useCache:false});if(old?.statusCode===200){await old.stream.cancel();await del(old.blob.url)}return res.status(200).json({ok:true});}
  if(req.method==='GET'){const data=await get(path,{access:'private',useCache:false});if(!data||data.statusCode!==200)return res.status(404).json({error:'not found'});const value=await new Response(data.stream).json();return res.status(200).json(value);}
  let raw=typeof req.body==='string'?JSON.parse(req.body):req.body;
  if(!raw||raw.version!==1||!Array.isArray(raw.history)||!Array.isArray(raw.drafts))return res.status(400).json({error:'invalid data'});
  const safe={version:1,history:raw.history.slice(-20),drafts:raw.drafts.slice(0,8),examProgress:raw.examProgress||null,updated:Date.now()};
  const body=JSON.stringify(safe);if(Buffer.byteLength(body)>240000)return res.status(413).json({error:'too large'});
  await put(path,body,{access:'private',addRandomSuffix:false,allowOverwrite:true,contentType:'application/json',cacheControlMaxAge:0});
  return res.status(200).json({ok:true});
 }catch(e){console.error('family operation failed',e?.name);return res.status(503).json({error:'storage unavailable'});}
}