import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {isIP} from 'node:net';

const policies={register:[10,4],login:[60,12],recover:[25,8],redeemPair:[30,8],add:[40,15],import:[30,10],setupDevice:[40,15],createPair:[40,15],sync:[180,60],profile:[30,10]};
const digest=value=>createHash('sha256').update(value).digest('hex');
function clientIp(req){
 const address=String(req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'').split(',')[0].trim();
 return isIP(address)?address:'unknown';
}
function rejected(status,message){throw Object.assign(Error(message),{status})}
async function redis(path,body){
 const url=process.env.UPSTASH_REDIS_REST_URL,token=process.env.UPSTASH_REDIS_REST_TOKEN;
 if(!url&&!token&&process.env.VERCEL_ENV!=='production')return null;
 if(!url||!token)rejected(503,'Chưa cấu hình bộ bảo vệ truy cập.');
 const result=await fetch(new URL(path,url),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(3500)});
 if(!result.ok)rejected(503,'Bộ bảo vệ truy cập đang bận. Thử lại sau.');
 const data=await result.json();
 if(data.error||Array.isArray(data)&&data.some(entry=>entry.error))rejected(503,'Bộ bảo vệ truy cập đang bận. Thử lại sau.');
 return data;
}
export async function limitRequest(req,action,subject){
 const policy=policies[action];
 if(!Array.isArray(policy))return;
 const seconds=600,now=Math.floor(Date.now()/1000),slot=Math.floor(now/seconds);
 const ip=clientIp(req),prefix='hocky1:rate:'+action+':'+slot+':';
 const keys=[prefix+digest(ip),prefix+digest(ip+'|'+subject)];
 const results=await redis('/multi-exec',keys.flatMap(key=>[['INCR',key],['EXPIRE',key,seconds+5,'NX']]));
 if(results&&policy.some((max,i)=>Number(results[i*2]?.result)>max)){
  throw Object.assign(Error('Em đã thử nhiều lần. Vui lòng thử lại sau.'),{status:429,retryAfter:seconds-now%seconds});
 }
}

function signature(req,username,nonce,until,secret){
 return createHmac('sha256',secret).update(JSON.stringify([clientIp(req),username,nonce,until])).digest('hex');
}
export function registrationChallenge(req,username){
 const secret=process.env.ABUSE_CHALLENGE_SECRET;
 if(!secret){
  if(process.env.VERCEL_ENV==='production')rejected(503,'Chưa cấu hình bảo vệ đăng ký.');
  return {challenge:null};
 }
 const nonce=randomBytes(16).toString('hex'),until=Date.now()+120_000;
 return {challenge:{nonce,until,signature:signature(req,username,nonce,until,secret)}};
}
export async function verifyRegistration(req,username,proof){
 const secret=process.env.ABUSE_CHALLENGE_SECRET;
 if(!secret){
  if(process.env.VERCEL_ENV==='production')rejected(503,'Chưa cấu hình bảo vệ đăng ký.');
  return;
 }
 const {nonce,until,signature:tag,answer}=proof||{};
 if(typeof nonce!=='string'||!/^[a-f0-9]{32}$/.test(nonce)||typeof tag!=='string'||!/^[a-f0-9]{64}$/.test(tag)||
  !Number.isSafeInteger(until)||until<Date.now()||!Number.isSafeInteger(answer)||answer<0||
  !timingSafeEqual(Buffer.from(tag,'hex'),Buffer.from(signature(req,username,nonce,until,secret),'hex'))||
  !digest(nonce+':'+answer).startsWith('000')){
  rejected(400,'Xác minh đăng ký đã hết hạn hoặc chưa hợp lệ.');
 }
 const used=await redis('/',['SET','hocky1:proof:'+nonce,'1','EX',125,'NX']);
 if(used&&used.result!=='OK')rejected(400,'Xác minh này đã dùng. Thử lại.');
}
