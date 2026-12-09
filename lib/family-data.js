import {put,get,list,del,BlobPreconditionFailedError} from '@vercel/blob';
import {createHash} from 'node:crypto';
import bank from './grading-bank.js';
export function validExamIndex(sid,index){
 return typeof sid==='string'&&Number.isInteger(index)&&index>=0&&Object.hasOwn(bank,sid+'-'+index);
}
export const sha=s=>createHash('sha256').update(s).digest('hex');
const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const n=(x,f=0)=>typeof x==='number'&&Number.isFinite(x)?x:f;
const str=(x,len=120)=>typeof x==='string'?x.slice(0,len):'';
const safeInt=x=>Number.isSafeInteger(x)&&x>=0;
export async function load(path, forWrite=false){
 // Compression can change the response ETag. Use the stored representation for conditional writes.
 const r=await get(path,{access:'private',useCache:false,...(forWrite?{headers:{'accept-encoding':'identity'}}:{})});
 return r?.statusCode===200?{data:await new Response(r.stream).json(),etag:r.blob.etag}:null;
}
export async function mutate(path,fn){
 for(let i=0;i<6;i++){
  const old=await load(path,true),next=await fn(old?.data??null);
  if(next===undefined)return old?.data??null;
  const body=JSON.stringify(next);if(Buffer.byteLength(body)>3_500_000)throw Object.assign(Error('storage limit'),{status:413});
  if(old&&!old.etag)throw Error('Missing Blob ETag');
  try{await put(path,body,{access:'private',addRandomSuffix:false,allowOverwrite:!!old,...(old?{ifMatch:old.etag}:{}),contentType:'application/json',cacheControlMaxAge:0});return next}
  catch(e){
   const conflict=e instanceof BlobPreconditionFailedError||e?.name==='BlobAlreadyExistsError';
   // Some create-only collisions arrive as a generic Blob error. Verify the winning write.
   if(!conflict&&(old||!(await load(path,true))))throw e;
   if(i<5)await new Promise(r=>setTimeout(r,20*(i+1)+Math.random()*40));
  }
 }throw Object.assign(Error('concurrent update'),{status:409})
}
const norm=s=>String(s??'').normalize('NFC').toLowerCase().trim().replace(/[.!?]+$/g,'').replace(/\s+/g,' ');
export function integer(s){let v=String(s??'').trim();if(/^[+-]?\d+$/.test(v))return Number(v);if(/^[+-]?\d{1,3}(?:[ .]\d{3})+$/.test(v)&&!(/[ .]/.test(v)&&v.includes(' ')&&v.includes('.')))return Number(v.replace(/[ .]/g,''));if(/^[+-]?\d+[,.]0+$/.test(v))return Number(v.replace(',','.'));return NaN}
export function correct(q,a){if(!Object.hasOwn(q,'correct')||!String(a??'').trim())return false;if(q.kind==='mc')return a===q.correct;if(q.numeric){const x=integer(a),y=integer(q.correct);return Number.isSafeInteger(x)&&x===y}return norm(a)===norm(q.correct)}
function exam(r){if(!obj(r))return null;let sid=str(r.sid,10),index=r.index;if(!bank[sid+'-'+index]){let k=Object.keys(bank).find(k=>bank[k].name===r.name&&bank[k].title===r.title);if(!k)return null;[sid,index]=k.split('-');index=+index}if(!Number.isInteger(index))return null;return {sid,index,p:bank[sid+'-'+index]}}
function answers(a,p){if(!obj(a))return null;const out={};for(const [k,v] of Object.entries(a)){if(!Object.hasOwn(p.questions,k)||typeof v!=='string')continue;out[k]=v.slice(0,12000)}return out}
function base(x){return {sid:x.sid,index:x.index,name:x.p.name,title:x.p.title}}
export function historyRecord(r){let x=exam(r);if(!x)return null;let {p}=x,a=answers(r.answers,p),finished=safeInt(r.finished)?r.finished:0;let out={...base(x),finished,date:str(r.date,30),elapsed:Math.max(0,Math.min(n(r.elapsed),86400000)),limitMinutes:Math.max(0,Math.min(n(r.limitMinutes),90)),expired:r.expired===true,assignmentId:/^[a-f0-9]{32}$/.test(r.assignmentId||'')?r.assignmentId:null,max:p.auto};
 if(a){out.answers=a;out.score=Object.entries(p.questions).reduce((sum,[k,q])=>sum+(correct(q,a[k])?q.pts:0),0);out.verified=true}else{out.score=Math.max(0,Math.min(p.auto,n(r.score)));out.verified=false}
 return out}
