import {load,mutate,merge,validInput,validMarks,sha,key,readJournal,appendJournal} from '../lib/family-data.js';
const valid=s=>/^[a-f0-9]{64}$/.test(s||'');
export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store');res.setHeader('X-Content-Type-Options','nosniff');
 const token=String(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(!valid(token))return res.status(401).json({error:'auth'});
 const id=token.slice(0,32),base='family/v3/'+sha(id)+'/',cfg=base+'profile.json',dataPath=base+'data.json',gradesPath=base+'grades.json';
 const roleFor=p=>!p?null:sha(token)===p.parent?'parent':sha(token)===p.child?'child':null;
 try{
 let p=(await load(cfg))?.data,body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
 if(req.method==='POST'){
 if(!valid(body.childToken)||body.childToken.slice(0,32)!==id||body.childToken===token)return res.status(400).json({error:'invalid child'});
 await mutate(cfg,old=>{if(old)throw Object.assign(Error('exists'),{status:409});return {name:String(body.name||'Học sinh lớp 4').slice(0,50),parent:sha(token),child:sha(body.childToken),assignment:null}});
 return res.status(200).json({ok:true});
 }
 if(!p)return res.status(404).json({error:'not found'});
 const role=roleFor(p);if(!role)return res.status(403).json({error:'forbidden'});
 // Account-owned profiles require both the per-student parent capability and a current account session.
 if(role==='parent'&&p.account){
  const session=String(req.headers['x-parent-session']||'');
  if(!valid(session)||!valid(p.account))return res.status(403).json({error:'parent session required'});
  const a=(await load('accounts/v1/'+p.account+'/account.json'))?.data;
  if(!a||!Array.isArray(a.sessions)||!a.sessions.some(s=>s.hash===sha(session)&&s.exp>Date.now()))return res.status(403).json({error:'parent session expired'});
  if(!Array.isArray(a.children)||!a.children.some(c=>c.id===id&&c.parentToken===token))return res.status(403).json({error:'profile not owned'});
 }

 if(req.method==='GET'){
 const grades=(await load(gradesPath))?.data||{};
 if(role==='child')return res.status(200).json({role,name:p.name,assignment:p.assignment,grades});
 const data=await readJournal(base,dataPath);delete data.devices;
 return res.status(200).json({role,name:p.name,assignment:p.assignment,grades,data});
 }
 if(req.method==='PUT'&&role==='child'){
 let d=body.data;if(!validInput(d))return res.status(400).json({error:'invalid data or size'});
 const device=/^[a-f0-9]{32}$/.test(body.device||'')?body.device:'legacy';
 if(roleFor((await load(cfg))?.data)!=='child')return res.status(403).json({error:'revoked'});const data=await appendJournal(base,dataPath,d,device);
 return res.status(200).json({ok:true,received:d.history.length,historyCount:data.history.length,updated:data.updated});
 }
 if(req.method==='PATCH'&&role==='parent'){
 if('grade'in body){
 const g=body.grade;if(!validMarks(g?.attempt,g?.marks))return res.status(400).json({error:'invalid grade'});
 let data=await readJournal(base,dataPath);if(!data?.history?.some(r=>r.sid+'-'+r.index+'-'+r.finished===g.attempt))return res.status(404).json({error:'attempt not found'});
 await mutate(gradesPath,old=>({...old,[g.attempt]:{marks:g.marks,updated:Date.now()}}));return res.status(200).json({ok:true})
 }
 if('childToken'in body&&(!valid(body.childToken)||body.childToken.slice(0,32)!==id||body.childToken===token))return res.status(400).json({error:'invalid child'});
 let a=body.assignment;if('assignment'in body&&a!==null){if(!a||!/^[a-f0-9]{32}$/.test(a.id)||!['toan','viet','khoa','su','cong','anh'].includes(a.sid)||!Number.isInteger(a.index)||a.index<0||a.index>=(a.sid==='anh'?27:26)||![15,20,25,30,35,40,45,50,60,75,90].includes(a.minutes)||!Number.isFinite(a.due)||a.due<=Date.now())return res.status(400).json({error:'invalid assignment'});a={id:a.id,sid:a.sid,index:a.index,minutes:a.minutes,due:a.due}}
 await mutate(cfg,old=>{if(roleFor(old)!=='parent')throw Object.assign(Error('forbidden'),{status:403});return {...old,...('childToken'in body?{child:sha(body.childToken)}:{}),...('assignment'in body?{assignment:a}:{})}});return res.status(200).json({ok:true});
 }
 return res.status(403).json({error:'forbidden'});
 }catch(e){console.error('family v3 failed',e?.name);return res.status(e.status||503).json({error:e.status?'request rejected':'storage unavailable'})}
}