import {derivedParentToken,parentHash,legacyChildHash,migrateRoster} from '../lib/parent-credentials.js';
import {limitRequest,registrationChallenge,verifyRegistration} from '../lib/rate-limit.js';
import { randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import QRCode from 'qrcode';
import { promisify } from 'node:util';
import { load, mutate, sha } from '../lib/family-data.js';
import { readJsonBody, InvalidJsonBody } from '../lib/request-body.js';
import { publicOrigin } from '../lib/public-origin.js';
const derive=promisify(scrypt);
const hex=()=>randomBytes(32).toString('hex');
const cred=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const user=x=>typeof x==='string'?x.trim().toLowerCase():'';
const validUser=x=>/^[a-z0-9][a-z0-9_.@-]{3,63}$/.test(x);
const validPass=x=>typeof x==='string'&&x.length>=10&&x.length<=128;
const err=(status,msg)=>Object.assign(new Error(msg),{status});
const SESSION_MS=30*60*1000;
async function digest(p,s){return (await derive(p,s,64,{N:16384,r:8,p:1,maxmem:64*1024*1024})).toString('hex')}
async function match(p,s,h){if(typeof h!=='string'||!/^[a-f0-9]{128}$/.test(h))return false;return timingSafeEqual(Buffer.from(await digest(p,s),'hex'),Buffer.from(h,'hex'))}
const publicChildren=a=>(a.children||[]).map(c=>({id:c.id,name:c.name,parentToken:derivedParentToken(sha(a.username),c.id)||c.parentToken}));
const auth=(a,t)=>a&&cred(t)&&(a.sessions||[]).some(s=>s.hash===sha(t)&&s.exp>Date.now());
const locked=a=>a?.lockUntil>Date.now();
function addSession(a,t){return {...a,failures:0,lockUntil:0,sessions:[...(a.sessions||[]).filter(s=>s.exp>Date.now()).slice(-7),{hash:sha(t),exp:Date.now()+SESSION_MS}]}}
function failLogin(a){const f=(a.failures||0)+1;return {...a,failures:f>=5?0:f,lockUntil:f>=5?Date.now()+15*60*1000:0}}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST')return res.status(405).json({error:'method'});
 try{
 const b=readJsonBody(req.body)||{};
 const u=user(b.username);if(!validUser(u))throw err(400,'Tên đăng nhập không hợp lệ (4–64 ký tự chữ/số, dấu . _ @ -).');
 const path='accounts/v1/'+sha(u)+'/account.json';
 const action=b.action,t=String(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(action==='registrationChallenge'){await limitRequest(req,'register',u+':challenge');return res.status(200).json(registrationChallenge(req,u))}
 await limitRequest(req,action,u);
 if(action==='register'){
  await verifyRegistration(req,u,b.proof);
  if(!validPass(b.password))throw err(400,'Mật khẩu phải có 10–128 ký tự.');
  const salt=hex(),passwordHash=await digest(b.password,salt),session=hex(),recovery=hex();
  const a=await mutate(path,old=>{if(old)throw err(409,'Tên đăng nhập đã tồn tại.');return addSession({username:u,salt,passwordHash,recoveryHash:sha(recovery),children:[],sessions:[],created:Date.now()},session)});
  return res.status(200).json({username:u,session,expires:Date.now()+SESSION_MS,recovery,children:publicChildren(a)});
 }
 if(action==='login'||action==='recover'){
  if(!validPass(b.password))throw err(400,'Mật khẩu phải có 10–128 ký tự.');
  const recovering=action==='recover';
  if(recovering&&!cred(b.recovery))throw err(400,'Mã khôi phục không hợp lệ.');
  const session=hex(),newRecovery=recovering?hex():null;
  let checkedSalt,checkedHash,passwordOk,newCredentials;
  const a=await mutate(path,async old=>{
   if(!old){
    if(!recovering)await digest(b.password,sha(u));
    throw err(401,'Tên đăng nhập hoặc thông tin xác thực không đúng.');
   }
   if(recovering){
    if(sha(b.recovery)!==old.recoveryHash)throw err(401,'Tên đăng nhập hoặc thông tin xác thực không đúng.');
    if(!newCredentials){
     const salt=hex();
     newCredentials={salt,passwordHash:await digest(b.password,salt),recoveryHash:sha(newRecovery)};
    }
    return addSession({...migrateRoster(old),...newCredentials,sessions:[]},session);
   }
   if(locked(old))throw err(429,'Thử lại sau 15 phút.');
   if(checkedSalt!==old.salt||checkedHash!==old.passwordHash){
    checkedSalt=old.salt;
    checkedHash=old.passwordHash;
    passwordOk=await match(b.password,checkedSalt,checkedHash);
   }
   if(!passwordOk)return failLogin(old);
   return addSession(migrateRoster(old),session);
  });
  if(!auth(a,session))throw err(401,'Tên đăng nhập hoặc thông tin xác thực không đúng.');
  return res.status(200).json({username:u,session,expires:Date.now()+SESSION_MS,...(newRecovery?{recovery:newRecovery}:{}),children:publicChildren(a)});
 }

 if(action==='redeemPair'){
  const secret=typeof b.secret==='string'?b.secret:'',code=typeof b.code==='string'?b.code:'';
  if(!cred(secret)&&!/^\d{6}$/.test(code))throw err(400,'Mã kết nối không hợp lệ.');
  const deviceId=randomBytes(16).toString('hex');
  const label=String(b.label||'Thiết bị học sinh').trim().slice(0,50)||'Thiết bị học sinh';
  let roster=null;
  const a=await mutate(path,old=>{
   roster=null;
   if(!old||!old.pair||old.pair.expires<=Date.now()||old.pair.used)throw err(400,'Mã đã hết hạn, đã sử dụng hoặc không đúng.');
   if(!cred(secret)&&(old.pair.failures||0)>=5)throw err(429,'Đã thử sai quá nhiều lần. Nhờ phụ huynh tạo mã mới.');
   if(cred(secret)?sha(secret)!==old.pair.secretHash:sha(code)!==old.pair.codeHash)return {...old,pair:{...old.pair,failures:(old.pair.failures||0)+1}};
   const children=(old.children||[]).filter(c=>old.pair.ids.includes(c.id));if(!children.length)throw err(400,'Không còn hồ sơ học sinh được chọn.');
   const devices=(old.devices||[]).filter(d=>!d.revoked);if(devices.length>=12)throw err(409,'Đã đạt giới hạn 12 thiết bị. Nhờ phụ huynh thu hồi thiết bị cũ.');
   roster=children.map(c=>({id:c.id,name:c.name,childToken:c.id+randomBytes(16).toString('hex')}));
   return {...old,pair:{...old.pair,used:true},devices:[...devices,{id:deviceId,label,created:Date.now(),tokens:roster.map(c=>({id:c.id,hash:sha(c.childToken)}))}]};
  });
  if(!roster||!a?.devices?.some(d=>d.id===deviceId))throw err(400,'Mã kết nối không đúng.');
  return res.status(200).json({username:u,deviceId,children:roster});
 }
 if(!cred(t))throw err(401,'Cần đăng nhập phụ huynh.');
 if(action==='logout'){await mutate(path,a=>auth(a,t)?{...a,sessions:a.sessions.filter(s=>s.hash!==sha(t))}:undefined);return res.status(200).json({ok:true})}
 if(action==='list'){const a=(await load(path))?.data;if(!auth(a,t))throw err(401,'Phiên đăng nhập đã hết hạn.');return res.status(200).json({username:u,children:publicChildren(a)})}

 if(action==='createPair'){
  const origin=publicOrigin(req.headers);
  if(!origin)throw err(503,'Chưa cấu hình địa chỉ web để tạo mã QR.');
  const code=String(randomInt(0,1000000)).padStart(6,'0'),secret=hex(),expires=Date.now()+300000;
  const ids=Array.isArray(b.ids)?b.ids:[];
  await mutate(path,old=>{if(!auth(old,t))throw err(401,'Phiên đăng nhập đã hết hạn.');const selected=(old.children||[]).filter(c=>ids.includes(c.id)).map(c=>c.id);if(!selected.length)throw err(400,'Chọn ít nhất một học sinh.');return {...old,pair:{secretHash:sha(secret),codeHash:sha(code),expires,ids:selected,used:false,failures:0}}});
  const url=new URL('/#pair='+encodeURIComponent(u)+'.'+secret,origin).href;
  const qr=await QRCode.toDataURL(url,{width:280,margin:3,errorCorrectionLevel:'M'});
  return res.status(200).json({code,expires,qr,url,username:u});
 }

 if(action==='setupDevice'){
  const deviceId=randomBytes(16).toString('hex'),replaceId=String(b.replaceId||''),label=String(b.label||'Thiết bị đang dùng').trim().slice(0,50)||'Thiết bị đang dùng';let roster=null;
  const a=await mutate(path,old=>{roster=null;if(!auth(old,t))throw err(401,'Phiên đăng nhập đã hết hạn.');if(!old.children?.length)throw err(400,'Thêm ít nhất một học sinh trước khi thiết lập.');const devices=(old.devices||[]).filter(d=>!d.revoked&&d.id!==replaceId);if(devices.length>=12)throw err(409,'Đã đạt giới hạn 12 thiết bị. Hãy thu hồi thiết bị cũ.');roster=old.children.map(c=>({id:c.id,name:c.name,childToken:c.id+randomBytes(16).toString('hex')}));return {...old,devices:[...devices,{id:deviceId,label,created:Date.now(),tokens:roster.map(c=>({id:c.id,hash:sha(c.childToken)}))}]}});
  if(!roster||!a?.devices?.some(d=>d.id===deviceId))throw err(409,'Thiết lập chưa hoàn tất.');
  return res.status(200).json({username:u,deviceId,children:roster});
 }
 if(action==='devices'){
  const a=(await load(path))?.data;if(!auth(a,t))throw err(401,'Phiên đăng nhập đã hết hạn.');
  return res.status(200).json({devices:(a.devices||[]).filter(d=>!d.revoked).map(d=>({id:d.id,label:d.label,created:d.created,students:d.tokens.length})),legacyAccess:!a.legacyChildDisabled&&a.children.some(c=>legacyChildHash(c))});
 }
 if(action==='revokeLegacyDevices'){
  await mutate(path,old=>{
   if(!auth(old,t))throw err(401,'Phiên đăng nhập đã hết hạn.');
   if(!old.legacyChildDisabled)return {...old,legacyChildDisabled:true};
  });
  return res.status(200).json({ok:true});
 }
 if(action==='revokeDevice'){
  if(!/^[a-f0-9]{32}$/.test(b.id||''))throw err(400,'Thiết bị không hợp lệ.');
  await mutate(path,old=>{if(!auth(old,t))throw err(401,'Phiên đăng nhập đã hết hạn.');return {...old,devices:(old.devices||[]).filter(d=>d.id!==b.id)}});
  return res.status(200).json({ok:true});
 }
 if(action==='add'){
  const name=typeof b.name==='string'?b.name.trim().replace(/\s+/g,' '):'';
  if(!name||name.length>50)throw err(400,'Nhập tên học sinh (tối đa 50 ký tự).');
  const id=randomBytes(16).toString('hex'),parentToken=derivedParentToken(sha(u),id);
  if(!parentToken)throw err(503,'Chưa cấu hình khóa phụ huynh.');
  const a=await mutate(path,async old=>{
   if(!auth(old,t))throw err(401,'Phiên đăng nhập đã hết hạn.');
   if((old.children||[]).length>=10)throw err(400,'Tối đa 10 học sinh mỗi tài khoản.');
   if(old.children.some(c=>c.name.normalize('NFC').toLowerCase()===name.normalize('NFC').toLowerCase()))throw err(409,'Tên học sinh đã tồn tại. Hãy dùng tên phân biệt.');
   await mutate('family/v3/'+sha(id)+'/profile.json',cfg=>{
    if(!cfg)return {name,parent:sha(parentToken),assignment:null,account:sha(u)};
    if(cfg.parent!==sha(parentToken))throw err(409,'Xung đột hồ sơ.');
   });
   const migrated=migrateRoster(old);
   return {...migrated,children:[...migrated.children,{id,name,parentHash:sha(parentToken)}]};
  });return res.status(200).json({username:u,children:publicChildren(a)});
 }
 if(action==='import'){
  const parentToken=b.parentToken;if(!cred(parentToken))throw err(400,'Mã hồ sơ cũ không hợp lệ.');
  const id=parentToken.slice(0,32),cfgPath='family/v3/'+sha(id)+'/profile.json';
  const suppliedHash=sha(parentToken),accountId=sha(u);
  if(!derivedParentToken(accountId,id))throw err(503,'Chưa cấu hình khóa phụ huynh.');
  const checkAccount=(old,name)=>{
   if(!auth(old,t))throw err(401,'Phiên đăng nhập đã hết hạn.');
   const existing=old.children.find(c=>c.id===id);
   if(existing){
    if(parentHash(existing)!==suppliedHash&&derivedParentToken(accountId,id)!==parentToken)throw err(403,'Mã không đúng quyền phụ huynh.');
    return false;
   }
   if(old.children.length>=10)throw err(400,'Tối đa 10 học sinh mỗi tài khoản.');
   if(name&&old.children.some(c=>c.name.normalize('NFC').toLowerCase()===name.normalize('NFC').toLowerCase()))throw err(409,'Tên học sinh đã tồn tại.');
   return true;
  };
  const current=(await load(path))?.data;
  if(!checkAccount(current))return res.status(200).json({username:u,children:publicChildren(current)});
  const profile=await mutate(cfgPath,cfg=>{
   if(!cfg||cfg.parent!==suppliedHash||(cfg.account||cfg.importAccount)&&(cfg.account||cfg.importAccount)!==accountId)throw err(403,'Mã không đúng quyền phụ huynh hoặc hồ sơ đã thuộc tài khoản khác.');
   checkAccount(current,cfg.name);
   // The claim takes effect only after the roster contains the profile.
   if(!cfg.account&&!cfg.importAccount)return {...cfg,importAccount:accountId};
  });
  const a=await mutate(path,old=>{
   if(checkAccount(old,profile.name)){const migrated=migrateRoster(old);return {...migrated,children:[...migrated.children,{id,name:profile.name,parentHash:suppliedHash}]}}
  });
  return res.status(200).json({username:u,children:publicChildren(a)});
 }
 throw err(400,'Yêu cầu không hợp lệ.');
 }catch(e){if(e.retryAfter)res.setHeader('Retry-After',String(e.retryAfter));if(e instanceof InvalidJsonBody)return res.status(400).json({error:e.message});if(!e.status||e.message==='concurrent update')console.error('account operation failed',e?.name,e.status||503);return res.status(e.status||503).json({error:e.message==='concurrent update'?'Tài khoản đang được cập nhật. Vui lòng thử lại.':e.status?e.message:'Không thể kết nối lưu trữ. Thử lại sau.'})}
}
