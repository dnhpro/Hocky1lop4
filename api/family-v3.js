import {derivedParentToken,parentHash,legacyChildHash} from '../lib/parent-credentials.js';
import {limitRequest} from '../lib/rate-limit.js';
import {isDeepStrictEqual} from 'node:util';
import {load,mutate,validInput,validMarks,validExamIndex,sha,key,historyRecord,readJournal,appendJournal} from '../lib/family-data.js';
import {readJsonBody,InvalidJsonBody} from '../lib/request-body.js';
const valid=s=>/^[a-f0-9]{64}$/.test(s||'');
const validId=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
const SUBMISSION_GRACE_MS=60_000;
const attemptPath=(base,id)=>base+'assignment-starts/'+id+'.json';

async function authorize(profile,id,token,session){
 if(!profile)return null;
 const hash=sha(token),owner=profile.account||profile.importAccount;
 const account=owner?(await load('accounts/v1/'+owner+'/account.json'))?.data:null;
 const student=account?.children?.find(c=>c.id===id&&parentHash(c)===profile.parent);
 const owned=Boolean(profile.account||student);
 if(hash===profile.parent||student&&token===derivedParentToken(owner,id)){
  if(!owned)return 'parent';
  return student&&valid(session)&&account.sessions?.some(s=>s.hash===sha(session)&&s.exp>Date.now())?'parent':null;
 }
 if(hash===profile.child&&(!owned||(!account?.legacyChildDisabled&&student&&legacyChildHash(student)===hash)))return 'child';
 if(student&&account.devices?.some(d=>!d.revoked&&d.tokens?.some(t=>t.id===id&&t.hash===hash)))return 'child';
 return null;
}

function allowedAssignment(record,assignment,attempt,receivedAt,isDraft){
 if(!assignment)return false;
 const start=isDraft?record.start:record.finished-(record.elapsed||0);
 if(!Number.isSafeInteger(start)||start<=0||start>assignment.due)return false;
 if(assignment.timing!=='server')return isDraft||Number.isSafeInteger(record.finished)&&record.finished>=start&&record.finished<=assignment.due;
 if(!attempt||start!==attempt.startedAt)return false;
 if(isDraft)return record.deadline===attempt.deadline;
 return Number.isSafeInteger(record.finished)&&record.finished>=start&&record.finished<=attempt.deadline&&receivedAt<=attempt.deadline+SUBMISSION_GRACE_MS;
}

async function syncV3(base,dataPath,profile,d,device,receivedAt){
 const assignments=new Map([...(profile.assignmentLog||[]),profile.assignment].filter(Boolean).map(a=>[a.id,a]));
 const attempts=new Map();
 const matchingAssignment=r=>{
  const a=assignments.get(r.assignmentId);
  if(a&&a.sid===r.sid&&a.index===r.index)return a;
 };
 const allowed=async (record,isDraft)=>{
  const a=matchingAssignment(record);
  if(!a)return false;
  if(a.timing==='server'&&!attempts.has(a.id))attempts.set(a.id,(await load(attemptPath(base,a.id)))?.data);
  return allowedAssignment(record,a,attempts.get(a.id),receivedAt,isDraft);
 };
 const freeAllowed=(r,isDraft)=>{
  const start=isDraft?r.start:r.finished-(r.elapsed||0);
  return profile.mode!=='assigned'||start>0&&start<(profile.modeSince||0);
 };
 const assigned=d.history.filter(r=>validId(r.assignmentId));
 const older=assigned.some(r=>matchingAssignment(r)?.timing!=='server')?(await readJournal(base,dataPath)).history:[];
 const accepted=[],rejected=[],history=[],drafts=[];
 for(const record of d.history){
  let saved=false;
  if(validId(record.assignmentId)){
   const normalized=historyRecord(record);
   const prior=older.filter(r=>r.assignmentId===record.assignmentId);
   if(prior.length){
    saved=prior.some(r=>key(r)===key(normalized));
   }else if(matchingAssignment(record)){
    const pathname=base+'history-journal/assigned-'+record.assignmentId+'.json';
    const result=await mutate(pathname,async old=>{
     if(!old&&await allowed(record,false))return {history:[normalized],updated:receivedAt};
    });
    saved=isDeepStrictEqual(result?.history?.[0],normalized);
   }
   if(saved)accepted.push(normalized);
  }else if(!record.assignmentId&&freeAllowed(record,false)){
   history.push(record);
   saved=true;
  }
  if(!saved)rejected.push(record.sid+'-'+record.index+'-'+record.finished);
 }
 for(const record of d.drafts){
  if(record.assignmentId?await allowed(record,true):freeAllowed(record,true))drafts.push(record);
 }
 const filtered={...d,history,drafts,...(profile.mode==='assigned'?{examProgress:null}:{})};
 const data=await appendJournal(base,dataPath,filtered,device,accepted);
 return {ok:true,received:history.length+accepted.length,rejected,historyCount:data.history.length,updated:data.updated};
}