export function key(r){return r.finished?r.sid+'-'+r.index+'-'+r.finished:'legacy-'+sha(JSON.stringify([r.sid,r.index,r.date,r.score,r.elapsed])).slice(0,24)}
function draft(r){let x=exam(r);if(!x||!safeInt(r.start)||!r.start)return null;let a=answers(r.answers,x.p);if(!a)return null;return {...base(x),answers:a,start:r.start,updated:Math.max(r.start,n(r.updated,r.start)),deadline:Math.max(0,n(r.deadline)),limitMinutes:Math.max(0,Math.min(90,n(r.limitMinutes))),assignmentId:/^[a-f0-9]{32}$/.test(r.assignmentId||'')?r.assignmentId:null,answered:Object.values(a).filter(v=>v.trim()).length,total:Object.keys(x.p.questions).length}}
const arr=x=>Array.isArray(x)?x:[];
function compact(r,count){return {count,score:r.score,max:r.max,finished:r.finished,date:r.date,elapsed:r.elapsed,expired:r.expired,verified:r.verified}}
function progress(history,drafts,old){let completed={};for(const [k,v] of Object.entries(obj(old?.completed)?old.completed:{})){if(bank[k]&&obj(v)&&safeInt(v.count)&&v.count>0){let p=bank[k];completed[k]={count:Math.min(v.count,10000),score:Math.max(0,Math.min(p.auto,n(v.score))),max:p.auto,finished:safeInt(v.finished)?v.finished:0,date:str(v.date,30),elapsed:n(v.elapsed),expired:v.expired===true,verified:false}}}
 const groups={};for(const r of history){let k=r.sid+'-'+r.index,g=groups[k]??={count:0,last:r};g.count++;if(r.finished>=g.last.finished)g.last=r}for(const [k,g] of Object.entries(groups)){let o=completed[k];if(!o||g.last.finished>=o.finished)completed[k]=compact(g.last,Math.max(o?.count||0,g.count));else o.count=Math.max(o.count,g.count)}
 let active={};for(const d of drafts){let k=d.sid+'-'+d.index;if(!active[k]||active[k].deadline<d.deadline)active[k]={answered:d.answered,total:d.total,deadline:d.deadline}}return {completed,drafts:active}}
