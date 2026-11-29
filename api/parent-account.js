import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { load, mutate, sha } from '../lib/family-data.js';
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
const publicChildren=a=>(a.children||[]).map(c=>({id:c.id,name:c.name,parentToken:c.parentToken,childToken:c.childToken}));
const auth=(a,t)=>a&&cred(t)&&(a.sessions||[]).some(s=>s.hash===sha(t)&&s.exp>Date.now());
const locked=a=>a?.lockUntil>Date.now();
function addSession(a,t){return {...a,failures:0,lockUntil:0,sessions:[...(a.sessions||[]).filter(s=>s.exp>Date.now()).slice(-7),{hash:sha(t),exp:Date.now()+SESSION_MS}]}}
function failLogin(a){const f=(a.failures||0)+1;return {...a,failures:f>=5?0:f,lockUntil:f>=5?Date.now()+15*60*1000:0}}
export default async function handler(req,res){
 res.setHeader('Cache-Control','private,no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST')return res.status(405).json({error:'method'});
 try{
 const b=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
 const u=user(b.username);if(!validUser(u))throw err(400,'Tên đăng nhập không hợp lệ (4–64 ký tự chữ/số, dấu . _ @ -).');
 const path='accounts/v1/'+sha(u)+'/account.json';
 const action=b.action,t=String(req.headers.authorization||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(action==='register'){
  if(!validPass(b.password))throw err(400,'Mật khẩu phải có 10–128 ký tự.');
  const salt=hex(),passwordHash=await digest(b.password,salt),session=hex(),recovery=hex();
  const a=await mutate(path,old=>{if(old)throw err(409,'Tên đăng nhập đã tồn tại.');return addSession({username:u,salt,passwordHash,recoveryHash:sha(recovery),children:[],sessions:[],created:Date.now()},session)});
  return res.status(200).json({username:u,session,expires:Date.now()+SESSION_MS,recovery,children:publicChildren(a)});
 }
 if(action==='login'||action==='recover'){
  if(!validPass(b.password))throw err(400,'Mật khẩu phải có 10–128 ký tự.');
  if(action==='recover'&&!cred(b.recovery))throw err(400,'Mã khôi phục không hợp lệ.');
  const existing=(await load(path))?.data;if(!existing){await digest(b.password,sha(u));throw err(401,'Tên đăng nhập hoặc thông tin xác thực không đúng.')}
  const session=hex(),newRecovery=action==='recover'?hex():null;
  const a=await mutate(path,async old=>{
   if(!old)throw err(401,'Tên đăng nhập hoặc thông tin xác thực không đúng.');
   if(locked(old))throw err(429,'Thử lại sau 15 phút.');
   const ok=action==='login'?await match(b.password,old.salt,old.passwordHash):sha(b.recovery)===old.recoveryHash;
   if(!ok)return failLogin(old);
   if(action==='recover'){const salt=hex();old={...old,salt,passwordHash:await digest(b.password,salt),recoveryHash:sha(newRecovery),sessions:[]}}
   return addSession(old,session);
  });
  if(!auth(a,session))throw err(401,'Tên đăng nhập hoặc thông tin xác thực không đúng.');
  return res.status(200).json({username:u,session,expires:Date.now()+SESSION_MS,...(newRecovery?{recovery:newRecovery}:{}),children:publicChildren(a)});
 }
 if(!cred(t))throw err(401,'Cần đăng nhập phụ huynh.');
 if(action==='logout'){await mutate(path,a=>auth(a,t)?{...a,sessions:a.sessions.filter(s=>s.hash!==sha(t))}:undefined);return res.status(200).json({ok:true})}
 if(action==='list'){const a=(await load(path))?.data;if(!auth(a,t))throw err(401,'Phiên đăng nhập đã hết hạn.');return res.status(200).json({username:u,children:publicChildren(a)})}
 if(action==='add'){
  const name=typeof b.name==='string'?b.name.trim().replace(/\s+/g,' '):'';
  if(!name||name.length>50)throw err(400,'Nhập tên học sinh (tối đa 50 ký tự).');
  const id=randomBytes(16).toString('hex'),parentToken=id+randomBytes(16).toString('hex'),childToken=id+randomBytes(16).toString('hex');
  const a=await mutate(path,async old=>{
   if(!auth(old,t))throw err(401,'Phiên đăng nhập đã hết hạn.');
   if((old.children||[]).length>=10)throw err(400,'Tối đa 10 học sinh mỗi tài khoản.');
   if(old.children.some(c=>c.name.normalize('NFC').toLowerCase()===name.normalize('NFC').toLowerCase()))throw err(409,'Tên học sinh đã tồn tại. Hãy dùng tên phân biệt.');
   await mutate('family/v3/'+sha(id)+'/profile.json',cfg=>{if(cfg&&cfg.parent!==sha(parentToken))throw err(409,'Xung đột hồ sơ.');return cfg||{name,parent:sha(parentToken),child:sha(childToken),assignment:null,account:sha(u)}});
   return {...old,children:[...old.children,{id,name,parentToken,childToken}]};
  });return res.status(200).json({username:u,children:publicChildren(a)});
 }
 if(action==='import'){
  const parentToken=b.parentToken;if(!cred(parentToken))throw err(400,'Mã hồ sơ cũ không hợp lệ.');
  const id=parentToken.slice(0,32),cfgPath='family/v3/'+sha(id)+'/profile.json',childToken=id+randomBytes(16).toString('hex');
  const a=await mutate(path,async old=>{
   if(!auth(old,t))throw err(401,'Phiên đăng nhập đã hết hạn.');
   if(old.children.some(c=>c.id===id))return old;
   if(old.children.length>=10)throw err(400,'Tối đa 10 học sinh mỗi tài khoản.');
   const p=(await load(cfgPath))?.data;if(!p||p.parent!==sha(parentToken)||p.account&&p.account!==sha(u))throw err(403,'Mã không đúng quyền phụ huynh hoặc hồ sơ đã thuộc tài khoản khác.');
   if(old.children.some(c=>c.name.normalize('NFC').toLowerCase()===p.name.normalize('NFC').toLowerCase()))throw err(409,'Tên học sinh đã tồn tại.');
   await mutate(cfgPath,cfg=>{if(!cfg||cfg.parent!==sha(parentToken)||cfg.account&&cfg.account!==sha(u))throw err(403,'Mã không đúng quyền phụ huynh.');return {...cfg,child:sha(childToken),account:sha(u)}});
   return {...old,children:[...old.children,{id,name:p.name,parentToken,childToken}]};
  });return res.status(200).json({username:u,children:publicChildren(a)});
 }
 throw err(400,'Yêu cầu không hợp lệ.');
 }catch(e){if(!e.status)console.error('account operation failed',e?.name);return res.status(e.status||503).json({error:e.status?e.message:'Không thể kết nối lưu trữ. Thử lại sau.'})}
}