export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store');res.setHeader('X-Content-Type-Options','nosniff');
 const token=String(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(!valid(token))return res.status(401).json({error:'auth'});
 const id=token.slice(0,32),base='family/v3/'+sha(id)+'/',cfg=base+'profile.json',dataPath=base+'data.json',gradesPath=base+'grades.json';
 const session=String(req.headers['x-parent-session']||'');
 try{
 const body=readJsonBody(req.body)||{};
 if(req.method==='PUT')await limitRequest(req,'sync',sha(id));
 if(req.method==='POST'&&body.action!=='start')await limitRequest(req,'profile',sha(id));
 const p=(await load(cfg))?.data;
 if(req.method==='POST'&&body.action!=='start'){
 if(!valid(body.childToken)||body.childToken.slice(0,32)!==id||body.childToken===token)return res.status(400).json({error:'invalid child'});
 await mutate(cfg,old=>{if(old)throw Object.assign(Error('exists'),{status:409});return {name:String(body.name||'Học sinh lớp 4').slice(0,50),parent:sha(token),child:sha(body.childToken),assignment:null}});
 return res.status(200).json({ok:true});
 }
 if(!p)return res.status(404).json({error:'not found'});
 const role=await authorize(p,id,token,session);if(!role)return res.status(403).json({error:'forbidden'});

 if(req.method==='GET'){
 const grades=(await load(gradesPath))?.data||{};
 if(role==='child')return res.status(200).json({role,name:p.name,assignment:p.assignment,mode:p.mode==='assigned'?'assigned':'free',grades});
 const data=await readJournal(base,dataPath);delete data.devices;
 return res.status(200).json({role,name:p.name,assignment:p.assignment,mode:p.mode==='assigned'?'assigned':'free',grades,data});
 }

 if(req.method==='POST'&&role==='child'&&body.action==='start'){
  const sid=body.sid,index=body.index;
  if(!validExamIndex(sid,index))return res.status(400).json({error:'invalid exam'});
  const a=p.assignment,assigned=typeof body.assignmentId==='string'&&a&&a.id===body.assignmentId&&a.sid===sid&&a.index===index&&a.due>Date.now();
  if(body.assignmentId&&!assigned||p.mode==='assigned'&&!assigned)return res.status(403).json({error:'assignment required'});
  let assignment=assigned?a:null;
  if(assigned){
   const stored=a.timing==='server'?(await load(base+'history-journal/assigned-'+a.id+'.json'))?.data:null;
   const older=a.timing==='server'?null:await readJournal(base,dataPath);
   if(stored||older?.history.some(r=>r.assignmentId===a.id))return res.status(409).json({error:'assignment already submitted'});
   if(a.timing==='server'){
    const attempt=await mutate(attemptPath(base,a.id),old=>{
     if(!old){const startedAt=Date.now();return {startedAt,deadline:Math.min(a.due,startedAt+a.minutes*60_000)}}
    });
    const serverTime=Date.now();
    if(attempt.deadline<=serverTime)return res.status(403).json({error:'assignment required'});
    assignment={...a,...attempt,serverTime};
   }
  }
  return res.status(200).json({ok:true,mode:p.mode==='assigned'?'assigned':'free',assignment});
 }
 if(req.method==='PUT'&&role==='child'){
 let d=body.data;if(!validInput(d))return res.status(400).json({error:'invalid data or size'});
 const device=/^[a-f0-9]{32}$/.test(body.device||'')?body.device:'legacy';
 const live=(await load(cfg))?.data;if(await authorize(live,id,token,session)!=='child')return res.status(403).json({error:'revoked'});
 return res.status(200).json(await syncV3(base,dataPath,live,d,device,Date.now()));
 }
 if(req.method==='PATCH'&&role==='parent'){
 if('grade'in body){
 const g=body.grade;if(!validMarks(g?.attempt,g?.marks))return res.status(400).json({error:'invalid grade'});
 let data=await readJournal(base,dataPath);if(!data?.history?.some(r=>r.sid+'-'+r.index+'-'+r.finished===g.attempt))return res.status(404).json({error:'attempt not found'});
 await mutate(gradesPath,old=>({...old,[g.attempt]:{marks:g.marks,updated:Date.now()}}));return res.status(200).json({ok:true})
 }
 if('mode'in body&&!['free','assigned'].includes(body.mode))return res.status(400).json({error:'invalid mode'});
 if('childToken'in body&&(!valid(body.childToken)||body.childToken.slice(0,32)!==id||body.childToken===token))return res.status(400).json({error:'invalid child'});
 let a=body.assignment;if('assignment'in body&&a!==null){if(!a||!/^[a-f0-9]{32}$/.test(a.id)||!validExamIndex(a.sid,a.index)||![15,20,25,30,35,40,45,50,60,75,90].includes(a.minutes)||!Number.isSafeInteger(a.due)||a.due<=Date.now())return res.status(400).json({error:'invalid assignment'});a={id:a.id,sid:a.sid,index:a.index,minutes:a.minutes,due:a.due,timing:'server'}}
 await mutate(cfg,async old=>{if(await authorize(old,id,token,session)!=='parent')throw Object.assign(Error('forbidden'),{status:403});return {...old,...('childToken'in body?{child:sha(body.childToken)}:{}),...('assignment'in body?{assignment:a,assignmentLog:[...(old.assignmentLog||[]),...(old.assignment?[old.assignment]:[])].slice(-100)}:{}),...('mode'in body?{mode:body.mode,modeSince:old.mode!==body.mode?Date.now():old.modeSince||0}:{})}});return res.status(200).json({ok:true});
 }
 return res.status(403).json({error:'forbidden'});
 }catch(e){if(e.retryAfter){res.setHeader('Retry-After',String(e.retryAfter));return res.status(429).json({error:e.message})}if(e instanceof InvalidJsonBody)return res.status(400).json({error:e.message});console.error('family v3 failed',e?.name);return res.status(e.status||503).json({error:e.status?'request rejected':'storage unavailable'})}
}