export function merge(old,input,device='legacy',now=Date.now()){
 const by=new Map;for(const r of arr(old?.history)){let v=historyRecord(r);if(v)by.set(key(v),v)}
 for(const r of arr(input?.history)){let v=historyRecord(r);if(!v)continue;let k=key(v),existing=by.get(k);if(!existing||(!existing.verified&&v.verified))by.set(k,v)}
 let history=[...by.values()].sort((a,b)=>a.finished-b.finished);
 let slots={};if(obj(old?.devices)){for(const [k,v] of Object.entries(old.devices))if(/^(legacy|[a-f0-9]{32})$/.test(k)&&obj(v))slots[k]={updated:n(v.updated),drafts:arr(v.drafts).map(draft).filter(Boolean)}}else if(old)slots.legacy={updated:n(old.updated),drafts:arr(old.drafts).map(draft).filter(Boolean)};
 if(input&&Array.isArray(input.drafts)){let stamp=n(input.updated,now);if(!slots[device]||stamp>=slots[device].updated)slots[device]={updated:stamp,drafts:input.drafts.map(draft).filter(Boolean).slice(0,30)}}
 // Completed attempts suppress their exact draft, including drafts previously sent by older clients.
 const submitted=new Set(history.filter(r=>r.finished).map(r=>r.sid+'-'+r.index+'-'+(r.finished-r.elapsed)));
 const dedup=new Map;for(const v of Object.values(slots))for(const d of v.drafts){let k=d.sid+'-'+d.index+'-'+d.start;if(submitted.has(k)||history.some(r=>r.assignmentId&&r.assignmentId===d.assignmentId))continue;if(!dedup.has(k)||d.updated>dedup.get(k).updated)dedup.set(k,d)}
 let drafts=[...dedup.values()].sort((a,b)=>b.updated-a.updated);
 // Historical progress from older versions retained but explicitly unverified until full answers are recovered.
 let oldProgress={completed:{...(obj(old?.examProgress?.completed)?old.examProgress.completed:{}),...(obj(input?.examProgress?.completed)?input.examProgress.completed:{})}};
 return {version:1,history,drafts,devices:slots,examProgress:progress(history,drafts,oldProgress),updated:input?now:n(old?.updated,now)}
}
export function validInput(d){return obj(d)&&d.version===1&&Array.isArray(d.history)&&Array.isArray(d.drafts)&&d.history.length<=100&&d.drafts.length<=30&&Buffer.byteLength(JSON.stringify(d))<=500000&&d.history.every(r=>historyRecord(r)!==null)&&d.drafts.every(r=>draft(r)!==null)}
export function validMarks(attempt,marks){let m=typeof attempt==='string'&&attempt.match(/^(toan|viet|khoa|su|cong|anh)-(\d+)-(\d+)$/);let p=m&&bank[m[1]+'-'+m[2]];return !!(p&&obj(marks)&&Object.entries(marks).every(([k,v])=>Object.hasOwn(p.manual,k)&&typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=p.manual[k]))}

async function allBlobs(prefix){let cursor,paths=[];do{let page=await list({prefix,limit:1000,...(cursor?{cursor}:{})});paths.push(...page.blobs.map(b=>b.pathname));cursor=page.hasMore?page.cursor:undefined}while(cursor);return paths}
async function loadMany(paths){let results=[];for(let i=0;i<paths.length;i+=16){let batch=await Promise.all(paths.slice(i,i+16).map(load));results.push(...batch.map(v=>v?.data).filter(Boolean))}return results}
async function readLegacyJournal(base,dataPath){
 const [legacy,journalPaths,devicePaths]=await Promise.all([load(dataPath),allBlobs(base+'history-journal/'),allBlobs(base+'device-drafts/')]);
 const [journals,devices]=await Promise.all([loadMany(journalPaths),loadMany(devicePaths)]);
 let old=legacy?.data||{version:1,history:[],drafts:[],updated:0};
 let records=[...arr(old.history),...journals.flatMap(j=>arr(j.history))];
 let slots=obj(old.devices)?{...old.devices}:{legacy:{updated:n(old.updated),drafts:arr(old.drafts)}};
 let completed={...(old.examProgress?.completed||{})};
 for(const d of devices){if(!/^(legacy|[a-f0-9]{32})$/.test(d.device||''))continue;slots[d.device]={updated:n(d.updated),drafts:arr(d.drafts)};for(const [k,v] of Object.entries(d.examProgress?.completed||{}))if(!completed[k]||n(v.finished)>=n(completed[k].finished))completed[k]=v}
 let data=merge({...old,history:records,devices:slots,examProgress:{completed},updated:Math.max(n(old.updated),...journals.map(j=>n(j.updated)),...devices.map(d=>n(d.updated)))},null);
 return data;
}
const statePath=base=>base+'journal-state/v2.json';
const MAX_HISTORY=20,MAX_DRAFTS=8,MAX_DEVICES=16;

