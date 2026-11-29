import {load,mutate,merge,validInput,validMarks,sha,key,readJournal,appendJournal} from '../lib/family-data.js';
const valid=s=>/^[a-f0-9]{64}$/.test(s||'');
export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store');res.setHeader('X-Content-Type-Options','nosniff');
 const token=String(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(!valid(token))return res.status(401).json({error:'auth'});
 const id=token.slice(0,32),base='family/v3/'+sha(id)+'/',cfg=base+'profile.json',dataPath=base+'data.json',gradesPath=base+'grades.json';
 const roleFor=async p=>{if(!p)return null;if(sha(token)===p.parent)return 'parent';if(sha(token)===p.child)return 'child';if(p.account){const a=(await load('accounts/v1/'+p.account+'/account.json'))?.data;if((a?.devices||[]).some(d=>!d.revoked&&(d.tokens||[]).some(t=>t.id===id&&t.hash===sha(token))))return 'child'}return null};
 try{
 let p=(await load(cfg))?.data,body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
 if(req.method==='POST'&&body.action!=='start'){
 if(!valid(body.childToken)||body.childToken.slice(0,32)!==id||body.childToken===token)return res.status(400).json({error:'invalid child'});
 await mutate(cfg,old=>{if(old)throw Object.assign(Error('exists'),{status:409});return {name:String(body.name||'Học sinh lớp 4').slice(0,50),parent:sha(token),child:sha(body.childToken),assignment:null}});
 return res.status(200).json({ok:true});
 }
 if(!p)return res.status(404).json({error:'not found'});
 const role=await roleFor(p);if(!role)return res.status(403).json({error:'forbidden'});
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
 if(role==='child')return res.status(200).json({role,name:p.name,assignment:p.assignment,mode:p.mode==='assigned'?'assigned':'free',grades});
 const data=await readJournal(base,dataPath);delete data.devices;
 return res.status(200).json({role,name:p.name,assignment:p.assignment,grades,data});
 }

 if(req.method==='POST'&&role==='child'&&body.action==='start'){
  const sid=body.sid,index=body.index;
  if(!['toan','viet','khoa','su','cong','anh'].includes(sid)||!Number.isInteger(index)||index<0||index>=(sid==='anh'?27:26))return res.status(400).json({error:'invalid exam'});
  const a=p.assignment,assigned=typeof body.assignmentId==='string'&&a&&a.id===body.assignmentId&&a.sid===sid&&a.index===index&&a.due>Date.now();
  if(body.assignmentId&&!assigned||p.mode==='assigned'&&!assigned)return res.status(403).json({error:'assignment required'});
  if(assigned){const data=await readJournal(base,dataPath);if(data.history.some(r=>r.assignmentId===a.id))return res.status(409).json({error:'assignment already submitted'})}
  return res.status(200).json({ok:true,mode:p.mode==='assigned'?'assigned':'free',assignment:assigned?a:null});
 }
 if(req.method==='PUT'&&role==='child'){
 let d=body.data;if(!validInput(d))return res.status(400).json({error:'invalid data or size'});
 const device=/^[a-f0-9]{32}$/.test(body.device||'')?body.device:'legacy';
 if(await roleFor((await load(cfg))?.data)!=='child')return res.status(403).json({error:'revoked'});const live=(await load(cfg))?.data;if(await roleFor(live)!=='child')return res.status(403).json({error:'revoked'});
 const allowed=(r,isDraft)=>{if(live.mode!=='assigned')return true;const start=isDraft?Number(r.start):Number(r.finished)-Number(r.elapsed||0);if(start>0&&start<(live.modeSince||0))return true;return [live.assignment,...(live.assignmentLog||[])].some(a=>a&&a.id===r.assignmentId&&a.sid===r.sid&&a.index===r.index&&start>0&&start<=a.due)};
 const rejected=d.history.filter(r=>!allowed(r,false)).map(r=>r.sid+'-'+r.index+'-'+r.finished);const filtered={...d,history:d.history.filter(r=>allowed(r,false)),drafts:d.drafts.filter(r=>allowed(r,true)),...(live.mode==='assigned'?{examProgress:null}:{})};const data=await appendJournal(base,dataPath,filtered,device);
 return res.status(200).json({ok:true,received:filtered.history.length,rejected,historyCount:data.history.length,updated:data.updated});
 }
 if(req.method==='PATCH'&&role==='parent'){
 if('grade'in body){
 const g=body.grade;if(!validMarks(g?.attempt,g?.marks))return res.status(400).json({error:'invalid grade'});
 let data=await readJournal(base,dataPath);if(!data?.history?.some(r=>r.sid+'-'+r.index+'-'+r.finished===g.attempt))return res.status(404).json({error:'attempt not found'});
 await mutate(gradesPath,old=>({...old,[g.attempt]:{marks:g.marks,updated:Date.now()}}));return res.status(200).json({ok:true})
 }
 if('mode'in body&&!['free','assigned'].includes(body.mode))return res.status(400).json({error:'invalid mode'});
 if('childToken'in body&&(!valid(body.childToken)||body.childToken.slice(0,32)!==id||body.childToken===token))return res.status(400).json({error:'invalid child'});
 let a=body.assignment;if('assignment'in body&&a!==null){if(!a||!/^[a-f0-9]{32}$/.test(a.id)||!['toan','viet','khoa','su','cong','anh'].includes(a.sid)||!Number.isInteger(a.index)||a.index<0||a.index>=(a.sid==='anh'?27:26)||![15,20,25,30,35,40,45,50,60,75,90].includes(a.minutes)||!Number.isFinite(a.due)||a.due<=Date.now())return res.status(400).json({error:'invalid assignment'});a={id:a.id,sid:a.sid,index:a.index,minutes:a.minutes,due:a.due}}
 await mutate(cfg,old=>{if(!old||sha(token)!==old.parent)throw Object.assign(Error('forbidden'),{status:403});return {...old,...('childToken'in body?{child:sha(body.childToken)}:{}),...('assignment'in body?{assignment:a,assignmentLog:[...(old.assignmentLog||[]),...(old.assignment?[old.assignment]:[])].slice(-100)}:{}),...('mode'in body?{mode:body.mode,modeSince:old.mode!==body.mode?Date.now():old.modeSince||0}:{})}});return res.status(200).json({ok:true});
 }
 return res.status(403).json({error:'forbidden'});
 }catch(e){console.error('family v3 failed',e?.name);return res.status(e.status||503).json({error:e.status?'request rejected':'storage unavailable'})}
}