function compactJournal(data,assignments={}){
 const retained=Object.entries(data.devices).sort((a,b)=>b[1].updated-a[1].updated).slice(0,MAX_DEVICES);
 const recent=new Set(data.drafts.slice(0,MAX_DRAFTS).map(d=>d.sid+'-'+d.index+'-'+d.start));
 const devices=Object.fromEntries(retained.map(([device,slot])=>[device,{...slot,drafts:slot.drafts.filter(d=>recent.has(d.sid+'-'+d.index+'-'+d.start)).slice(0,MAX_DRAFTS)}]));
 return {...data,devices,history:data.history.slice(-MAX_HISTORY),drafts:data.drafts.slice(0,MAX_DRAFTS),
  examProgress:{...data.examProgress,drafts:Object.fromEntries(data.drafts.slice(0,MAX_DRAFTS).map(d=>[d.sid+'-'+d.index,{answered:d.answered,total:d.total,deadline:d.deadline}]))},assignments};
}

async function openJournal(base,dataPath){
 const path=statePath(base),existing=(await load(path))?.data;
 if(existing)return existing;
 const legacy=await readLegacyJournal(base,dataPath);
 const assignments={};
 for(const record of legacy.history){
  if(record.assignmentId&&!assignments[record.assignmentId])assignments[record.assignmentId]={key:key(record)};
 }
 return compactJournal(legacy,assignments);
}

export async function readJournal(base,dataPath){
 const path=statePath(base),stored=(await load(path))?.data;
 const source=stored||await openJournal(base,dataPath);
 const hasLegacy=source.updated||source.history.length||source.drafts.length||Object.keys(source.examProgress.completed).length;
 const data=!stored&&hasLegacy
  ? await mutate(path,old=>old?undefined:source)
  : source;
 const {assignments,...visible}=data;
 // This property is available to server code without expanding the existing JSON contract.
 Object.defineProperty(visible,'submittedAssignments',{value:assignments});
 return visible;
}

function mergeJournal(data,input,device,now){
 const merged=merge(data,input,device,now);
 const added=new Map();
 for(const raw of input.history){
  const record=historyRecord(raw);
  if(!record?.finished)continue;
  const exam=record.sid+'-'+record.index,previous=data.examProgress.completed[exam];
  if(record.finished<=(previous?.finished||0))continue;
  if(!added.has(exam))added.set(exam,new Set());
  added.get(exam).add(key(record));
 }
 for(const [exam,records] of added){
  const row=merged.examProgress.completed[exam];
  row.count=Math.max(row.count,(data.examProgress.completed[exam]?.count||0)+records.size);
 }
 return merged;
}

export async function saveAssigned(base,dataPath,record,allowed,receivedAt){
 const initial=await openJournal(base,dataPath),id=record.assignmentId;
 const fingerprint=sha(JSON.stringify(record));
 const state=await mutate(statePath(base),async old=>{
  const data=old||initial;
  if(data.assignments[id]||!await allowed())return;
  const merged=mergeJournal(data,{history:[record]},'legacy',receivedAt);
  return compactJournal(merged,{...data.assignments,[id]:{key:key(record),fingerprint}});
 });
 const previous=(state||initial).assignments[id];
 return previous?.fingerprint?previous.fingerprint===fingerprint:previous?.key===key(record);
}

export async function appendJournal(base,dataPath,input,device){
 const initial=await openJournal(base,dataPath);
 return mutate(statePath(base),old=>{
  const data=old||initial;
  const received={...input,updated:Date.now()};
  return compactJournal(mergeJournal(data,received,device),data.assignments);
 });
}

export async function deleteJournal(base,dataPath){
 const paths=[...(await allBlobs(base+'history-journal/')),...(await allBlobs(base+'device-drafts/'))];
 for(const path of [dataPath,statePath(base)])if(await load(path))paths.push(path);
 for(let i=0;i<paths.length;i+=100)await del(paths.slice(i,i+100));
}
