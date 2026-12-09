
import AUDIO_FILES from '../assets/audio-files.json' with {type:'json'};
import {BANK,loadSubject} from './catalog.js';
const app=document.getElementById('app');const BASE_PREFIX='hocky1lop4-v1-';let PREFIX=BASE_PREFIX,activeStudent=null,guestMode=false,parentAccount=null,parentAccess='',parentMode=false,parentLockTimer=0,studyMode='unknown',openingExam=false;
let toastTimer=0;
function showToast(message){
 const toast=document.getElementById('appToast');
 clearTimeout(toastTimer);
 toast.textContent=message;
 toast.hidden=false;
 toastTimer=setTimeout(()=>{toast.hidden=true;toast.textContent=''},5500);
}

function askConfirmation(message,acceptLabel='Tiếp tục'){
 const dialog=document.getElementById('confirmDialog');
 if(dialog.open)return Promise.resolve(false);
 const opener=document.activeElement;
 document.getElementById('confirmText').textContent=message;
 document.getElementById('confirmAccept').textContent=acceptLabel;
 dialog.returnValue='cancel';
 return new Promise(resolve=>{
  dialog.addEventListener('close',()=>{
   const accepted=dialog.returnValue==='accept';
   if(opener?.isConnected)opener.focus({preventScroll:true});
   resolve(accepted);
  },{once:true});
  dialog.showModal();
 });
}

function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function read(k,fallback){if(k==='v3-parent')return parentAccess||fallback;try{return JSON.parse(localStorage.getItem(PREFIX+k))??fallback}catch{return fallback}}
function write(k,v){if(k==='v3-parent'){parentAccess=String(v||'');return true}try{localStorage.setItem(PREFIX+k,JSON.stringify(v));return true}catch{return false}}
const letters=['A','B','C','D'];let subject,exam,items=[],draft={},done=false,timer,sessionStart=0;
function stop(){clearInterval(timer);const audio=document.getElementById('examAudio');if(audio&&typeof audio.pause==='function')audio.pause();if(window.speechSynthesis)speechSynthesis.cancel()}

function deviceFamily(){try{const d=JSON.parse(localStorage.getItem(BASE_PREFIX+'student-roster'));return d&&Array.isArray(d.children)?{username:String(d.username||''),deviceId:String(d.deviceId||''),children:d.children.filter(c=>/^[a-f0-9]{32}$/.test(c.id||'')&&validCredential(c.childToken)&&c.childToken.slice(0,32)===c.id&&typeof c.name==='string').map(c=>({id:c.id,name:c.name,childToken:c.childToken}))}:{username:'',children:[]}}catch{return {username:'',children:[]}}}
function saveDeviceFamily(a,replace=false){const old=deviceFamily();if(old.username&&old.username!==a.username&&!replace)return false;try{localStorage.setItem(BASE_PREFIX+'student-roster',JSON.stringify({username:a.username,deviceId:a.deviceId||'',children:a.children.map(c=>({id:c.id,name:c.name,childToken:c.childToken}))}));return true}catch{return false}}
async function accountRequest(action,fields={},a=parentAccount){const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);try{const response=await fetch('/api/parent-account',{method:'POST',headers:{'Content-Type':'application/json',...(a?.session?{Authorization:'Bearer '+a.session}:{})},body:JSON.stringify({action,username:a?.username||fields.username,...fields}),cache:'no-store',signal:controller.signal});let data;try{data=await response.json()}catch{throw Error('Máy chủ chưa phản hồi đúng định dạng.')}if(!response.ok)throw Error(data.error||'Không thể kết nối.');return data}finally{clearTimeout(timeout)}}
function lockParent(){const dialog=document.getElementById('confirmDialog');if(dialog.open)dialog.close('cancel');const old=parentAccount;parentAccount=null;parentAccess='';parentMode=false;clearTimeout(parentLockTimer);stopFamilyPoll();leaveParent();if(old)accountRequest('logout',{},old).catch(()=>{});}
function armParentLock(){clearTimeout(parentLockTimer);if(parentAccount)parentLockTimer=setTimeout(()=>{lockParent();studentPicker('Phiên phụ huynh đã tự khóa.');},Math.max(0,parentAccount.expires-Date.now()));}
function accountAlive(){return parentAccount&&parentAccount.expires>Date.now()}
function home(){if(parentMode||parentAccount){lockParent();studentPicker();return}if(activeStudent||guestMode)learningHome();else studentPicker()}
function studentPicker(message=''){stop();leaveParent();stopFamilyPoll();parentMode=false;activeStudent=null;guestMode=false;studyMode='unknown';const d=deviceFamily();app.innerHTML='<section class="panel profile-hero"><span class="eyebrow">GÓC HỌC TẬP CỦA EM</span><h2>Hôm nay ai sẽ học?</h2><p>Chọn đúng tên của em để làm bài. Không cần mật khẩu.</p>'+(message?'<p class="muted" role="status">'+esc(message)+'</p>':'')+'<div class="student-grid">'+d.children.map((c,i)=>'<button class="student-card" data-student="'+esc(c.id)+'"><span class="student-avatar avatar-'+(i%4)+'" aria-hidden="true">'+esc(c.name.trim().split(/\s+/).at(-1).slice(0,1).toUpperCase())+'</span><strong>'+esc(c.name)+'</strong><small>Vào học →</small></button>').join('')+'</div>'+(!d.children.length?'<div class="empty-students"><b>Chưa có học sinh trên thiết bị này</b><p>Phụ huynh đăng nhập, thêm tên con. Sau đó các em chỉ cần chọn tên.</p></div>':'')+'<button id="joinDevice" class="primary">Kết nối bằng mã QR / mã số</button><button id="pickerParent">Phụ huynh đăng nhập / quản lý</button>'+(!d.children.length?'<details class="legacy-access"><summary>Bài làm cũ hoặc học không liên kết</summary><p>Giữ riêng lịch sử trên máy từ phiên bản trước. Không tự chuyển vào hồ sơ con.</p><button id="guestStudy">Mở bài làm trên thiết bị</button></details>':'')+'</section>';
 app.querySelectorAll('[data-student]').forEach(b=>b.onclick=()=>{const c=d.children.find(x=>x.id===b.dataset.student);if(c)chooseStudent(c)});
 document.getElementById('pickerParent').onclick=parentManage;document.getElementById('joinDevice').onclick=()=>pairStudentPage();const guest=document.getElementById('guestStudy');if(guest)guest.onclick=()=>chooseStudent(null);
 window.scrollTo(0,0);
}
function loadSavedSubjects(prefix){
 const saved=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(prefix+key))??fallback}catch{return fallback}};
 const history=saved('history',[]);
 const completed=saved('exam-index',{});
 return Promise.all(BANK.filter(s=>{
  const examPrefix=s.id+'-';
  return (Array.isArray(history)&&history.some(r=>r&&(r.sid===s.id||r.name===s.name)))||
   Object.keys(completed).some(key=>key.startsWith(examPrefix))||
   [...s.exams.keys()].some(i=>saved(examPrefix+i,null)!==null);
 }).map(s=>loadSubject(s.id)));
}
function loadProgressSubjects(data){
 const records=[...(data?.history||[]),...(data?.drafts||[])];
 const completed=Object.keys(data?.examProgress?.completed||{});
 return Promise.all(BANK.filter(s=>records.some(r=>r&&(r.sid===s.id||r.name===s.name))||completed.some(key=>key.startsWith(s.id+'-'))).map(s=>loadSubject(s.id)));
}
let pendingStudent=0;
async function chooseStudent(c){
 const order=++pendingStudent,page=app.firstElementChild;
 try{await loadSavedSubjects(c?BASE_PREFIX+'student-'+c.id+'-':BASE_PREFIX)}
 catch{showToast('Chưa tải được bài đã lưu. Thử lại sau.');return}
 if(order!==pendingStudent||page!==app.firstElementChild)return;
 if(sendBusy||syncBusy){showToast('Bài làm đang đồng bộ. Vui lòng thử lại sau khi hoàn tất.');return}stop();stopFamilyPoll();leaveParent();clearTimeout(sendTimer);clearTimeout(syncTimer);lastSent=0;lastSync=0;sendFailures=0;sendAgain=false;syncPending=false;subject=undefined;exam=undefined;items=[];draft={};done=true;activeAssignment=null;
 activeStudent=c?{id:c.id,name:c.name}:null;guestMode=!c;studyMode=c?'unknown':'free';PREFIX=c?BASE_PREFIX+'student-'+c.id+'-':BASE_PREFIX;if(c){if(!write('v3-child',c.childToken)){showToast('Thiết bị không lưu được hồ sơ.');activeStudent=null;guestMode=false;PREFIX=BASE_PREFIX;studentPicker();return}write('last-family-scope',c.id)}learningHome();window.scrollTo(0,0)}

function pairStudentPage(initial=null){
 stop();stopFamilyPoll();leaveParent();const old=deviceFamily();
 app.innerHTML='<button id="pairBack">← Chọn học sinh</button><section class="panel account-panel"><span class="eyebrow">KẾT NỐI THIẾT BỊ</span><h2>Kết nối với phụ huynh</h2><p>Quét mã QR bằng camera điện thoại hoặc nhập tên đăng nhập của phụ huynh và mã 6 số. Không cần mật khẩu.</p><form id="deviceJoinForm"><label for="pairUsername">Tên đăng nhập phụ huynh</label><input id="pairUsername" required maxlength="64" autocapitalize="none" autocomplete="off" value="'+esc(initial?.username||'')+'"><label for="pairNumber">Mã 6 số</label><input id="pairNumber" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" '+(initial?'':'required')+' placeholder="000000"><label for="pairLabel">Tên thiết bị (tùy chọn)</label><input id="pairLabel" maxlength="50" placeholder="Ví dụ: Máy tính bảng của con"><button class="primary" type="submit" id="joinConfirm">'+(initial?'Xác nhận kết nối QR':'Kết nối')+'</button></form><p id="deviceJoinStatus" role="status" aria-live="polite">'+(initial?'Đã nhận mã QR. Bấm xác nhận kết nối.':'Mã có hiệu lực 5 phút và chỉ dùng một lần.')+'</p></section>';
 const form=document.getElementById('deviceJoinForm'),status=document.getElementById('deviceJoinStatus'),btn=document.getElementById('joinConfirm');
 document.getElementById('pairBack').onclick=()=>studentPicker();let busy=false;
 form.onsubmit=async ev=>{ev.preventDefault();if(busy)return;const username=document.getElementById('pairUsername').value.trim().toLowerCase(),code=document.getElementById('pairNumber').value.trim(),label=document.getElementById('pairLabel').value.trim();if(old.children.length&&!await askConfirmation('Thay danh sách học sinh trên thiết bị bằng danh sách được phụ huynh cấp? Bài làm cũ không bị xóa.'))return;busy=true;btn.disabled=true;status.textContent='Đang kết nối…';try{const data=await accountRequest('redeemPair',{username,label,...(initial&&initial.username===username&&!code?{secret:initial.secret}:{code})},null);if(document.getElementById('deviceJoinForm')!==form)return;if(!saveDeviceFamily(data,true))throw Error('Không lưu được thiết bị. Nhờ phụ huynh tạo mã mới.');studentPicker('Kết nối thành công! Chọn tên của em để học.')}catch(e){status.textContent=e.message}finally{busy=false;btn.disabled=false}};
 window.scrollTo(0,0);
}
function pairingPanel(a){
 const area=document.getElementById('pairingArea'),status=document.getElementById('accountStatus');if(!area)return;
 area.innerHTML='<h3>Kết nối máy của con</h3><p>Chọn những học sinh được phép dùng thiết bị mới.</p><div class="pair-choices">'+a.children.map(c=>'<label class="pair-check"><input type="checkbox" data-pair-id="'+esc(c.id)+'" checked> '+esc(c.name)+'</label>').join('')+'</div><button id="createQR" class="primary" '+(!a.children.length?'disabled':'')+'>Tạo mã QR & mã 6 số</button><div id="qrResult" aria-live="polite"></div><h4>Thiết bị đã kết nối bằng QR / mã số</h4><button id="refreshDevices">Làm mới danh sách</button><div id="deviceList"></div>';
 const qr=document.getElementById('qrResult'),btn=document.getElementById('createQR'),list=document.getElementById('deviceList');
 const samePage=()=>parentAccount===a&&accountAlive()&&document.getElementById('pairingArea')===area;
 btn.onclick=async()=>{if(!samePage())return;const ids=[...area.querySelectorAll('[data-pair-id]:checked')].map(e=>e.dataset.pairId);if(!ids.length){qr.textContent='Chọn ít nhất một học sinh.';return}btn.disabled=true;qr.textContent='Đang tạo mã…';try{const p=await accountRequest('createPair',{ids},a);if(!samePage())return;qr.innerHTML='<div class="qr-card"><img width="220" height="220" alt="Mã QR kết nối thiết bị học sinh" src="'+esc(p.qr)+'"><b class="pair-number">'+esc(p.code)+'</b><p>Tên đăng nhập: <strong>'+esc(p.username)+'</strong></p><p>Mã dùng một lần · Hết hạn '+esc(dateText(p.expires))+'</p><p>Quét QR bằng camera điện thoại của con, hoặc nhập tên đăng nhập và mã số.</p><button id="copyPairLink">Sao chép liên kết kết nối</button></div>';document.getElementById('copyPairLink').onclick=async()=>{try{await navigator.clipboard.writeText(p.url);status.textContent='Đã sao chép liên kết.'}catch{status.textContent='Không sao chép được. Dùng QR hoặc mã số.'}}}catch(e){qr.textContent=e.message}finally{btn.disabled=false}};
 const refresh=async()=>{try{const d=await accountRequest('devices',{},a);if(!samePage())return;list.innerHTML=d.devices.length?d.devices.map(x=>'<div class="device-row"><div><b>'+esc(x.label)+'</b><small>'+esc(dateText(x.created))+' · '+x.students+' học sinh</small></div><button data-revoke="'+esc(x.id)+'">Thu hồi</button></div>').join(''):'<p class="muted">Chưa có thiết bị kết nối bằng mã.</p>';if(d.legacyAccess){list.insertAdjacentHTML('beforeend','<div class="device-row"><div><b>Thiết bị dùng mã cũ</b><small>Các thiết bị này dùng chung mã học sinh.</small></div><button id="revokeLegacyDevices">Thu hồi mã cũ</button></div>');const legacy=list.querySelector('#revokeLegacyDevices');legacy.onclick=async()=>{if(!samePage()||!await askConfirmation('Thu hồi mã cũ trên tất cả thiết bị dùng chung mã này? Dùng mã QR hoặc mã số để kết nối lại.'))return;legacy.disabled=true;try{await accountRequest('revokeLegacyDevices',{},a);refresh()}catch(e){status.textContent=e.message;legacy.disabled=false}}}list.querySelectorAll('[data-revoke]').forEach(b=>b.onclick=async()=>{if(!samePage()||!await askConfirmation('Thu hồi quyền đồng bộ và làm bài của thiết bị này?'))return;b.disabled=true;try{await accountRequest('revokeDevice',{id:b.dataset.revoke},a);refresh()}catch(e){status.textContent=e.message;b.disabled=false}})}catch(e){list.textContent=e.message}};
 document.getElementById('refreshDevices').onclick=refresh;refresh();
}
function applyStudyMode(mode){studyMode=mode==='assigned'?'assigned':mode==='free'?'free':'unknown';const free=document.getElementById('freePractice'),msg=document.getElementById('modeNotice');if(free)free.hidden=studyMode!=='free';if(msg)msg.textContent=studyMode==='assigned'?'Em chỉ làm bài được giao.':studyMode==='free'?'':'Đang tải bài của em…';}

function parentManage(){stop();stopFamilyPoll();leaveParent();parentMode=true;if(!accountAlive()){if(parentAccount)lockParent();parentMode=true;parentLogin();return}parentAccess='';parentAccountPage()}
async function solveRegistration(username){
 const {challenge}=await accountRequest('registrationChallenge',{username},null);
 if(!challenge)return null;
 const {nonce,until}=challenge,encoder=new TextEncoder();
 for(let base=0;Date.now()<until;base+=32){
  const solved=await Promise.all([...Array(32).keys()].map(async i=>{
   const answer=base+i,bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(nonce+':'+answer)));
   return bytes[0]===0&&bytes[1]<16?answer:null;
  }));
  const answer=solved.find(value=>value!==null);
  if(answer!==undefined)return {...challenge,answer};
 }
 throw Error('Xác minh đăng ký đã hết hạn. Hãy thử lại.');
}
function parentLogin(){parentMode=true;app.innerHTML='<button id="loginBack">← Chọn học sinh</button><section class="panel account-panel"><span class="eyebrow">KHU VỰC PHỤ HUYNH</span><h2>Đăng nhập phụ huynh</h2><p>Chỉ phụ huynh cần tài khoản. Học sinh chọn tên đã đăng ký để học.</p><form id="parentLoginForm"><label for="parentUsername">Tên đăng nhập</label><input id="parentUsername" required autocomplete="username" maxlength="64" placeholder="Ví dụ: phuhuynh01"><label for="parentPassword">Mật khẩu</label><input id="parentPassword" required type="password" autocomplete="current-password" minlength="10" maxlength="128" placeholder="Ít nhất 10 ký tự"><div class="bar"><button type="submit" id="loginSubmit" class="primary">Đăng nhập</button><button type="button" id="registerSubmit">Tạo tài khoản mới</button></div></form><details><summary>Quên mật khẩu?</summary><p>Dùng mã khôi phục được cấp lúc tạo tài khoản. Nhập tên đăng nhập và mật khẩu mới ở trên.</p><label for="parentRecovery">Mã khôi phục (64 ký tự)</label><input id="parentRecovery" type="password" maxlength="64" autocomplete="off"><button id="recoverSubmit">Đặt lại mật khẩu</button></details><p id="parentAuthStatus" role="status" aria-live="polite"></p></section>';
 const form=document.getElementById('parentLoginForm'),status=document.getElementById('parentAuthStatus'),buttons=[...form.querySelectorAll('button'),document.getElementById('recoverSubmit')];let busy=false;
 document.getElementById('loginBack').onclick=()=>{lockParent();studentPicker()};
 async function submit(action){if(busy||!form.reportValidity())return;const username=document.getElementById('parentUsername').value.trim(),password=document.getElementById('parentPassword').value;let fields={username,password};if(action==='register'&&!await askConfirmation('Tạo tài khoản phụ huynh mới với tên đăng nhập này?'))return;if(action==='recover'){fields.recovery=document.getElementById('parentRecovery').value.trim().toLowerCase();if(!await askConfirmation('Đặt lại mật khẩu và mã khôi phục?'))return}busy=true;buttons.forEach(b=>b.disabled=true);status.textContent='Đang xác thực…';
 try{if(action==='register')fields.proof=await solveRegistration(fields.username);const a=await accountRequest(action,fields,null);if(document.getElementById('parentLoginForm')!==form){if(a.session)accountRequest('logout',{},a).catch(()=>{});return}parentAccount={username:a.username,session:a.session,expires:a.expires,children:a.children||[],recovery:a.recovery||''};parentMode=true;armParentLock();parentAccountPage(a.recovery||'')}catch(e){status.textContent=e.message}finally{busy=false;buttons.forEach(b=>b.disabled=false);let pw=document.getElementById('parentPassword');if(pw)pw.value='';}}
 form.onsubmit=e=>{e.preventDefault();submit('login')};document.getElementById('registerSubmit').onclick=()=>submit('register');document.getElementById('recoverSubmit').onclick=()=>submit('recover');window.scrollTo(0,0);
}
function parentAccountPage(recovery=parentAccount?.recovery||''){if(!accountAlive()){lockParent();parentManage();return}parentMode=true;parentAccess='';stopFamilyPoll();const a=parentAccount,device=deviceFamily(),same=device.username===a.username;app.innerHTML='<section class="panel account-panel"><div class="bar account-head"><div><span class="eyebrow">TÀI KHOẢN PHỤ HUYNH</span><h2>Quản lý các con</h2><p class="muted">'+esc(a.username)+'</p></div><button id="parentLogout">Khóa / về học sinh</button></div>'+(recovery?'<div class="recovery-note"><b>Lưu mã khôi phục ngay</b><p>Mã chỉ hiển thị lúc cấp. Giữ kín để đặt lại mật khẩu.</p><input id="recoveryValue" readonly value="'+esc(recovery)+'"><button id="copyRecovery">Sao chép mã</button></div>':'')+'<h3>Danh sách học sinh</h3><div class="student-grid">'+a.children.map((c,i)=>'<button class="student-card" data-manage-student="'+esc(c.id)+'"><span class="student-avatar avatar-'+i%4+'" aria-hidden="true">'+esc(c.name.split(/\s+/).at(-1).slice(0,1).toUpperCase())+'</span><strong>'+esc(c.name)+'</strong><small>Xem kết quả & giao bài →</small></button>').join('')+'</div><label for="newStudentName">Thêm tên học sinh</label><input id="newStudentName" maxlength="50" placeholder="Tên hoặc biệt danh của con"><button id="addStudent" class="primary">+ Thêm học sinh</button><div class="panel device-setup"><h3>Thiết bị học sinh</h3><p>'+(same?'Thiết bị này đã được thiết lập để các con chọn tên.':'Đăng ký danh sách các con trên thiết bị này để học không cần đăng nhập.')+'</p><button id="setupDevice">'+(same?'Cập nhật danh sách trên thiết bị':'Thiết lập thiết bị này')+'</button></div><div class="panel device-setup" id="pairingArea"></div><details><summary>Nhập hồ sơ ghép nối từ phiên bản cũ</summary><p>Chỉ dùng mã khôi phục phụ huynh 64 ký tự. Hãy đồng bộ bài cũ trên thiết bị con trước khi nhập. Mã mời học sinh cũ sẽ mất hiệu lực; kết quả đã lưu trên máy chủ được giữ nguyên.</p><label for="oldParentCode">Mã phụ huynh cũ</label><input type="password" id="oldParentCode" maxlength="64" autocomplete="off"><button id="importProfile">Nhập hồ sơ cũ</button></details><p id="accountStatus" role="status" aria-live="polite"></p></section>';
 const status=document.getElementById('accountStatus');pairingPanel(a);document.getElementById('parentLogout').onclick=()=>{lockParent();studentPicker('Đã khóa khu vực phụ huynh.')};
 const copy=document.getElementById('copyRecovery');if(copy)copy.onclick=async()=>{try{await navigator.clipboard.writeText(recovery);status.textContent='Đã sao chép mã. Hãy lưu ở nơi an toàn.'}catch{document.getElementById('recoveryValue').select()}};
 document.getElementById('setupDevice').onclick=async()=>{if(!same&&device.username&&!await askConfirmation('Thay danh sách học sinh của gia đình cũ trên thiết bị này? Dữ liệu bài làm cũ vẫn được giữ.'))return;const btn=document.getElementById('setupDevice');btn.disabled=true;try{const d=await accountRequest('setupDevice',{replaceId:same?device.deviceId:'',label:'Thiết bị đang dùng'},a);if(parentAccount!==a||document.getElementById('setupDevice')!==btn)return;if(!saveDeviceFamily(d,true))throw Error('Không thể lưu danh sách trên thiết bị.');status.textContent='Đã thiết lập thiết bị. Bấm Khóa / về học sinh để chọn tên.';}catch(e){status.textContent=e.message}finally{btn.disabled=false}};
 app.querySelectorAll('[data-manage-student]').forEach(b=>b.onclick=()=>{const c=a.children.find(x=>x.id===b.dataset.manageStudent);if(c&&accountAlive()){parentAccess=c.parentToken;parentChildManage()}});
 let busy=false;async function change(action,fields){if(busy||!accountAlive())return;busy=true;status.textContent='Đang cập nhật…';const add=document.getElementById('addStudent'),imp=document.getElementById('importProfile');add.disabled=imp.disabled=true;try{const d=await accountRequest(action,fields,a);if(parentAccount!==a||document.getElementById('accountStatus')!==status)return;a.children=d.children;parentAccountPage()}catch(e){status.textContent=e.message}finally{busy=false;add.disabled=imp.disabled=false}}
 document.getElementById('addStudent').onclick=()=>{const name=document.getElementById('newStudentName').value.trim();if(!name){status.textContent='Vui lòng nhập tên con.';return}change('add',{name})};
 document.getElementById('importProfile').onclick=async()=>{const parentToken=document.getElementById('oldParentCode').value.trim().toLowerCase();if(!validCredential(parentToken)){status.textContent='Mã phải có 64 ký tự.';return}if(await askConfirmation('Nhập hồ sơ cũ và thu hồi mã mời học sinh trước đây?'))change('import',{parentToken})};
 window.scrollTo(0,0);
}

function learningHome(){
 stop();leaveParent();stopFamilyPoll();sweepExpired();
 const progress=statusData();
 const completed=BANK.reduce((n,s)=>n+subjectProgress(s,progress,courseExamEntries(s)).done,0);
 const total=BANK.reduce((n,s)=>n+courseExamEntries(s).length,0);
 const subjects=BANK.map(s=>{
  const p=subjectProgress(s,progress,courseExamEntries(s));
  return '<button class="subject" data-sub="'+esc(s.id)+'"><span class="emoji" aria-hidden="true">'+esc(s.icon)+'</span><span class="subject-name">'+esc(s.name)+'</span><small>'+esc(p.done)+'/'+esc(p.n)+' đề đã nộp</small></button>';
 }).join('');
 app.innerHTML='<section class="student-greeting"><div><h2>Chào '+esc(activeStudent?.name||'em')+'!</h2><p>Em đã nộp '+esc(completed)+'/'+esc(total)+' đề.</p></div><button id="changeStudent">Đổi học sinh</button></section><section class="panel" id="assignmentPanel"><h3>Bài được giao</h3><p>Chưa có bài được giao.</p></section><p id="modeNotice" class="muted" role="status"></p><section id="freePractice"><h2 id="subjectHeading">Chọn môn học</h2><div class="grid">'+subjects+'</div></section><section class="panel"><h3>Tiến độ của em</h3><div id="history">'+historyMarkup(read('history',[]))+'</div></section>';
 applyStudyMode(studyMode);
 for(const button of app.querySelectorAll('[data-sub]'))button.onclick=()=>list(button.dataset.sub);
 document.getElementById('changeStudent').onclick=()=>studentPicker();
 showAssignment();
 if(validCredential(read('v3-child','')))queueFamily(true);
}

function studentTools(){
 if(!activeStudent&&!guestMode)return;
 stop();leaveParent();stopFamilyPoll();
 const sync=validCredential(read('v3-child',''))||validCode(localCode());
 app.innerHTML='<button id="studentToolsBack">← Trang học</button><section class="panel"><h2>Tùy chọn học tập</h2>'+(guestMode?'<button id="childLink">Liên kết học sinh cũ</button> <button id="oldPair">Chia sẻ qua mã cũ</button> <button id="reset">Xóa lịch sử trên máy</button>':'<p class="muted">Đổi người học ở trang học.</p>')+'</section>'+(sync?syncStatusMarkup():'');
 document.getElementById('studentToolsBack').onclick=home;
 const legacy=document.getElementById('childLink');
 if(legacy)legacy.onclick=childLink;
 const oldPair=document.getElementById('oldPair');if(oldPair)oldPair.onclick=childPair;
 const reset=document.getElementById('reset');
 if(reset)reset.onclick=async()=>{
  if(await askConfirmation('Xóa toàn bộ lịch sử làm bài trên máy này?','Xóa lịch sử')){
   write('history',[]);write('exam-index',{});home();
  }
 };
 bindSyncButton();
 window.scrollTo(0,0);
}

function displayExamTitle(s,i){
 const e=s?.exams[i],title=e?.title||'';
 if(title==='Đề gốc')return 'Đề gốc';
 if(!e?.displayNumber&&!/^Đề (luyện tập|mở rộng)\s+\d+$/i.test(title))return title;
 const number=e.displayNumber??(i+(s.exams[0].title==='Đề gốc'?0:1));
 return 'Ôn tập học kỳ I · Bài '+String(number).padStart(2,'0')+(e.archived?' (bản trước)':'');
}
function courseExamEntries(s){
 return [...s.exams.entries()].filter(([,exam])=>!exam.archived);
}
function examOptions(s){
 const option=([i])=>'<option value="'+esc(i)+'">'+esc(displayExamTitle(s,i))+'</option>';
 const archived=[...s.exams.entries()].filter(([,exam])=>exam.archived);
 return courseExamEntries(s).map(option).join('')+(archived.length?'<optgroup label="Đề phiên bản trước">'+archived.map(option).join('')+'</optgroup>':'');
}
function recordTitle(r){const x=examOf(r);return x?displayExamTitle(x.s,x.i):r.title}
function sourceSchoolName(n){return /^(TH & THCS|Trường)/.test(n)?n:'Trường Tiểu học '+n}
function schoolCatalogue(sub){
 const direct=sub.sources.filter(x=>!/thư viện|2023–2026/i.test(x[0]+' '+x[1]));
 const libraries=sub.sources.filter(x=>!direct.includes(x));
 const years=[...new Set(direct.map(x=>x[1]))].sort().reverse();
 return '<details class="panel school-catalogue" open><summary>Đề thi các trường</summary><p class="muted">Mở đề trên trang nguồn.</p><label for="schoolYear">Năm học</label><select id="schoolYear"><option value="all">Tất cả năm học</option>'+years.map(y=>'<option value="'+esc(y)+'">'+esc(y)+'</option>').join('')+'</select><div class="source-grid" id="schoolSources">'+direct.slice().sort((a,b)=>b[1].localeCompare(a[1])||Number(!a[2].includes('.edu.vn'))-Number(!b[2].includes('.edu.vn'))||a[0].localeCompare(b[0],'vi')).map(x=>'<article class="source-card" data-school-year="'+esc(x[1])+'"><div class="source-card-meta"><span>'+esc(x[1])+'</span><small>'+ (x[2].includes('.edu.vn')?'Trang trường':'Nguồn đăng lại')+'</small></div><strong>'+esc(sourceSchoolName(x[0]))+'</strong><p>'+'Kiểm tra cuối học kỳ I · '+esc(sub.name)+(x[3]?' · '+esc(x[3]):'')+'</p><a class="source-open" href="'+esc(x[2])+'" target="_blank" rel="noopener noreferrer">Xem đề tại nguồn ↗</a></article>').join('')+'</div><button id="allSchoolSources" type="button" aria-controls="schoolSources" aria-expanded="false" hidden>Xem tất cả</button>'+(libraries.length?'<details class="source-libraries"><summary>Thư viện tài liệu của trường</summary>'+libraries.map(x=>'<p><a href="'+esc(x[2])+'" target="_blank" rel="noopener noreferrer">'+esc(x[0])+' · '+esc(x[1])+'</a></p>').join('')+'</details>':'')+'</details>';
}
function bindSchoolCatalogue(){
 const year=document.getElementById('schoolYear'),toggle=document.getElementById('allSchoolSources');
 const cards=[...app.querySelectorAll('[data-school-year]')];
 const previewSize=4;
 let expanded=false;
 function update(){
  let matched=0;
  for(const card of cards){
   const matches=year.value==='all'||card.dataset.schoolYear===year.value;
   card.hidden=!matches||(!expanded&&matched>=previewSize);
   if(matches)matched++;
  }
  toggle.hidden=matched<=previewSize;
  toggle.setAttribute('aria-expanded',String(expanded));
  toggle.textContent=expanded?'Thu gọn':'Xem tất cả';
 }
 year.onchange=()=>{expanded=false;update()};
 toggle.onclick=()=>{expanded=!expanded;update()};
 update();
}

async function list(id){
 const page=app.firstElementChild;
 try{await loadSubject(id)}catch{showToast('Chưa tải được đề môn này. Thử lại sau.');return}
 if(page!==app.firstElementChild)return;
 if(activeStudent&&studyMode!=='free'){learningHome();return}
 stop();stopFamilyPoll();sweepExpired();
 subject=BANK.find(s=>s.id===id);
 const progress=statusData(),minutes=validMin(read('minutes-'+id,DEFAULT_MIN[id]),DEFAULT_MIN[id]);
 const groups=new Map(),archived=[];
 for(const [i,exam] of subject.exams.entries()){
  const group=exam.title==='Đề gốc'?'Đề gốc':exam.displayNumber?'Đề luyện thêm':'Đề luyện tập';
  const state=examState(progress,subject,i);
  const title=displayExamTitle(subject,i).replace('Ôn tập học kỳ I · ','');
  const limit=state.d?validMin(read(examKey(subject,i),null)?.limitMinutes,minutes):minutes;
  const questions=make(subject,exam).filter(q=>q.kind!=='info').length;
  const card='<button class="exam-card" data-exam="'+esc(i)+'" data-state="'+esc(state.state)+'" data-completed="'+(state.c?'yes':'no')+'"><strong>'+esc(title)+'</strong><span class="exam-meta">'+esc(questions)+' câu · <span'+(state.d?'':' data-new-duration')+'>'+esc(limit)+'</span> phút</span><span class="exam-state">'+statusLine(state)+'</span></button>';
  if(exam.archived){archived.push(card);continue}
  if(!groups.has(group))groups.set(group,[]);
  groups.get(group).push(card);
 }
 app.innerHTML='<button id="home">← Các môn học</button><h2>'+esc(subject.icon)+' '+esc(subject.name)+'</h2><section class="panel practice-catalogue"><h3>Ôn tập trực tuyến</h3><button id="nextExam" class="primary">Làm đề tiếp theo</button><div class="exam-controls"><div><label for="examMinutes">Thời gian đề mới</label><select id="examMinutes">'+timeOptions(minutes)+'</select></div><div><label for="statusFilter">Lọc đề</label><select id="statusFilter"><option value="all">Tất cả</option><option value="new">Chưa làm</option><option value="doing">Đang làm</option><option value="done">Đã nộp</option></select></div></div><p id="filterCount" class="muted" role="status"></p>'+[...groups].map(([title,cards])=>'<section class="exam-group"><h4>'+esc(title)+'</h4><div class="exam-grid">'+cards.join('')+'</div></section>').join('')+(archived.length?'<details class="exam-group" id="archiveExams"><summary>Đề phiên bản trước</summary><div class="exam-grid">'+archived.join('')+'</div></details>':'')+'</section>'+schoolCatalogue(subject);
 bindSchoolCatalogue();
 document.getElementById('home').onclick=home;
 document.getElementById('examMinutes').onchange=e=>{
  const value=+e.target.value;
  write('minutes-'+id,value);
  app.querySelectorAll('[data-new-duration]').forEach(el=>el.textContent=value);
 };
 const filter=document.getElementById('statusFilter'),next=document.getElementById('nextExam');
 const cards=[...app.querySelectorAll('[data-exam]')];
 const first=cards.find(card=>card.dataset.state==='doing')||cards.find(card=>card.dataset.state==='new'&&!card.closest('#archiveExams'));
 next.disabled=!first;
 if(first)next.onclick=()=>start(+first.dataset.exam);
 else next.textContent='Đã làm hết các đề';
 function applyFilter(){
  let shown=0,older=0;
  for(const card of cards){
   const value=filter.value;
   card.hidden=value!=='all'&&(value==='done'?card.dataset.completed!=='yes':card.dataset.state!==value);
   if(!card.hidden){if(card.closest('#archiveExams'))older++;else shown++}
  }
  for(const group of app.querySelectorAll('.exam-group'))group.hidden=!group.querySelector('[data-exam]:not([hidden])');
  document.getElementById('filterCount').textContent=shown||older?shown+' đề hiện hành'+(older?' · '+older+' đề bản trước':''):'Không có đề phù hợp';
 }
 filter.onchange=()=>{const archivedGroup=document.getElementById('archiveExams');if(archivedGroup)archivedGroup.open=['doing','done'].includes(filter.value);applyFilter()};
 applyFilter();
 for(const card of cards)card.onclick=()=>start(+card.dataset.exam);
}
function keyMC(key,n){let m=key.match(new RegExp('(?:^|[;\\s])'+n+'\\.\\s*([ABCD])(?=[\\s;.,]|$)'));return m?m[1]:null}
function options(body){let m=body.match(/(?:^|\n)\s*A\.\s+/);if(!m)return null;let at=m.index,rest=body.slice(at).trim();let parts=rest.split(/(?:^|\s)([A-D])\.\s+/).slice(1);if(parts.length<4||parts[0]!=='A'||parts[2]!=='B')return null;const opts=[];for(let i=0;i<parts.length;i+=2){if(parts[i]!==letters[opts.length])return null;opts.push(parts[i+1].trim().replace(/\n/g,' '))}if(opts.length<3||opts.length>4)return null;return {prompt:body.slice(0,at).trim(),opts}}
function section(key,from,to){let m=key.match(new RegExp(from+'\\s*:\\s*([A-FT]+(?:\\s*,\\s*[A-FT]+){'+(to-1)+'})','i'));return m?m[1].split(/\s*,\s*/):[]}
function makeRaw(subject,exam){const en=subject.id==='anh',out=[];let src=exam.text;const key=exam.key;
 if(en){const a5=section(key,'5–8',4),a9=section(key,'9–12',4),a13=section(key,'13–16',4),a17=section(key,'17–20',4);
 const clockOrder=(key.match(/Listening 1–4 \(thứ tự chữ cái\):\s*([A-D, ]+)/)||[])[1]?.split(/\s*,\s*/).filter(Boolean)||[];
 const script=(key.split('Listening script (audio đọc mỗi câu hai lần):')[1]||'').replace(/\n/g,' ').trim();const clockTimes=[...script.matchAll(/Number [1-4]\.\s*It’s\s+(\w+)\s+(o’clock|fifteen|thirty|forty-five)/g)].map(m=>[m[1],m[2]]);
 const clockMap={};clockOrder.forEach((l,i)=>clockMap[l]=clockTimes[i]);
 out.push({kind:'info',text:'I. LISTENING · Task 1. Listen and number the clocks (1–4).',audio:script,clocks:clockMap});
 for(let i=1;i<=4;i++)out.push({kind:'mc',label:'Listen '+i,prompt:'Which clock matches number '+i+'?',opts:['Clock A','Clock B','Clock C','Clock D'],correct:clockOrder[i-1],pts:.25});
 const lines=src.split('\n');let matching=[],matchOptions=[];
 for(let i=0;i<lines.length;i++){let l=lines[i];if(/^I\. LISTENING|^Task 1\. Listen|^A\. \[/.test(l))continue;
 let m=l.match(/^(\d+)\.\s*(.*)/);
 if(m){let n=+m[1],body=m[2];if(n>=17&&n<=20){let r=body.match(/^(.*?)\s*\.{2,}\s*([A-D])\.\s*(.*)$/);if(!r)r=body.match(/^(.*?)\s*……\s*([A-D])\.\s*(.*)$/);if(r){matching.push([n,r[1]]);matchOptions.push([r[2],r[3]]);}else out.push({kind:'manual',label:String(n),prompt:body,pts:.25});if(n===20&&matching.length===4){let opts=matchOptions.sort((a,b)=>a[0].localeCompare(b[0])).map(x=>x[1]);matching.forEach(([num,p])=>out.push({kind:'mc',label:String(num),prompt:p,opts,correct:a17[num-17],pts:.25}))}continue}
 if(n>=5&&n<=12){let body2=body+'\n'+(lines[i+1]||'');let o=options(body2);if(o){out.push({kind:'mc',label:String(n),prompt:o.prompt,opts:o.opts,correct:(n<=8?a5[n-5]:a9[n-9]),pts:.25});i++;continue}}
 if(n>=13&&n<=16){out.push({kind:'mc',label:String(n),prompt:body,opts:['True (T)','False (F)'],correct:a13[n-13]==='T'?'A':a13[n-13]==='F'?'B':null,pts:.25});continue}
 out.push({kind:'manual',label:String(n),prompt:body,pts:.5});continue}
 if(l&&!/^A\.\s|^……$/.test(l)){if(out.length&&out[out.length-1].kind==='info'&&!out[out.length-1].audio)out[out.length-1].text+='\n'+l;else out.push({kind:'info',text:l});}
 }out.push({kind:'manual',label:'Speaking',prompt:'Trả lời 4 câu hỏi nói phía trên cùng phụ huynh.',pts:2});return out;
 }
 const starts=[...src.matchAll(/^(Câu|Bài)\s+(\d+)\s*\(([\d,.]+)\s*điểm\)\.\s*/gm)];
 if(!starts.length)return [{kind:'info',text:src}];
 const intro=src.slice(0,starts[0].index).trim();if(intro)out.push({kind:'info',text:intro});
 for(let i=0;i<starts.length;i++){const m=starts[i],n=+m[2],pts=Number(m[3].replace(',','.'));let body=src.slice(m.index+m[0].length,starts[i+1]?.index??src.length).trim();let tail='';let sec=body.search(/\n(?:PHẦN II\.|II\. PHẦN TỰ LUẬN|B\. KIỂM TRA VIẾT)/);if(sec>=0){tail=body.slice(sec+1);body=body.slice(0,sec).trim()}
 let opt=options(body),correct=m[1]==='Câu'?keyMC(key,n):null;
 let diagram=null;
 if(subject.id==='toan'&&m[1]==='Câu'&&n===3&&opt&&/Hình [1-4]/.test(opt.opts.join(' ')))diagram={type:'shapes',answer:correct,prompt:opt.prompt};
 if(subject.id==='toan'&&m[1]==='Bài'&&n===3){let angle=key.match(/B\s*=\s*(\d+)°/);if(angle)diagram={type:'angle',angle:+angle[1]}}
 if(subject.id==='cong'&&exam.title==='Đề gốc'&&n===4)body='Bài nhận dạng giá thể (chuyển sang mô tả): 1. Xơ màu nâu từ vỏ quả dừa; 2. Vỏ trấu đã hun có màu đen; 3. Vụn gỗ nhỏ; 4. Nhiều thành phần trộn chung. Nối với: xơ dừa, mùn cưa, trấu hun, hỗn hợp.';
 if(subject.id==='khoa'&&exam.title==='Đề gốc'&&n===9)body+='\\nNước lỏng → hơi nước → nước lỏng → nước đá → nước lỏng. Ghi tên từng quá trình theo thứ tự.';
 if(opt&&correct&&opt.opts.length>=letters.indexOf(correct)+1)out.push({kind:'mc',label:m[1]+' '+n,prompt:opt.prompt,opts:opt.opts,correct,pts,diagram});
 else out.push({kind:'manual',label:m[1]+' '+n,prompt:body,pts,diagram});
 if(tail){if(tail.startsWith('B. KIỂM TRA VIẾT'))out.push({kind:'manual',label:'Tập làm văn',prompt:tail,pts:10});else out.push({kind:'info',text:tail})}
 }return out}

function normalize(v){return String(v??'').normalize('NFC').toLowerCase().trim().replace(/[.!?]+$/g,'').replace(/\s+/g,' ')}
function isAuto(q){return (q.kind==='mc'||q.kind==='exact')&&q.correct!=null&&q.correct!==''}
function isRight(q,a){if(!isAuto(q)||!String(a??'').trim())return false;if(q.kind==='mc')return a===q.correct;if(q.numeric){let x=numericInteger(a),y=numericInteger(q.correct);return Number.isSafeInteger(x)&&x===y}return normalize(a)===normalize(q.correct)}
function make(subject,exam){
 if(!exam.text&&!exam.items)return [];
 if(exam.items)return exam.items;
 const raw=makeRaw(subject,exam),out=[];const id=subject.id,key=exam.key;
 for(const q of raw){
 let n=Number(q.label?.match(/\d+/)?.[0]);let p=q.prompt||'';
 if(q.kind!=='manual'){out.push(q);continue}
 if(id==='toan'&&q.label==='Bài 1'){
  let ops=[...p.matchAll(/([a-d])\)\s*([\d ]+\s*[+–−×:]\s*[\d ]+)/g)],ans=[...((key.match(/Bài 1:\s*([\s\S]*?)Bài 2:/)||[])[1]||'').matchAll(/([a-d])\)\s*([\d ]+)/g)];
  if(ops.length===4&&ans.length===4){out.push({kind:'info',text:'Bài 1. Đặt tính trên giấy, rồi nhập kết quả.'});for(let j=0;j<4;j++)out.push({kind:'exact',label:'Bài 1'+ops[j][1],prompt:ops[j][2].trim(),correct:ans[j][2].trim(),numeric:true,pts:.5});continue}
 }
 if(id==='toan'&&q.label==='Bài 5'){
 let nums=(key.match(/Bài 5:([\s\S]*)$/)||[])[1]?.match(/=\s*([\d ]+)\s*\.?\s*$/);
 if(nums){out.push({...q,kind:'exact',correct:nums[1].trim(),numeric:true,prompt:p+'\nTính trên giấy theo cách thuận tiện, nhập kết quả.'});continue}
 }
 if(id==='anh'&&n>=21&&n<=23){
  let a=(key.match(/Writing 21–23:\s*([\s\S]*?)Writing 24–26/)||[])[1]?.split('|').map(x=>x.replace(/\n/g,' ').trim());
  if(a?.length===3){out.push({...q,kind:'exact',correct:a[n-21]});continue}
 }
 if((id==='khoa'&&n===8)||(id==='su'&&n===11)||(id==='viet'&&n===10)||(id==='cong'&&exam.title==='Đề gốc'&&n===6)){
  const km=key.match(new RegExp('(?:^|[;\\s])'+n+'\\.\\s*([ĐS](?:\\s*,\\s*[ĐS]){3})'));
  let a=km?.[1].split(/\s*,\s*/);let lines=p.split('\n');let h=lines.findIndex(l=>/^(Đ\/S\s+Nhận định|Nhận xét\s+Đ\/S|Thứ tự\s+Đ\/S)/.test(l));
  let statements=h>=0?lines.slice(h+1).filter(l=>!/^II\.\s|^PHẦN II\./.test(l)):[];if(a?.length===4&&statements.length===4){
    let intro=lines.slice(0,h).join('\n');out.push({kind:'info',text:q.label+' · '+intro});
    statements.forEach((s,j)=>out.push({kind:'mc',label:q.label+' – '+(j+1),prompt:s,opts:['Đúng','Sai'],correct:a[j]==='Đ'?'A':'B',pts:q.pts/4}));continue
  }
 }
 if(id==='viet'&&n===6){
  let statements=p.split('\n').filter(l=>/^[a-d]\)/.test(l));let km=key.match(/(?:^|[;\s])6\.\s*([a-d](?:,\s*[a-d]){1,3})(?=[.;\s])/);
  if(statements.length===4&&km){const selected=km[1].split(/\s*,\s*/);out.push({kind:'info',text:'Câu 6. Chọn Có nếu việc làm xuất hiện trong bài đọc, Không nếu không xuất hiện.'});statements.forEach((s,j)=>out.push({kind:'mc',label:'Câu 6 – '+(j+1),prompt:s,opts:['Có','Không'],correct:selected.includes(s[0])?'A':'B',pts:q.pts/4}));continue}
 }
 if(id==='viet'&&n===2){let a=key.match(/(?:^|[;\s])2\.\s*([1-4](?:\s*,\s*[1-4]){3})/)?.[1].split(/\s*,\s*/);
  let lines=p.split('\n'),h=lines.findIndex(l=>/^Sự việc\s+Thứ tự/.test(l)),st=lines.slice(h+1);if(a?.length===4&&h>=0&&st.length===4){out.push({kind:'info',text:'Câu 2. Chọn vị trí của từng sự việc trong câu chuyện.'});st.forEach((s,j)=>out.push({kind:'mc',label:'Câu 2 – '+(j+1),prompt:s,opts:['Thứ nhất','Thứ hai','Thứ ba','Thứ tư'],correct:letters[+a[j]-1],pts:q.pts/4}));continue}
 }
 if(id==='khoa'&&n===9){q.prompt=p.replace(/\\nNước lỏng[\s\S]*$/,'');}
 out.push(q);
 }
 return out;
}

function draw(d){if(!d)return '';if(d.type==='angle'){const a=d.angle*Math.PI/180,dx=74/Math.tan(a),x=230-dx;return '<svg class="diagram" viewBox="0 0 270 135" aria-label="Hình tứ giác ABCD"><polygon points="24,104 230,104 '+x+',30 24,30" fill="#eff6ff" stroke="#173d66" stroke-width="2"/><g font-size="13" fill="#173d66"><text x="10" y="120">A</text><text x="233" y="120">B</text><text x="'+(x+3)+'" y="24">C</text><text x="10" y="24">D</text></g></svg>'}const target=/thoi/i.test(d.prompt)?'diamond':/bình hành/i.test(d.prompt)?'para':/chữ nhật/i.test(d.prompt)?'rect':/vuông/i.test(d.prompt)?'square':'diamond';let types=['trap','rect','para','diamond','square'].filter(x=>x!==target).slice(0,3);types.splice(Math.max(0,letters.indexOf(d.answer)),0,target);let polys={trap:'10,42 62,42 48,12 21,12',rect:'8,12 64,12 64,44 8,44',para:'20,12 66,12 52,44 6,44',diamond:'36,5 67,28 36,51 5,28',square:'15,7 57,7 57,49 15,49'};return '<svg class="diagram" viewBox="0 0 320 75" aria-label="Bốn hình hình học">'+types.map((t,i)=>'<g transform="translate('+(i*80)+',0)"><polygon points="'+polys[t]+'" fill="none" stroke="#173d66" stroke-width="1.8"/><text x="36" y="67" font-size="11" text-anchor="middle">Hình '+(i+1)+'</text></g>').join('')+'</svg>'}
function clocks(map){const hours={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};return '<div class="clockgrid">'+letters.map(l=>{const t=map[l];if(!t)return '';let h=hours[t[0]],m={"o’clock":0,fifteen:15,thirty:30,"forty-five":45}[t[1]];let xy=(ang,r)=>[50+Math.sin(ang)*r,50-Math.cos(ang)*r];let [hx,hy]=xy((h+m/60)*Math.PI/6,23),[mx,my]=xy(m*Math.PI/30,35);return '<div class="clock"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#fff" stroke="#173d66" stroke-width="2"/>'+[...Array(12).keys()].map(i=>{let [x,y]=xy((i+1)*Math.PI/6,38);return '<text x="'+x+'" y="'+(y+3)+'" text-anchor="middle" font-size="9">'+(i+1)+'</text>'}).join('')+'<path d="M50 50L'+hx+' '+hy+'" stroke="#173d66" stroke-width="4" stroke-linecap="round"/><path d="M50 50L'+mx+' '+my+'" stroke="#b42318" stroke-width="2.5" stroke-linecap="round"/><circle cx="50" cy="50" r="3"/></svg>Clock '+l+'</div>'}).join('')+'</div>'}
function start(i,assignment=null){
 if(openingExam||!subject?.exams[i])return;
 const selected=subject,exam=selected.exams[i],saved=read(examKey(selected,i),null);
 if(saved?.deadline&&(!assignment||saved.assignment?.id===assignment.id))return beginExam(i,assignment);
 stop();stopFamilyPoll();
 const questions=make(selected,exam);
 const minutes=validMin(assignment?.minutes||read('minutes-'+selected.id,DEFAULT_MIN[selected.id]),DEFAULT_MIN[selected.id]);
 app.innerHTML='<button id="readyBack">← Quay lại</button><section class="panel ready-panel"><h2 id="readyTitle" tabindex="-1">Sẵn sàng bắt đầu?</h2><p>'+esc(selected.name)+' · '+esc(displayExamTitle(selected,i))+'</p><p><b>'+esc(questions.filter(q=>q.kind!=='info').length)+' câu</b> · <b>'+esc(minutes)+' phút</b></p>'+(questions.some(q=>q.audio)?'<p>Có bài nghe. Em chuẩn bị tai nghe nhé.</p>':'')+'<p class="muted">Đồng hồ chạy khi em bấm Bắt đầu.</p><button class="primary" id="readyStart">Bắt đầu</button></section>';
 const button=document.getElementById('readyStart');
 document.getElementById('readyBack').onclick=()=>assignment?learningHome():list(selected.id);
 button.onclick=async()=>{
  button.disabled=true;
  try{await beginExam(i,assignment)}finally{button.disabled=false}
 };
 window.scrollTo(0,0);
 document.getElementById('readyTitle').focus({preventScroll:true});
}

async function beginExam(i,assignment){
 if(openingExam)return;
 const selected=subject,token=read('v3-child',''),profile=activeStudent?.id,page=app.firstElementChild;
 if(!selected?.exams[i])return;
 if(validCredential(token)){
  openingExam=true;
  const currentPage=()=>read('v3-child','')===token&&activeStudent?.id===profile&&subject===selected&&app.firstElementChild===page;
  try{
   const storageKey=examKey(selected,i),saved=read(storageKey,null);
   const replace=assignment&&saved&&saved.assignment?.id!==assignment.id;
   if(replace&&!await askConfirmation('Đề này có bài nháp khác. Thay bằng bài được giao?','Thay bài nháp'))return;
   if(!currentPage())return;
   const data=await familyV3('POST',token,{action:'start',sid:selected.id,index:i,assignmentId:assignment?.id||saved?.assignment?.id||null});
   if(!currentPage())return;
   studyMode=data.mode==='assigned'?'assigned':'free';
   assignment=data.assignment||null;
   if(assignment?.timing==='server')assignment.clockOffset=assignment.serverTime-Date.now();
   if(replace&&assignment)localStorage.removeItem(PREFIX+storageKey);
  }catch(error){
   if(currentPage()){showToast('Không thể mở bài: '+error.message);learningHome()}
   return;
  }finally{openingExam=false}
 }else if(activeStudent){
  showToast('Chưa kết nối hồ sơ học sinh.');
  return;
 }
 startAuthorized(i,assignment);
}
function startAuthorized(i,assignment=null){stop();stopFamilyPoll();exam=subject.exams[i];exam.index=i;items=make(subject,exam);const saved=read(subject.id+'-'+i,null);draft=saved?.draft||{};done=false;activeAssignment=assignment?.timing==='server'?assignment:saved?.assignment||assignment;limitMinutes=saved?.limitMinutes||validMin(activeAssignment?.minutes||read('minutes-'+subject.id,DEFAULT_MIN[subject.id]),DEFAULT_MIN[subject.id]);sessionStart=activeAssignment?.startedAt||(saved?.deadline?saved.start:Date.now());deadline=activeAssignment?.deadline||saved?.deadline||Math.min(sessionStart+limitMinutes*60000,activeAssignment?.due||Infinity);if(examNow()>=deadline){finish(true);return}render();if(done)return;save();queueSync(true);queueFamily(true);timer=setInterval(tick,1000)}
function tick(){let el=document.getElementById('time');if(!el||done)return;let left=deadline-examNow();el.textContent=remaining(left);el.classList.toggle('urgent',left<=300000);if(left<=0)finish(true)}
function save(){if(done)return;if(!write(subject.id+'-'+exam.index,{draft,start:sessionStart,updated:Date.now(),deadline,limitMinutes,assignment:activeAssignment})){let el=document.getElementById('examSaveStatus');if(el)el.textContent='Chưa lưu được bài. Bộ nhớ đã đầy.';return}const status=document.getElementById('examSaveStatus');if(status)status.textContent='';progress();queueSync();queueFamily()}
function progress(){let all=items.filter(q=>q.kind!=='info').length;let filled=items.filter((q,i)=>q.kind!=='info'&&String(draft[i]??'').trim()).length;document.getElementById('progress').value=filled;document.getElementById('progress').max=all;document.getElementById('count').textContent=filled+'/'+all}
function listen(s){if(!('speechSynthesis'in window)){showToast('Thiết bị này chưa hỗ trợ giọng đọc. Hãy nhờ phụ huynh đọc phần listening script trong đáp án.');return}speechSynthesis.cancel();const sentences=s.match(/Number \d+\..*?(?=Number \d+\.|$)/g)||[s];for(const sentence of sentences){for(let n=0;n<2;n++){const u=new SpeechSynthesisUtterance(sentence.trim());u.lang='en-US';u.rate=.78;speechSynthesis.speak(u)}}}
function render(){app.innerHTML='<div class="sticky exam-toolbar"><button id="back" aria-label="Về danh sách đề">←</button><span class="exam-clock">⏳ <span id="time" role="timer" aria-label="Thời gian còn lại"></span></span><small id="count" aria-label="Số câu đã trả lời"></small><progress class="screen-reader" id="progress" aria-label="Tiến độ trả lời"></progress></div><h2 class="exam-heading">'+esc(subject.name)+' · '+esc(displayExamTitle(subject,exam.index))+'</h2><p id="examSaveStatus" class="manual" role="status"></p>'+items.map((q,i)=>q.kind==='info'?'<div class="passage">'+esc(q.text)+(q.audio?'<div class="audioPanel"><b>🎧 Bài nghe MP3</b><audio id="examAudio" controls preload="none" playsinline src="./assets/audio/'+esc(AUDIO_FILES[exam.audioIndex??exam.index])+'"></audio><p id="audioStatus" class="muted" aria-live="polite">Bấm ▶ để nghe. Mỗi câu được đọc hai lần, có khoảng nghỉ.</p><button id="audioReplay">Nghe lại từ đầu</button><button id="audioFallback">Giọng đọc dự phòng</button></div>'+clocks(q.clocks):'')+'</div>':'<section class="q"><h3>'+esc(q.label)+' · '+esc(gradeNumber(q.pts,3))+' điểm<br>'+esc(q.prompt)+'</h3>'+draw(q.diagram)+(q.kind==='mc'?q.opts.map((o,k)=>'<label class="option"><input type="radio" name="q'+i+'" data-i="'+i+'" value="'+letters[k]+'" '+(draft[i]===letters[k]?'checked':'')+'><span>'+letters[k]+'. '+esc(o)+'</span></label>').join(''):(q.kind==='exact'?'<input type="text" '+(q.numeric?'inputmode="numeric" ':'')+'data-i="'+i+'" placeholder="Nhập đáp án" value="'+esc(draft[i])+'">':'<textarea data-i="'+i+'" placeholder="Nhập câu trả lời của em…">'+esc(draft[i])+'</textarea>'))+'</section>').join('')+'<div class="panel"><button class="primary" id="submit">Nộp bài và xem kết quả</button> <button id="restart">Làm lại từ đầu</button><p class="muted">Điểm toàn bài trên thang 10; câu tự luận còn chờ phụ huynh chấm.</p></div>';document.getElementById('back').onclick=()=>list(subject.id);app.querySelectorAll('[data-i]').forEach(e=>e.addEventListener(e.type==='radio'?'change':'input',()=>{if(done)return;if(examNow()>=deadline){finish(true);return}draft[e.dataset.i]=e.value;save()}));document.getElementById('submit').onclick=async()=>{const missing=items.filter((q,i)=>q.kind!=='info'&&!String(draft[i]??'').trim()).length;if(missing&&!await askConfirmation('Còn '+missing+' câu chưa trả lời. Em có muốn nộp bài không?','Nộp bài'))return;finish()};document.getElementById('restart').onclick=async()=>{if(activeAssignment){showToast('Bài được giao không thể đặt lại.');return}if(await askConfirmation('Xóa câu trả lời? Đồng hồ vẫn tiếp tục.','Xóa câu trả lời')&&!done){draft={};save();render()}};if(document.getElementById('examAudio')){const a=document.getElementById('examAudio'),status=document.getElementById('audioStatus');a.addEventListener('error',()=>{status.textContent='Chưa tải được MP3. Kiểm tra mạng, tải lại trang hoặc chọn giọng đọc dự phòng.'});a.addEventListener('playing',()=>{status.textContent='Đang phát MP3…';if(window.speechSynthesis)speechSynthesis.cancel()});a.addEventListener('ended',()=>{status.textContent='Đã nghe hết bài.'});document.getElementById('audioReplay').onclick=()=>{a.currentTime=0;a.play().catch(()=>{status.textContent='Chưa phát được MP3, hãy thử bấm nút phát.'})};document.getElementById('audioFallback').onclick=()=>{a.pause();listen(items.find(q=>q.audio).audio)}}progress();tick();window.scrollTo(0,0)}
function studentResults(s,e,questions,record){
 const grade=gradeSummary(record);
 const encouragement=grade.score>=8?'Tuyệt lắm! Em làm rất tốt.':grade.score>=5?'Em làm tốt rồi. Thử xem lại các câu sai nhé!':'Mỗi lần luyện là một bước tiến. Em hãy xem lại từng câu nhé!';
 const rows=questions.flatMap((q,i)=>{
  if(q.kind==='info')return [];
  const answer=record.answers[i],blank=!String(answer??'').trim();
  const state=blank?'blank':isAuto(q)?(isRight(q,answer)?'right':'wrong'):'manual';
  return [{q,i,answer,state}];
 });
 const counts={right:0,wrong:0,blank:0,manual:0};
 for(const row of rows)counts[row.state]++;
 const order={wrong:0,blank:1,right:2,manual:3};
 rows.sort((a,b)=>order[a.state]-order[b.state]);
 const review=rows.map(({q,answer,state})=>{
  const label={right:'Đúng',wrong:'Sai',blank:'Chưa làm',manual:'Chờ chấm'}[state];
  const shown=q.kind==='mc'&&answer?answer+'. '+(q.opts[letters.indexOf(answer)]||''):answer;
  const correct=isAuto(q)?'<p><b>Đáp án:</b> '+esc(q.kind==='mc'?q.correct+'. '+q.opts[letters.indexOf(q.correct)]:q.correct)+'</p>':'';
  return '<section class="q result-question"><p class="'+esc(state==='blank'?'muted':state)+'"><b>'+esc(label)+'</b></p><h3>'+esc(q.label)+' — '+esc(q.prompt)+'</h3>'+draw(q.diagram)+'<p>Em trả lời: '+esc(shown||'Chưa trả lời')+'</p>'+correct+'</section>';
 }).join('');
 const adult=rows.filter(({q})=>!isAuto(q)).map(({q,i,answer})=>'<section class="detailq"><h4>'+esc(q.label)+'</h4>'+studentSuggestion(s,e,q,answer,i)+'</section>').join('');
 return '<button id="back">← Danh sách đề</button><section class="panel result-overview"><h2>Kết quả làm bài</h2><div class="score">'+esc(gradeNumber(grade.score))+' / 10</div><p><b>'+esc(encouragement)+'</b></p>'+(grade.final?'':'<p class="manual">Còn '+esc(gradeNumber(grade.pending))+' điểm tự luận chờ ba mẹ chấm.</p>')+'<p class="muted">'+(record.expired?'Đã tự nộp khi hết giờ. ':'Đã nộp bài. ')+esc(duration(record.elapsed))+' / '+esc(limitMinutes)+' phút.</p><ul class="result-counts"><li>Đúng <b>'+esc(counts.right)+'</b></li><li>Sai <b>'+esc(counts.wrong)+'</b></li><li>Chưa làm <b>'+esc(counts.blank)+'</b></li></ul><button id="again" class="primary">'+(activeAssignment?'Về danh sách đề':'Làm lại đề')+'</button></section>'+review+'<details class="panel parent-result"><summary>Dành cho ba mẹ · Đáp án và gợi ý chấm</summary>'+adult+'<div class="review">'+esc(e.key)+'</div></details>';
}

function finish(expired=false){
 if(done)return;
 const now=examNow();
 expired=expired||now>=deadline;
 const dialog=document.getElementById('confirmDialog');
 if(expired&&dialog.open)dialog.close('cancel');
 done=true;stop();
 const record=recordFor(subject,exam,exam.index,items,draft,sessionStart,expired?deadline:now,limitMinutes,expired,activeAssignment);
 const history=safeHistory(read('history',[]));
 history.push(record);
 if(!write('history',history.slice(-100))){done=false;showToast('Không lưu được bài do bộ nhớ trình duyệt. Hãy giải phóng dung lượng rồi thử lại.');return}
 rememberCompleted(record);
 try{localStorage.removeItem(PREFIX+subject.id+'-'+exam.index)}catch{}
 queueSync(true);queueFamily(true);
 app.innerHTML=studentResults(subject,exam,items,record);
 document.getElementById('back').onclick=()=>list(subject.id);
 document.getElementById('again').onclick=()=>activeAssignment?list(subject.id):start(exam.index);
 window.scrollTo(0,0);
}

let syncTimer=0,lastSync=0,syncBusy=false,syncPending=false,parentTimer=0,parentGeneration=0;
const localCode=()=>read('family-child','');
const validCode=s=>/^[a-f0-9]{32}$/.test(s);
function newCode(){return Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')}
function collect(){
 const drafts=[];for(const s of BANK)for(let i=0;i<s.exams.length;i++){const d=read(s.id+'-'+i,null);if(d&&d.draft){let questions=make(s,s.exams[i]);let total=questions.filter(q=>q.kind!=='info').length;let answered=questions.filter((q,j)=>q.kind!=='info'&&String(d.draft[j]??'').trim()).length;drafts.push({sid:s.id,index:i,name:s.name,title:s.exams[i].title,answers:d.draft,answered,total,start:d.start,deadline:d.deadline,limitMinutes:d.limitMinutes,assignmentId:d.assignment?.id||null,updated:d.updated||d.start})}}
 return {version:1,history:safeHistory(read('history',[])).slice(-100),drafts:drafts.sort((a,b)=>b.updated-a.updated).slice(0,30),examProgress:statusData(),updated:Date.now()}
}
async function familyRequest(method,code,data){
 if(!validCode(code))throw Error('Mã ghép nối không hợp lệ');
 let opts={method,headers:{Authorization:'Bearer '+code,'Content-Type':'application/json'},cache:'no-store'};
 if(data!==undefined)opts.body=JSON.stringify(data);
 let r=await fetch('/api/family',opts);if(!r.ok)throw Error(r.status===404?'Chưa có dữ liệu đồng bộ':r.status===413?'Bài làm quá dài':('Lỗi đồng bộ ('+r.status+')'));
 return r.json();
}
function syncLabel(msg){write('family-status',msg);const el=document.getElementById('syncstatus');if(el)el.textContent=msg}
async function syncNow(){
 const code=localCode();if(!validCode(code))return;
 clearTimeout(syncTimer);syncLabel('Đang đồng bộ…');
 if(syncBusy){syncPending=true;return}
 syncBusy=true;syncPending=false;
 try{await familyRequest('PUT',code,collect());lastSync=Date.now();if(!syncPending)syncLabel('Đã đồng bộ: '+new Date().toLocaleTimeString('vi-VN'))}
 catch(e){syncLabel('Chưa đồng bộ: '+e.message);lastSync=Date.now()}
 finally{syncBusy=false;if(syncPending&&localCode()===code){syncPending=false;syncNow()}}
}
function queueSync(immediate=false){if(validCredential(read('v3-child','')))return;if(!validCode(localCode()))return;clearTimeout(syncTimer);if(immediate){syncNow();return}syncTimer=setTimeout(syncNow,Math.max(1000,45000-(Date.now()-lastSync)))}
function leaveParent(){clearInterval(parentTimer);parentGeneration++}
function dateText(v){return v?new Date(v).toLocaleString('vi-VN'):'—'}
function duration(v){const n=Math.max(0,Math.floor((Number(v)||0)/1000));return Math.floor(n/60)+' phút '+n%60+' giây'}
function detailMarkup(r,isDraft){if(!r||typeof r!=='object')return '';
 const s=BANK.find(x=>x.id===r.sid),e=s?.exams[r.index];if(!e||!r.answers)return '<p class="muted">Bản ghi cũ chỉ có điểm, chưa có câu trả lời chi tiết.</p>';
 const qs=make(s,e);return qs.map((q,i)=>{if(q.kind==='info')return '';const a=r.answers[i],filled=String(a??'').trim()!=='';const value=q.kind==='mc'&&filled?(q.opts[letters.indexOf(a)]||a):a;let verdict=!filled?'Chưa trả lời':isAuto(q)?(isRight(q,a)?'✓ Đúng':'✗ Sai'):'Phụ huynh xem xét';let c=!filled?'muted':isAuto(q)?(isRight(q,a)?'right':'wrong'):'manual';return '<div class="detailq"><b>'+esc(q.label)+' · '+esc(q.prompt)+'</b><p>Con trả lời: '+esc(value||'—')+'</p><p class="'+c+'">'+verdict+'</p>'+('<p class="right">Đáp án/gợi ý: '+esc(answerText(s,e,q))+'</p>'+teachingMarkup(s,e,q))+'</div>'}).join('')+(!isDraft?'<details><summary>Gợi ý chấm toàn đề</summary><div class="review">'+esc(e.key)+'</div></details>':'')
}
function parentDashboard(data,mode=null){data=safeProgressData(data);const grades=mode==='local'?localGrades():(data?.grades||{});
 const d=data?.drafts||[],hist=data?.history||[];
 return parentProgress({...data,grades})+'<div class="summarygrid"><div><strong>'+hist.length+'</strong><small>Bài đã nộp</small></div><div><strong>'+d.length+'</strong><small>Bài đang làm</small></div></div><p class="muted">Cập nhật: '+esc(dateText(data?.updated))+'</p><h3>📚 Bài đang làm</h3>'+(d.length?d.map(r=>'<details class="resultcard"><summary>'+esc(r.name+' · '+recordTitle(r))+' — '+esc(r.answered)+'/'+esc(r.total)+' câu</summary><progress value="'+Number(r.answered||0)+'" max="'+Math.max(1,Number(r.total||1))+'"></progress><small>Cập nhật '+esc(dateText(r.updated))+(r.deadline?' · Hết giờ lúc '+esc(dateText(r.deadline)):'')+'</small>'+detailMarkup(r,true)+'</details>').join(''):'<p class="muted">Chưa có bài đang làm.</p>')+'<h3>📊 Kết quả đã nộp</h3>'+(hist.length?hist.slice().reverse().map(r=>'<details class="resultcard"><summary>'+esc(r.name+' · '+recordTitle(r))+' — '+esc(gradeLabel(r,grades))+'</summary><p>'+esc(r.date||dateText(r.finished))+' · '+esc(r.elapsed!=null?duration(r.elapsed):'Chưa có thời lượng')+(r.expired?' · Tự nộp khi hết giờ':'')+'</p>'+scorePanel(r,grades)+detailMarkup(r,false)+markPanel(r,grades,mode)+'</details>').join(''):'<p class="muted">Chưa có kết quả.</p>')
}
function parentPage(){
 stop();stopFamilyPoll();leaveParent();app.innerHTML='<button id="parentBack">← Trang chủ</button><h2>👨‍👩‍👧 Khu vực phụ huynh</h2><button id="guideOpen" class="primary">Kho đáp án & hướng dẫn từng câu</button><div class="panel"><h3>Trên thiết bị này</h3><p>Sử dụng hồ sơ phụ huynh có mã riêng để xem và chấm.</p><button id="parentLocal" class="primary">Mở hồ sơ phụ huynh</button></div><div class="panel"><h3>Xem từ điện thoại khác</h3><p>Trên máy của con, bật chia sẻ trong mục Kết nối phụ huynh. Sao chép mã 32 ký tự vào ô dưới đây. Chỉ chia sẻ mã với người thân.</p><label for="parentCode">Mã ghép nối</label><input id="parentCode" type="text" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="Nhập mã ghép nối"><div class="bar" style="margin-top:10px"><button id="parentConnect" class="primary">Xem bài của con</button><button id="parentForget">Ngắt xem từ xa</button></div><p id="parentStatus" class="muted" aria-live="polite"></p></div><div class="panel" id="parentResults"></div>';
 const results=document.getElementById('parentResults'),status=document.getElementById('parentStatus'),field=document.getElementById('parentCode');
 field.value=read('family-parent','');results.innerHTML='<p>Nhập mã ghép nối cũ để xem dữ liệu.</p>';
 document.getElementById('parentBack').onclick=home;document.getElementById('guideOpen').onclick=()=>guideLibrary(parentPage);
 document.getElementById('parentLocal').onclick=parentManage;
 document.getElementById('parentForget').onclick=()=>{leaveParent();write('family-parent','');field.value='';results.innerHTML='<p>Đã ngắt xem từ xa.</p>';status.textContent='Đã ngắt xem từ xa.'};
 document.getElementById('parentConnect').onclick=()=>{
  const code=field.value.trim().toLowerCase().replace(/\s+/g,'');if(!validCode(code)){status.textContent='Mã phải gồm 32 ký tự chữ a–f hoặc số 0–9.';return}
  leaveParent();let generation=parentGeneration;write('family-parent',code);field.value=code;let busy=false;
  const refresh=async()=>{if(busy||generation!==parentGeneration)return;busy=true;status.textContent='Đang tải dữ liệu…';try{const d=await familyRequest('GET',code);await loadProgressSubjects(d);if(generation!==parentGeneration)return;const open=[...results.querySelectorAll('details.resultcard')].map((el,i)=>el.open?i:-1);results.innerHTML=parentDashboard(d);results.querySelectorAll('details.resultcard').forEach((el,i)=>{if(open.includes(i))el.open=true});status.textContent='Đã kết nối · tự làm mới mỗi 45 giây.'}catch(e){if(generation===parentGeneration)status.textContent=e.message}finally{busy=false}};
  refresh();parentTimer=setInterval(refresh,45000)
 };
 window.scrollTo(0,0)
}
function childPair(){
 stop();stopFamilyPoll();leaveParent();let code=localCode();app.innerHTML='<button id="pairBack">← Trang chủ</button><h2>🔐 Kết nối phụ huynh</h2><div class="panel"><p>Chỉ khi bật chia sẻ, bài đang làm, các câu trả lời và tối đa 20 kết quả gần nhất được gửi tới kho riêng tư trên máy chủ. Không yêu cầu họ tên, số điện thoại hoặc tài khoản. Dùng một máy học của con cho mỗi mã. Phụ huynh dùng mã này để xem; ai có mã đều truy cập được.</p>'+(validCode(code)?'<label for="pairCode">Mã ghép nối (giữ riêng tư)</label><input readonly id="pairCode" type="text" value="'+esc(code)+'"><div class="bar" style="margin-top:10px"><button id="copyPair" class="primary">Sao chép mã</button><button id="syncPair">Đồng bộ ngay</button><button id="disablePair">Tắt chia sẻ và xóa bản sao online</button></div><p id="syncstatus" aria-live="polite">'+esc(read('family-status','Chưa đồng bộ'))+'</p>':'<button id="enablePair" class="primary">Đồng ý bật chia sẻ với phụ huynh</button>')+'</div><p class="muted">Bài làm vẫn lưu trên thiết bị. Đồng bộ khi bắt đầu, trong lúc trả lời (tối đa khoảng một lần mỗi 45 giây) và khi nộp bài. Mất mạng có thể đồng bộ lại sau.</p>';
 document.getElementById('pairBack').onclick=home;
 if(validCode(code)){
 document.getElementById('copyPair').onclick=async()=>{try{await navigator.clipboard.writeText(code);syncLabel('Đã sao chép mã.')}catch{document.getElementById('pairCode').select();syncLabel('Hãy sao chép mã đã chọn.')}};
 document.getElementById('syncPair').onclick=()=>syncNow();
 document.getElementById('disablePair').onclick=async()=>{if(!await askConfirmation('Tắt chia sẻ và xóa dữ liệu trên máy chủ? Bài làm trên thiết bị vẫn giữ nguyên.'))return;clearTimeout(syncTimer);if(syncBusy){syncLabel('Đang đồng bộ, hãy thử lại sau khi hoàn tất.');return}try{await familyRequest('DELETE',code);write('family-child','');write('family-status','');childPair()}catch(e){syncLabel('Chưa xóa được: '+e.message)}};
 }else document.getElementById('enablePair').onclick=()=>{write('family-child',newCode());childPair();queueSync(true)};
}


const DEFAULT_MIN={toan:40,viet:60,khoa:35,su:35,cong:35,anh:35};
const MINUTES=[15,20,25,30,35,40,45,50,60,75,90];
let deadline=0,limitMinutes=0,activeAssignment=null;
function examNow(assignment=activeAssignment){return Date.now()+(assignment?.clockOffset||0)}
function validMin(n,f){return MINUTES.includes(+n)?+n:f}
function timeOptions(n){return MINUTES.map(v=>'<option value="'+v+'" '+(v===n?'selected':'')+'>'+v+' phút</option>').join('')}
function remaining(ms){let s=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
function recordFor(s,e,i,qs,a,start,end,min,expired,assignment=null){return {sid:s.id,index:i,name:s.name,title:e.title,score:qs.reduce((v,q,j)=>v+(isRight(q,a[j])?q.pts:0),0),max:qs.filter(isAuto).reduce((v,q)=>v+q.pts,0),date:new Date(end).toLocaleDateString('vi-VN'),finished:end,elapsed:Math.max(0,end-start),answers:{...a},limitMinutes:min,expired:!!expired,assignmentId:assignment?.id||null}}
function sweepExpired(){
 let hist=safeHistory(read('history',[])),changed=false;
 for(const s of BANK)for(let i=0;i<s.exams.length;i++){let k=s.id+'-'+i,d=read(k,null);if(!s.exams[i].text&&!s.exams[i].items)continue;if(!d?.deadline||examNow(d.assignment)<d.deadline)continue;if(!done&&subject?.id===s.id&&exam?.index===i&&document.getElementById('time'))continue;const rec=recordFor(s,s.exams[i],i,make(s,s.exams[i]),d.draft||{},d.start,d.deadline,d.limitMinutes,true,d.assignment);hist.push(rec);if(!write('history',hist.slice(-100))){hist.pop();continue}rememberCompleted(rec);try{localStorage.removeItem(PREFIX+k)}catch{}changed=true}
 if(changed){write('history',hist.slice(-100));queueSync(true);queueFamily(true)}
}


function answerText(s,e,q){
 if(isAuto(q))return q.kind==='mc'?q.correct+'. '+q.opts[letters.indexOf(q.correct)]:String(q.correct);
 if(q.answer)return q.answer;
 if(q.label==='Tập làm văn')return 'Bám đúng đề, có mở bài, thân bài, kết bài; diễn đạt rõ ràng, đúng chính tả. Không có một đáp án duy nhất.';
 if(s.id==='anh'){let m=e.key.match(/Writing 24–26 \(ví dụ\):\s*([\s\S]*?)\nSpeaking:/);if(m&&/^(24|25|26)$/.test(q.label))return m[1].split('|')[+q.label-24]?.replace(/\n/g,' ').trim()||'Câu trả lời phù hợp với bản thân.';if(q.label==='Speaking')return e.key.match(/Speaking:\s*([\s\S]*?)\nListening script/)?.[1]||'Trả lời đúng nội dung, dễ hiểu.'}
 const n=q.label.match(/\d+/)?.[0];
 if(q.label.startsWith('Bài')&&n){let m=e.key.match(new RegExp('Bài '+n+':\\s*([\\s\\S]*?)(?=Bài \\d+:|$)'));if(m)return m[1].trim()}
 if(n){let m=e.key.match(new RegExp('(?:^|[;\\s])'+n+'\\.\\s*([\\s\\S]*?)(?=\\s+\\d+\\.\\s|$)'));if(m)return m[1].trim().replace(/;$/,'')}
 return 'Xem đáp án toàn đề bên dưới; câu mở có thể có nhiều cách trả lời.';
}

function teachingGuide(s,e,q){
 const p=(q.prompt||'').replace(/\s+/g,' ').trim(), low=p.toLowerCase(), a=answerText(s,e,q), ans=a.replace(/^[A-D]\.\s*/,'').trim(), al=ans.toLowerCase(), all=make(s,e);
 const fmt=n=>Number(n).toLocaleString('vi-VN'), num=x=>Number(String(x).replace(/\s/g,'')), findNums=x=>[...x.matchAll(/\d+(?:[ \u00a0]\d{3})*/g)].map(m=>num(m[0]));
 const g=(knowledge,ask,steps,note='')=>({knowledge,ask,steps:Array.isArray(steps)?steps:[steps],note,specific:true});
 if(s.id==='toan'){
  let m;
  if((m=p.match(/số gồm (\d+) triệu,\s*(\d+) chục nghìn và (\d+) đơn vị/i))){const [x,y,z]=m.slice(1).map(Number);return g('1 triệu = 1 000 000; 1 chục nghìn = 10 000.','Mỗi chữ số nằm ở hàng nào? Những hàng không được nêu viết số gì?',[x+' × 1 000 000 = '+fmt(x*1e6),y+' × 10 000 = '+fmt(y*1e4),fmt(x*1e6)+' + '+fmt(y*1e4)+' + '+z+' = '+fmt(x*1e6+y*1e4+z)],'Viết 0 ở các hàng còn thiếu.');}
  if((m=p.match(/chữ số hàng chục nghìn của số ([\d ]+)/i))){let n=num(m[1]),d=Math.floor(n/10000)%10;return g('Từ phải sang trái: đơn vị, chục, trăm, nghìn, chục nghìn, trăm nghìn.','Con đếm từ chữ số ngoài cùng bên phải đến vị trí thứ năm nhé.',[fmt(n)+' → chữ số thứ 5 từ phải là '+d+'.','Chọn chữ số '+d+', không phải giá trị '+fmt(d*10000)+'.']);}
  if((m=p.match(/số liền (sau|trước) của ([\d ]+)/i))){let n=num(m[2]),d=m[1]==='sau'?1:-1;return g('Số liền sau hơn 1; số liền trước kém 1.','Con cần cộng hay trừ 1?',fmt(n)+(d===1?' + 1 = ':' − 1 = ')+fmt(n+d));}
  if((m=p.match(/bé nhất.*làm tròn đến hàng (trăm|nghìn) được ([\d ]+)/i))){let u=m[1]==='trăm'?100:1000,n=num(m[2]);return g('Chữ số ở hàng ngay bên phải từ 5 trở lên thì làm tròn lên.','Tìm mốc thấp nhất vẫn được làm tròn lên '+fmt(n)+'.',[fmt(u)+' : 2 = '+fmt(u/2),fmt(n)+' − '+fmt(u/2)+' = '+fmt(n-u/2),'Số ngay trước đó là '+fmt(n-u/2-1)+' nên làm tròn xuống.']);}
  if((m=p.match(/làm tròn số ([\d ]+) đến hàng (nghìn|trăm|chục)/i))){let n=num(m[1]),u={nghìn:1000,trăm:100,chục:10}[m[2]],d=Math.floor(n/(u/10))%10;return g('Xét chữ số ngay bên phải hàng cần làm tròn.','Chữ số đó nhỏ hơn 5 hay từ 5 trở lên?',['Số '+fmt(n)+' có chữ số cần xét là '+d+'.',d>=5?'Tăng hàng cần làm tròn thêm 1.':'Giữ nguyên hàng cần làm tròn.','Thay các hàng phía sau bằng 0: '+fmt(Math.round(n/u)*u)+'.']);}
  if(/thứ tự từ (bé đến lớn|lớn đến bé)/i.test(p)){
   if(/tấn|tạ|kg/.test(low)){const list=p.split(':').at(-1).split(';').map(v=>v.trim().replace(/\.$/,''));const mass=v=>[...v.matchAll(/([\d ]+)\s*(tấn|tạ|yến|kg)/g)].reduce((n,m)=>n+num(m[1])*({tấn:1000,tạ:100,yến:10,kg:1}[m[2]]),0);if(list.length>1)return g('Đổi tất cả về kg: 1 tấn = 1 000 kg; 1 tạ = 100 kg.','Con đổi từng số đo trước, rồi so sánh số kg.',[...list.map(v=>v+' = '+fmt(mass(v))+' kg'), 'Xếp theo yêu cầu: '+list.slice().sort((a,b)=>mass(b)-mass(a)).join('; ')+'.']);}
   let ns=findNums(p);return g('So sánh từ hàng lớn nhất; nếu bằng nhau mới xét hàng tiếp theo.','Con tìm số nhỏ nhất rồi gạch bỏ, tiếp tục với các số còn lại.','Thứ tự: '+ns.sort((x,y)=>/bé đến lớn/.test(low)?x-y:y-x).map(fmt).join(' ; ')+'.');
  }
  if((m=p.match(/(\d+)\s*tấn(?:\s*(\d+)\s*tạ)?\s*bằng bao nhiêu/i))){let x=+m[1],y=+(m[2]||0);return g('1 tấn = 1 000 kg; 1 tạ = 100 kg.','Đổi riêng tấn và tạ rồi cộng.',[x+' × 1 000 = '+fmt(x*1000)+' kg',y+' × 100 = '+fmt(y*100)+' kg','Cộng được '+fmt(x*1000+y*100)+' kg.']);}
  if((m=p.match(/(\d+)\s*giờ\s*(\d+)\s*phút/i))){let x=+m[1],y=+m[2];return g('1 giờ = 60 phút.','Đổi số giờ thành phút rồi cộng số phút lẻ.',[x+' × 60 = '+x*60+' phút',x*60+' + '+y+' = '+(x*60+y)+' phút.']);}
  if(/thế kỉ/.test(low))return g('1 thế kỉ = 100 năm.','Con nhớ 10 năm là một thập kỉ, 10 thập kỉ là bao nhiêu năm?','10 × 10 = 100 năm.');
  if(/m² bằng bao nhiêu dm²/.test(low))return g('1 m = 10 dm. Đổi diện tích phải đổi cả hai chiều.','Vẽ hình vuông cạnh 1 m; mỗi cạnh có 10 dm.','10 × 10 = 100 dm².');
  if(/đơn vị đo góc/.test(low))return g('Góc được đo bằng độ (°).','Thước đo góc có các vạch ghi số độ.','Phân biệt độ đo góc với mét đo độ dài và kg đo khối lượng.');
  if(/đơn vị đo diện tích/.test(low))return g('Diện tích đo phần mặt phẳng bằng đơn vị vuông.','Hình vuông cạnh 1 m có diện tích bao nhiêu?','1 m × 1 m = 1 m², vì vậy chọn đơn vị m².');
  if(/thước đo góc|góc đỉnh b/.test(low)){return g('Đo góc bằng thước đo độ; góc vuông bằng 90°.','Đặt tâm thước vào đỉnh B, vạch 0° trùng một cạnh; đọc theo cạnh còn lại. Làm tương tự với C.',[q.diagram?.angle?'Góc B theo hình là '+q.diagram.angle+'°; góc C = 180° − '+q.diagram.angle+'° = '+(180-q.diagram.angle)+'°.':'Đo lần lượt góc B và C trên hình của đề.','Nhận ra cạnh đứng và cạnh ngang tại A, D tạo góc vuông.'],'Không đo chiều dài cạnh thay cho số đo góc.');}
  if((m=p.match(/góc có số đo (\d+)°/i))){let d=+m[1];return g('Góc nhọn < 90°; góc vuông = 90°; góc tù > 90° và < 180°; góc bẹt = 180°.','So sánh '+d+'° với 90° và 180°.','Góc '+d+'° là '+(d<90?'góc nhọn':d===90?'góc vuông':d<180?'góc tù':'góc bẹt')+'.');}
  if(/góc vuông có số đo/.test(low))return g('Hai cạnh vuông góc tạo góc vuông.','Dùng góc của ê-ke để minh họa.','Góc vuông bằng 90°.');
  if(/hình thoi|hình bình hành|hình vuông|bốn góc vuông/.test(low)&&!/diện tích|chu vi/.test(low)){const what=/hình thoi/.test(low)?'Hình thoi có bốn cạnh bằng nhau.':/hình bình hành/.test(low)?'Hình bình hành có hai cặp cạnh đối song song.':/hình vuông/.test(low)?'Hình vuông có bốn cạnh bằng nhau và bốn góc vuông.':'Hình chữ nhật có bốn góc vuông, hai cặp cạnh đối bằng nhau.';return g(what,'Con nhìn các cạnh và góc, không chỉ nhìn hình xoay theo hướng nào.','Đối chiếu các hình hoặc phương án với đặc điểm trên; chọn '+ans+'.');}
  if(/chiều dài|chiều rộng|chu vi|diện tích/.test(low)){
   let src=p,mm=src.match(/(?:chiều rộng|rộng)\s*(\d+)\s*(dm|m|cm),\s*(?:chiều dài|dài) hơn (?:chiều rộng|rộng)\s*(\d+)\s*(?:dm|m|cm)/i);
   if(!mm&&/sân trên/.test(low)){src=all.find(x=>/dài hơn chiều rộng/.test(x.prompt||''))?.prompt||p;mm=src.match(/(?:chiều rộng|rộng)\s*(\d+)\s*(dm|m|cm),\s*(?:chiều dài|dài) hơn (?:chiều rộng|rộng)\s*(\d+)/i);}
   if(mm){let w=+mm[1],u=mm[2],d=+mm[3],l=w+d,steps=['Chiều dài: '+w+' + '+d+' = '+l+' '+u+'.'];if(/chu vi/.test(low))steps.push('Chu vi: ('+l+' + '+w+') × 2 = '+2*(l+w)+' '+u+'.');if(/diện tích/.test(low))steps.push('Diện tích: '+l+' × '+w+' = '+l*w+' '+u+'².');return g('Chiều dài = chiều rộng + phần hơn; chu vi = (dài + rộng) × 2; diện tích = dài × rộng.','Con vẽ hình chữ nhật, ghi chiều rộng và phần dài hơn trước.',steps,'Chu vi dùng '+u+', diện tích dùng '+u+'².');}
   mm=p.match(/(?:chiều dài|dài)\s*(\d+)\s*(dm|m|cm),\s*(?:chiều rộng|rộng)\s*(\d+)\s*(dm|m|cm)/i);if(mm){let l=+mm[1],w=+mm[3];return g('Diện tích hình chữ nhật bằng chiều dài nhân chiều rộng.','Con đã có hai cạnh cùng đơn vị chưa?',''+l+' × '+w+' = '+l*w+' '+mm[2]+'².','Không dùng công thức chu vi.');}
  }
  if(/thuận tiện/i.test(p)){let expr=p.match(/\d+(?:\s*\+\s*\d+)+/);if(expr){let ns=findNums(expr[0]),pairs=[];for(let i=0;i<Math.floor(ns.length/2);i++)pairs.push('('+ns[i]+' + '+ns[ns.length-1-i]+') = '+(ns[i]+ns[ns.length-1-i]));return g('Đổi chỗ, nhóm các số hạng để tạo những tổng bằng nhau.','Ghép số đầu với số cuối, rồi ghép tiếp vào giữa.',[...pairs,'Cộng các nhóm được '+fmt(ns.reduce((n,x)=>n+x,0))+'.']);}}
  if((m=p.match(/(?:nếu|với)\s*([ax])\s*=\s*([\d ]+)[, ]*(?:thì\s*)?giá trị của (?:biểu thức )?(.+?)\s*là/i))){let x=num(m[2]),ex=m[3].trim(),v=ex.replace(new RegExp('\\b'+m[1]+'\\b','g'),String(x));let t=v.match(/([\d ]+)\s*[×x]\s*([\d ]+)/);return g('Thay chữ bằng giá trị đã cho, thực hiện phép nhân trước cộng/trừ.','Con thay '+m[1]+' bằng '+fmt(x)+' rồi khoanh phép nhân.', ['Biểu thức trở thành '+v+'.',...(t?['Tính '+t[1].trim()+' × '+t[2].trim()+' = '+fmt(num(t[1])*num(t[2]))+'.']:[]),'Tính phép cộng hoặc trừ còn lại, được '+ans+'.']);}
  if((m=p.match(/([\d ]+)\s*([+−–×:])\s*([\d ]+)/))){let x=num(m[1]),y=num(m[3]),op=m[2],z=op==='+'?x+y:op==='×'?x*y:op===':'?x/y:x-y;const st=[];if(op==='+'||op==='−'||op==='–'){let aa=String(x).padStart(Math.max(String(x).length,String(y).length),'0'),bb=String(y).padStart(aa.length,'0'),carry=0;for(let i=aa.length-1;i>=0;i--){let a=+aa[i],b=+bb[i],prev=carry,v=op==='+'?a+b+prev:a-b-prev;carry=op==='+'?Math.floor(v/10):v<0?1:0;st.push('Hàng '+(['đơn vị','chục','trăm','nghìn','chục nghìn','trăm nghìn','triệu'][aa.length-1-i]||'tiếp theo')+': '+a+(op==='+'?' + ':' − ')+b+(prev?(op==='+'?' + 1 nhớ':' − 1 đã mượn'):'')+' = '+v+(v<0?' (mượn 1, viết '+(v+10)+')':carry&&op==='+'?' (viết '+v%10+', nhớ 1)':'')+'.');}}
   else if(op==='×'){let c=0;for(const digit of String(x).split('').reverse()){let n=+digit*y+c;st.push(digit+' × '+y+(c?' + '+c+' nhớ':'')+' = '+n+'; viết '+n%10+', nhớ '+Math.floor(n/10)+'.');c=Math.floor(n/10);}if(c)st.push('Viết phần nhớ còn lại '+c+'.');}
   else{let rem=0;for(const digit of String(x)){let v=rem*10+Number(digit),d=Math.floor(v/y);if(!st.length&&d===0){rem=v;continue;}rem=v-d*y;st.push(v+' : '+y+' được '+d+', dư '+rem+'.');}}
   return g('Đặt tính '+fmt(x)+' '+op+' '+fmt(y)+'; '+(op===':'?'chia từ trái sang phải.':'tính từ phải sang trái.'),'Con viết thẳng hàng, thực hiện từng hàng và kiểm tra số nhớ.',[...st,'Kết quả: '+fmt(z)+'.'],'Kiểm tra lại bằng phép tính ngược nếu có thể.');}
 }
 if(s.id==='anh'){
  let info=all.filter(x=>x.kind==='info'), audio=info.find(x=>x.audio)?.audio||'', n=Number(q.label?.match(/\d+/)?.[0]);
  if(/clock matches/.test(low)){let t=info.find(x=>x.clocks)?.clocks?.[q.correct];return g('Kim ngắn chỉ giờ, kim dài chỉ phút. o’clock = 00; fifteen = 15; thirty = 30; forty-five = 45.','Cho con nghe lại câu số '+n+' rồi chỉ vị trí hai kim.',[t?'Lời nghe: '+t.join(' ')+'.':'Nghe cụm từ chỉ giờ và phút.','Chọn đồng hồ '+ans.replace('Clock ','')+' có giờ phù hợp.']);}
  if(/answer aloud|speaking|câu hỏi nói/.test(low+' '+q.label.toLowerCase()))return g('Hỏi đáp bằng câu ngắn, rõ ý; không yêu cầu giống hệt đáp án mẫu.','Lần lượt hỏi con bốn câu; chờ con tự trả lời.',['Where are you from? → I am from Viet Nam. (quê quán)','When is your birthday? → My birthday is in May. (tháng sinh)','What can you do? → I can swim. (khả năng)','What is your favourite subject? → My favourite subject is Maths. (môn yêu thích)'],'Đây là ví dụ, chấp nhận thông tin thật của con và cách diễn đạt đúng.');
  if(p.includes(' / ')){let rule=/from/i.test(p)?'I + am + from + tên nước.':/birthday/i.test(p)?'My birthday + is + in + tháng.':'Can + you + động từ nguyên mẫu + ?';return g(rule,'Tìm chủ ngữ hoặc từ để hỏi, rồi ghép các cụm còn lại.', ['Xếp theo mẫu: '+rule,'Câu hoàn chỉnh: '+ans],'Viết hoa chữ đầu, thêm dấu câu cuối.');}
  if(/___|……/.test(p)){
   let rule=/birthday|___ may/i.test(p)?'Dùng in trước tháng.':/___ you from|classrooms ___ there/.test(low)?'You và danh từ số nhiều đi với are.':/were you|yes, i ___/.test(low)?'Câu hỏi quá khứ với were; trả lời I was.':/can.*___/.test(low)?'Can + động từ nguyên mẫu; trả lời Yes, he/she can.':/time|at|get up/.test(low)?'Dùng at trước giờ, ví dụ at six thirty.':/favourite subject/.test(low)?'My favourite subject is + tên môn học.':/on sundays|___ football/.test(low)?'I + động từ chỉ hoạt động, ví dụ I play football.':/school.*city/.test(low)?'Dùng in the city để chỉ vị trí trong thành phố.':/subjects do you have/.test(low)?'I have + tên môn học.':/why.*art/.test(low)?'Like có thể đi với V-ing, ví dụ drawing.':/is your sports day/.test(low)?'Câu trả lời phủ định No, it isn’t.':/what ___ is it/.test(low)?'What day is it? hỏi thứ trong tuần.':'Xác định chủ ngữ và từ còn thiếu; đọc lại câu hoàn chỉnh.';
   return g(rule,'Con đọc phần trước và sau chỗ trống, thử nói cả câu.', ['Xác định mẫu câu: '+rule,'Đối chiếu với '+ans+'.'],'Với câu tự do, chấp nhận câu hợp nghĩa và đúng ngữ pháp.');
  }
  const keyRule=/where.*from/.test(low)?['Where ... from? hỏi đến từ nước nào.','Tìm tên nước hoặc cụm from.']:/what day/.test(low)?['What day? hỏi thứ trong tuần.','Tìm Monday, Tuesday... Sunday.']:/when.*birthday/.test(low)?['When ... birthday? hỏi tháng sinh nhật.','Tìm birthday và tên tháng.']:/what can/.test(low)?['What can ... do? hỏi khả năng.','Tìm can + hoạt động.']:/how old/.test(low)?['How old? hỏi tuổi.','Tìm số tuổi (years old).']:/what time/.test(low)?['What time? hỏi giờ.','Tìm giờ, dùng At + giờ khi trả lời.']:/how many/.test(low)?['How many? hỏi số lượng.','Tìm số lượng classrooms, libraries...']:/favourite subject/.test(low)?['Favourite subject là môn học yêu thích.','Tìm tên môn sau favourite subject.']:/where were/.test(low)?['Where were you yesterday? hỏi nơi đã ở hôm qua.','Trả lời I was at/in + nơi chốn.']:/what do you do/.test(low)?['What do you do on Sundays? hỏi hoạt động thường ngày.','Trả lời I + động từ chỉ hoạt động.']:null;
  if(/true|false/.test(al)){let passage=info.find(x=>/read and write|my name is/i.test(x.text||''))?.text||'';let term=/from/.test(low)?'from':/school is/.test(low)?'school is':/likes/.test(low)?'favourite subject':/sports day/.test(low)?'sports day':'';let line=passage.replace(/\n/g,' ').split(/(?<=[.!?])\s+/).find(x=>term&&x.toLowerCase().includes(term));return g('True = đúng với bài đọc; False = không đúng với bài đọc.','Con gạch dưới từ chỉ người, địa điểm, môn học hoặc thời gian trong câu.',[line?'Đọc câu trong bài: '+line:'Tìm câu trong bài đọc nói về cùng thông tin.','So sánh với nhận định: '+p,'Kết luận: '+ans+'.']);}
  if(keyRule){let line=n>=5&&n<=8?audio.match(new RegExp('Number '+n+'\\.\\s*.*?(?=Number \\d+\\.|$)'))?.[0]:'';if(!line&&audio&&q.label?.startsWith('Câu')){let term=/from/.test(low)?'from':/birthday/.test(low)?'birthday':/can/.test(low)?'can':/how old/.test(low)?'years old':/what time/.test(low)?'get up':/how many/.test(low)?'classrooms':/favourite/.test(low)?'favourite subject':/what day/.test(low)?'today':'';line=audio.split(/(?=Number \d+\.)/).find(x=>term&&x.toLowerCase().includes(term));}return g(keyRule[0],keyRule[1],[line?'Đối chiếu lời nghe: '+line.trim():keyRule[1],'Trả lời hoặc chọn '+ans+'.']);}
 }
 if(s.id==='viet'){
  if(/tập làm văn|viết (?:một )?(?:đoạn|bài) văn/.test(low+' '+q.label.toLowerCase()))return g('Bài văn kể việc cần có mở đầu, diễn biến, kết quả và cảm nghĩ.','Con chọn đúng một đề; kể miệng việc đã xảy ra trước khi viết.',['Mở đầu: giới thiệu ai, ở đâu, lúc nào và việc gì.','Diễn biến: kể 2–3 việc theo trình tự; dùng từ trước hết, sau đó, cuối cùng.','Kết quả: nêu việc kết thúc thế nào và con cảm thấy ra sao.','Đọc lại, kiểm tra câu đủ ý, chữ hoa, dấu câu và yêu cầu số câu nếu đề có.'],'Không chép một bài mẫu; nếu đề yêu cầu tưởng tượng, kể bằng ngôi “em” của nhân vật.');
  if(/viết hoa|tên riêng/.test(low))return g('Tên người, tên địa lí Việt Nam viết hoa chữ cái đầu mỗi tiếng; tên cơ quan, trường học viết hoa theo quy tắc tên tổ chức.','Con khoanh các tên người, nơi chốn và tên trường trong câu.',['Tách tên riêng khỏi từ chỉ loại như bạn, thành phố.','Viết lại từng tên: '+ans+'.','Đọc lại để kiểm tra chữ hoa; không viết hoa mọi từ trong câu.']);
  if(/danh từ|động từ|tính từ/.test(low)){let k=/động từ/.test(low)?'Động từ chỉ hoạt động hoặc trạng thái, ví dụ đọc, chạy.':/tính từ/.test(low)?'Tính từ chỉ đặc điểm, tính chất, màu sắc hoặc trạng thái, ví dụ xanh, đẹp.':'Danh từ gọi tên người, vật, hiện tượng; danh từ riêng là tên riêng.';return g(k,'Con hỏi từ này gọi tên ai/cái gì, chỉ việc làm hay đặc điểm?',['Xét từng từ trong câu hoặc phương án.','Phân loại theo yêu cầu: '+ans+'.'],'Đừng nhầm cả cụm từ với một từ chỉ hoạt động hoặc đặc điểm.');}
  if(/dấu gạch ngang/.test(low))return g('Dấu gạch ngang đầu dòng có thể đánh dấu lời thoại, ý liệt kê; giữa các tên có thể nối liên danh.','Con quan sát dấu nằm ở đầu lời nói, đầu ý liệt kê hay giữa các tên.',['Đối chiếu vị trí và nội dung sau dấu.','Kết luận theo ngữ cảnh của đề: '+ans+'.']);
  if(/em sẽ|em có thể|nếu là|nếu tham gia|nếu nhặt/.test(low))return g('Câu hỏi vận dụng: nêu việc làm cụ thể, phù hợp và an toàn.','Con tưởng tượng mình ở trong tình huống đó: ai cần giúp và con làm được gì?',['Nêu hành động đầu tiên con sẽ làm.','Giải thích hành động giúp ích ra sao.','Có thể tham khảo các ý: '+ans+'.'],'Chấp nhận ý khác hợp lí; nếu đề yêu cầu 2–3 câu, viết thành câu hoàn chỉnh.');
  const passage=all.filter(x=>x.kind==='info').map(x=>x.text||'').filter(x=>x.length>150&&!/KIỂM TRA VIẾT/i.test(x)).join(' ');
  const norm=x=>x.toLowerCase().replace(/[^\p{L}\p{N} ]/gu,' ').replace(/\s+/g,' ').trim();
  const words=x=>new Set(norm(x).split(' ').filter(w=>w.length>=3&&!['các','những','người','được','trong','nào','này','điều','câu','chuyện','đâu','thế','thứ','trước','sau'].includes(w)));
  const target=words(/^(có|không|thứ nhất|thứ hai|thứ ba|thứ tư)$/i.test(ans)?p:ans+' '+p);
  const sentences=passage.replace(/\s+/g,' ').split(/(?<=[.!?])\s+/);let best='',score=0;for(const line of sentences){const hits=[...words(line)].filter(w=>target.has(w)).length;if(hits>score&&line.length<500){best=line;score=hits;}}
  let kind=/thứ nhất|thứ hai|thứ ba|thứ tư/.test(al)?'Sắp xếp sự việc theo trình tự xảy ra.':/^(có|không)$/.test(al)?'Đối chiếu xem sự việc có thật sự xuất hiện trong bài đọc.':/người như thế nào|đức tính|phẩm chất|nhắc em/.test(low)?'Suy ra phẩm chất hoặc bài học từ hành động của nhân vật.':'Tìm chi tiết trong bài đọc, không suy đoán ngoài văn bản.';
  return g(kind,'Con đọc câu hỏi, gạch dưới tên nhân vật và từ chỉ việc cần tìm.',[score>=2&&best?'Đọc lại đoạn có chi tiết liên quan: “'+best+'”':'Đọc lại đoạn nói về sự việc trong câu hỏi.',/^(không|sai)$/.test(al)?'Kiểm tra toàn bài xem nhận định có xuất hiện đúng như vậy không.':'Đối chiếu chi tiết và giải thích bằng lời của con.','Kết luận/gợi ý: '+ans+'.']);
 }

 // Question-specific explanations for special cases and repeated curriculum facts.
 if(s.id==='khoa'){
  if(/xa nguồn âm/i.test(p))return g('Âm nghe thường yếu dần khi càng xa nguồn phát.','Con đứng gần người nói rồi lùi xa dần; âm nghe thay đổi ra sao?','Càng xa, năng lượng âm lan ra nhiều phía nên âm nghe nhỏ hơn; chọn yếu đi.');
  if(/con gà có thể ăn/i.test(p))return g('Gà ăn tạp: có thể ăn hạt, giun và một số thức ăn khác.','Con nhớ gà thường bới đất tìm gì?','Hạt cung cấp chất dinh dưỡng; giun cũng là thức ăn phù hợp. Chọn hạt và giun.');
  if(/không khí trong suốt|không khí có ở đâu/i.test(p))return g('Không khí trong suốt, có ở xung quanh chúng ta và trong nhiều khoảng trống.','Con thử quạt tay hoặc thổi vào túi rỗng để nhận biết không khí.','Không nhìn thấy bằng mắt không có nghĩa là không có không khí. Kết luận: '+ans+'.');
  if(/nước sạch có mùi thơm/i.test(p))return g('Nước tinh khiết không màu, không mùi, không vị.','Nước có mùi thơm có phải tính chất vốn có của nước không?','Mùi thơm thường do chất khác hòa vào nước, nên nhận định là sai.');
  if(/thí nghiệm chứng tỏ không khí có thể chiếm chỗ/i.test(p))return g('Không khí chiếm chỗ dù mắt không nhìn thấy.','Con dự đoán giấy trong cốc úp xuống nước có bị ướt không?',['Vo giấy khô, đặt sát đáy một cốc.','Úp thẳng cốc vào chậu nước, không nghiêng.','Nhấc cốc lên, giấy vẫn khô vì không khí trong cốc ngăn nước vào.','Nếu nghiêng cốc, bọt khí thoát ra và nước có thể vào.']);
  if(/cốc nước đá.*giọt nước ngoài/i.test(p))return g('Hơi nước trong không khí gặp bề mặt lạnh sẽ ngưng tụ thành nước lỏng.','Cốc không bị thủng mà bên ngoài vẫn có nước, nước đến từ đâu?',['Không khí xung quanh chứa hơi nước.','Thành cốc lạnh làm hơi nước ngưng tụ thành giọt.','Giọt nước không phải do nước đá thấm xuyên qua thành cốc.']);
  if(/thắp đèn.*thanh long/i.test(p))return g('Thời gian chiếu sáng có ảnh hưởng đến sự ra hoa của thanh long.','Con nghĩ vì sao người trồng bật đèn cả ban đêm?','Chiếu sáng bổ sung kéo dài thời gian nhận ánh sáng, có thể kích thích thanh long ra hoa trái vụ.');
  if(/nước đục.*cặn/i.test(p))return g('Để lắng giúp hạt nặng chìm xuống; lọc giữ lại cặn rắn.','Nếu nước có đất cát, con sẽ làm gì trước?',['Để yên cho cặn lắng.','Gạn phần nước phía trên và cho qua dụng cụ lọc phù hợp.'],'Nước bớt đục chưa chắc uống được.');
  if(/quần áo.*mau khô/i.test(p))return g('Bay hơi là chuyển từ nước lỏng thành hơi; nhiệt và luồng không khí có thể làm bay hơi nhanh hơn.','Con so sánh áo phơi trong phòng kín với áo phơi ngoài nắng, gió.','Nắng làm nước ấm hơn, gió đưa hơi nước đi; nước trên áo bay hơi nhanh hơn nên áo mau khô.');
  if(/rễ|bộ phận nào hút nước/.test(low)&&/hút nước|chất khoáng/.test(low))return g('Rễ cây hút nước và chất khoáng từ đất.','Con xem phần nào của cây nằm trong đất?','Nước và chất khoáng được rễ hút, rồi vận chuyển đến thân và lá.');
  if(/nhiệt truyền từ cốc/.test(low))return g('Nhiệt truyền từ vật có nhiệt độ cao hơn sang vật có nhiệt độ thấp hơn.','Cốc nước nóng hay tay con nóng hơn?','Cốc truyền nhiệt sang tay, làm tay cảm thấy nóng. Không thử với nước quá nóng.');
  if(/lá.*trao đổi khí|thực vật trao đổi khí/.test(low))return g('Lá có các lỗ khí nhỏ giúp trao đổi khí với môi trường.','Bộ phận nào của cây thường có nhiều lá tiếp xúc với không khí?','Chọn lá; đây là bộ phận trao đổi khí chủ yếu ở thực vật.');
 }
 if(s.id==='su'){
  if(/chùa hương/.test(low))return g('Lễ hội Chùa Hương diễn ra tại khu di tích Hương Sơn, Hà Nội; Đền Hùng gắn với Phú Thọ.','Con phân biệt hai lễ hội theo địa điểm.','Nhận định Chùa Hương ở Phú Thọ là sai.');
  if(/người việt cổ.*nhà sàn/.test(low))return g('Cư dân Việt cổ sống trong môi trường nhiều sông ngòi; nhà sàn và thuyền là hình thức cư trú, đi lại quen thuộc.','Vì sao nhà sàn và thuyền phù hợp với nơi có nhiều nước?','Nhà sàn giúp thích ứng với môi trường ẩm, thuyền giúp di chuyển trên sông. Theo đáp án đề, nhận định đúng.');
  if(/nối thông tin ở cột a/.test(low)){let pairs=ans.match(/\d+\s*[–-]\s*[a-d]/gi)||[];return g('Bài nối cột kiểm tra mối liên hệ giữa hai dữ kiện, không yêu cầu nối theo thứ tự chữ cái.','Con đọc từng dòng bên trái, tìm thông tin bên phải cùng chủ đề rồi loại bỏ lựa chọn đã dùng.',pairs.length?pairs.map(x=>'Đối chiếu cặp '+x+' trong hai cột; nói thành một câu đầy đủ về mối liên hệ.'):[ans],'Hãy yêu cầu con nói lý do của từng cặp, không chỉ ghi kí hiệu.');}
  if(/điền.*(?:…|……)/.test(low)){return g('Mỗi chỗ trống phải phù hợp cả nội dung lịch sử, địa lí và ngữ pháp của câu.','Đọc hết đoạn trước, xác định chỗ nào cần người, địa danh, năm hoặc thuật ngữ.',ans.split(/;\s*/).map((x,i)=>'Chỗ trống '+(i+1)+': '+x+'.'),'Đọc lại đoạn sau khi điền để kiểm tra thứ tự.');}
  if(/đê ven sông/.test(low))return g('Đê là công trình ngăn nước sông tràn vào khu vực cần bảo vệ.','Khi mưa lớn, mực nước sông dâng cao, điều gì có thể xảy ra?','Đê hạn chế nước lũ tràn vào đồng ruộng và khu dân cư.');
  if(/phú sa|phù sa.*hệ thống sông/.test(low))return g('Phù sa là vật liệu do dòng sông mang theo và bồi đắp.','Con nhớ hai hệ thống sông lớn bồi đắp Đồng bằng Bắc Bộ.','Sông Hồng và sông Thái Bình bồi đắp đồng bằng qua thời gian.');
 }
 if(s.id==='cong'){
  if(/^\d(?:[–-]\d){2}$/.test(p))return g('Thao tác 3 tạo hốc; thao tác 1 đặt cây và lấp giá thể; thao tác 2 ấn nhẹ quanh gốc.','Con có đặt cây vào hốc khi hốc chưa được tạo không?',['Phải tạo hốc trước (3).','Sau đó đặt cây và lấp giá thể (1).','Cuối cùng ấn nhẹ quanh gốc (2).','Thứ tự đúng 3–1–2; so với '+p+' thì '+ans+'.']);
  if(/lá cây bị sâu nhiều/.test(low))return g('Sâu có thể ăn lá và làm cây suy yếu. Trẻ em không tự phun thuốc bảo vệ thực vật.','Con quan sát dấu sâu rồi báo ai để được hướng dẫn?','Báo người lớn, để người có hiểu biết xử lí phù hợp và an toàn.');
  if(/chậu cây bị nghiêng/.test(low))return g('Chậu nghiêng có thể đổ, làm hỏng cây hoặc gây nguy hiểm.','Con tìm nơi bằng phẳng và chắc chắn để đặt chậu.','Đặt chậu đứng vững; nhờ người lớn nếu chậu nặng.');
  if(/sắp xếp các thao tác/.test(low)){let options=[...p.matchAll(/([A-C])\.\s*(.*?)(?=;\s*[A-C]\.|$)/g)];let order=[...ans.matchAll(/[A-C]/g)].map(m=>m[0]);return g('Thao tác trồng cây phải theo thứ tự chuẩn bị, đặt/gieo, lấp hoặc phủ, tưới.','Con tìm bước nào cần làm trước để bước tiếp theo thực hiện được.',order.map((k,i)=>'Bước '+(i+1)+': '+(options.find(x=>x[1]===k)?.[2]||k).replace(/\.$/,'')+'.'),'Đối chiếu thứ tự '+ans+'.');}
  if(/điền từ thích hợp/.test(low))return g('Dựa vào các thao tác và đặc điểm cây trồng đã học.','Con đọc cả câu, nghĩ xem từ nào chỉ đúng vật liệu, hành động hoặc mùa.',ans.split(/;\s*/).map((x,i)=>'Ô/nhóm ô '+(i+1)+': '+x+'.'),'Đọc lại câu đầy đủ, tránh đảo thứ tự.');
  if(/hạt nhỏ.*phủ/.test(low))return g('Hạt nhỏ cần lớp phủ mỏng phù hợp để mầm dễ mọc lên.','Nếu phủ đất quá dày, mầm non có dễ xuyên lên không?','Phủ nhẹ một lớp giá thể phù hợp với kích thước hạt rồi tưới nhẹ.');
  if(/cỏ dại/.test(low))return g('Cỏ dại cạnh tranh nước, ánh sáng và dinh dưỡng với cây trồng.','Con nhổ cỏ thế nào để không làm bật rễ cây chính?','Nhổ nhẹ nhàng, giữ gốc cây trồng, dọn cỏ đúng chỗ.');
  if(/nắng nóng|lúc nào.*tưới/.test(low))return g('Tưới lúc mát giúp hạn chế nước bay hơi nhanh.','So sánh thời tiết sáng sớm, giữa trưa và chiều mát.','Chọn sáng sớm hoặc chiều mát; kiểm tra đất và nhu cầu cây trước khi tưới.');
 }

 const rules={
 khoa:[
 [/chuyển thể|nóng chảy|đông đặc|ngưng tụ|bay hơi|thể khí|nước đá|mau khô/, 'Nước có ba thể: rắn, lỏng, khí. Rắn → lỏng: nóng chảy; lỏng → khí: bay hơi; khí → lỏng: ngưng tụ; lỏng → rắn: đông đặc.','Hỏi con nước ở thể nào lúc đầu và thể nào sau đó.','Xác định chiều chuyển thể, chú ý nóng lên hay lạnh đi. Quần áo khô vì nước bay hơi, giọt ngoài cốc lạnh do hơi nước trong không khí ngưng tụ.'],
 [/nhiệt kế|nhiệt độ|truyền nhiệt|dẫn nhiệt|khăn dày|nồi ấm|nóng hơn/, 'Nhiệt truyền từ vật nóng sang vật lạnh hơn. Nhiệt kế đo nhiệt độ; kim loại thường dẫn nhiệt tốt, vải dẫn nhiệt kém.','Con so sánh vật nào nóng hơn, dùng vật nào để đo hoặc cách nhiệt?','Nếu cần đo, dùng nhiệt kế; nếu cần bảo vệ tay, chọn vật dẫn nhiệt kém.'],
 [/âm thanh|tiếng ồn|thính giác|loa|tiếng gõ|mặt trống|rung động|xa người nói/, 'Âm do vật rung tạo ra, truyền qua chất rắn, lỏng, khí; thường yếu dần khi xa nguồn. Tiếng quá lớn có thể hại tai.','Cho con quan sát mặt trống rung hoặc nghe tiếng gõ qua mặt bàn.','Xác định nguồn rung, môi trường truyền âm hoặc cách bảo vệ tai theo yêu cầu.'],
 [/nguồn sáng|tự phát sáng|ánh sáng truyền|cản ánh sáng|bóng của|tấm gương|kính trong/, 'Vật phát sáng tự tạo ánh sáng; vật khác chỉ phản xạ ánh sáng. Kính trong cho ánh sáng đi qua; bóng xuất hiện khi vật cản sáng.','Con có thấy vật tự sáng trong tối không? Nếu chiếu đèn vào vật, ánh sáng có đi qua không?','Phân biệt tự phát sáng, truyền sáng, phản xạ và cản sáng.'],
 [/bảo vệ mắt|đọc sách|an toàn cho mắt|mắt khi học|ánh sáng quá/, 'Mắt cần ánh sáng vừa đủ, khoảng cách đọc phù hợp và nghỉ ngơi. Ánh sáng quá mạnh hoặc quá yếu có thể gây khó chịu.','Con thử đọc ở nơi tối và nơi đủ sáng, nơi nào dễ nhìn hơn?','Chọn nơi đủ sáng, tránh nhìn trực tiếp nguồn sáng mạnh và nghỉ mắt định kì.'],
 [/ô nhiễm|nước thải|nước ao|nước đục|bảo vệ nguồn nước|tiết kiệm nước|xả rác/, 'Chất thải, hóa chất và vi sinh vật có thể làm nước hoặc không khí ô nhiễm; lọc cặn không đồng nghĩa nước đã an toàn để uống.','Con tìm nguyên nhân gây bẩn và cách ngăn nguyên nhân đó.','Nêu hành động cụ thể: xử lí chất thải, không xả rác, khóa vòi hoặc dùng nước an toàn tùy câu hỏi.'],
 [/không khí.*chiếm chỗ|không khí.*nén|không khí.*hình dạng|không khí.*màu|không khí chuyển động|gió|ni-tơ|thành phần.*không khí|không khí bao gồm/, 'Không khí chiếm chỗ, không màu, không có hình dạng cố định, có thể nén; gió là không khí chuyển động. Thành phần chủ yếu là ni-tơ và ô-xi.','Dùng túi khí hoặc cốc úp vào nước để con hình dung không khí dù không nhìn thấy vẫn tồn tại.','Chọn tính chất hoặc thành phần đúng với hiện tượng được hỏi.'],
 [/trao đổi chất|lấy vào|thải ra|hô hấp|ô-xi|mang|động vật|thức ăn|con bò|con thỏ|hổ/, 'Động vật lấy ô-xi, nước, thức ăn và thải khí các-bô-níc, nước tiểu, phân. Loài khác nhau có thức ăn và cơ quan hô hấp khác nhau.','Con chỉ ra vật đi vào cơ thể và vật đi ra.','Nếu vẽ sơ đồ, ghi môi trường → động vật → môi trường. Cá lấy ô-xi hòa tan qua mang; động vật ăn cỏ hoặc thịt tùy loài.'],
 [/rễ|lá|thực vật|cây|quang hợp|thanh long|chất khoáng/, 'Rễ hút nước và chất khoáng; lá trao đổi khí và dùng ánh sáng để tạo chất dinh dưỡng. Cây cần nước, ánh sáng, không khí và chất khoáng.','Con xác định bộ phận hoặc điều kiện cây đang thiếu.','Liên hệ tình huống: thiếu nước làm cây héo, thiếu sáng kéo dài làm cây yếu; chiếu sáng bổ sung cho thanh long có thể kích thích ra hoa trái vụ.'],
 [/nước có tính chất|nước có hình dạng|hòa tan/, 'Nước tinh khiết không màu, không mùi, không vị, không có hình dạng cố định; nước hòa tan được một số chất.','Rót nước vào hai cốc hình dạng khác nhau hoặc hòa tan đường.','Quan sát nước nhận hình dạng vật chứa và đường tan trong nước.']
 ],
 su:[
 [/giỗ tổ|đền hùng|vua hùng|hùng vương|văn lang|cội nguồn|uống nước nhớ nguồn/, 'Văn Lang gắn với các vua Hùng; Đền Hùng ở Phú Thọ; Giỗ Tổ Hùng Vương vào mùng 10 tháng 3 âm lịch, thể hiện nhớ ơn nguồn cội.','Con nối tên nhà nước, nhân vật, địa điểm và ngày lễ.','Xác định đề hỏi nhân vật, thời gian, địa điểm hay ý nghĩa; chọn chi tiết tương ứng.'],
 [/âu lạc|cổ loa|an dương vương/, 'Âu Lạc ra đời sau Văn Lang, gắn với An Dương Vương và thành Cổ Loa (nay thuộc Hà Nội).','Con nhớ cặp Âu Lạc – An Dương Vương – Cổ Loa.','Phân biệt với Văn Lang thời các vua Hùng.'],
 [/thăng long|lý thái tổ|đại la|hoa lư|dời đô|1010/, 'Năm 1010, Lý Thái Tổ dời đô từ Hoa Lư đến Đại La, đổi tên thành Thăng Long (Hà Nội ngày nay).','Con kể lại sự kiện theo thứ tự năm – vua – nơi đi – nơi đến.','Lấy đúng chi tiết mà câu hỏi yêu cầu.'],
 [/2\/9|1945|quốc khánh|ba đình|tuyên ngôn độc lập|bác hồ/, 'Ngày 2/9/1945, Chủ tịch Hồ Chí Minh đọc Tuyên ngôn Độc lập tại Quảng trường Ba Đình, Hà Nội.','Con ghi nhớ ba mốc: ngày, người, nơi diễn ra.','Phân biệt ngày Quốc khánh với các ngày lễ khác.'],
 [/văn miếu|quốc tử giám|hiếu học/, 'Văn Miếu – Quốc Tử Giám ở Hà Nội, gắn với truyền thống tôn trọng việc học và người tài.','Con có thể làm gì hôm nay để thể hiện tinh thần hiếu học?','Liên hệ chăm học, đọc sách, kính trọng thầy cô hoặc ý nghĩa di tích theo đề.'],
 [/lồng tồng|cầu mùa/, 'Lồng Tồng là lễ hội xuống đồng của một số dân tộc miền núi phía Bắc, tiêu biểu Tày, Nùng, cầu mùa màng tốt tươi.','Con hình dung người dân chuẩn bị bước vào mùa gieo trồng.','Nối lễ hội với mong ước mùa màng và cộng đồng tổ chức.'],
 [/bát tràng|vạn phúc|nghề thủ công|làng nghề|dệt lụa|làm gốm/, 'Bát Tràng nổi tiếng với nghề gốm; Vạn Phúc nổi tiếng dệt lụa. Nghề truyền thống tạo sản phẩm, việc làm và gìn giữ văn hóa.','Con nối làng nghề với sản phẩm hoặc nêu lợi ích nghề.','Nếu hỏi bảo vệ môi trường làng nghề, cần thu gom và xử lí chất thải.'],
 [/ruộng bậc thang|sườn dốc|sườn đồi|đồi núi|trung du|phan-xi-păng|hoàng liên sơn|miền núi phía bắc|lụng cú|lũng cú/, 'Trung du và miền núi phía Bắc có đồi núi, dãy Hoàng Liên Sơn với Phan-xi-păng; ruộng bậc thang giúp canh tác trên sườn dốc.','Con quan sát hình đồi núi và tưởng tượng nếu không làm bậc, nước và đất sẽ trôi thế nào.','Phân biệt đồi núi với đồng bằng; nếu hỏi dân tộc, nhớ ví dụ Tày, Nùng, Mông; Lũng Cú là biểu tượng chủ quyền.'],
 [/đồng bằng bắc bộ|phù sa|trồng lúa|sông hồng|sông thái bình|đê ven sông|dân cư đông/, 'Đồng bằng Bắc Bộ do phù sa hệ thống sông Hồng và sông Thái Bình bồi đắp; địa hình bằng phẳng, đất phù sa, nước thuận lợi cho lúa nước và dân cư đông.','Con liên hệ cây lúa cần đất, nước; đê giúp hạn chế nước lũ.','Chọn điều kiện tự nhiên hoặc tác dụng được hỏi, không nhầm với miền núi.'],
 [/bản đồ|hướng bắc|hướng nam|chú giải/, 'Bản đồ dùng kí hiệu và chú giải; thường màu xanh lam chỉ nước. Bắc đối diện Nam, Đông đối diện Tây.','Con dùng la bàn hoặc sơ đồ bốn hướng và đọc bảng chú giải.','Xác định kí hiệu hoặc hướng cần tìm.'],
 [/hồ hoàn kiếm|thủ đô|hà nội|địa danh/, 'Hà Nội là thủ đô; Hồ Hoàn Kiếm, Văn Miếu, Hoàng thành Thăng Long là những địa danh nổi tiếng.','Con phân biệt tên địa danh với tên tỉnh/thành phố.','Chọn địa điểm hoặc kể đủ số địa danh mà đề yêu cầu.'],
 [/mưa lũ|sạt lở|bảo vệ rừng|biến đổi khí hậu|thiên nhiên|môi trường|rác thải|tiết kiệm/, 'Cây và rừng giữ đất, giảm xói mòn; giảm rác và tiết kiệm tài nguyên góp phần bảo vệ môi trường.','Con kể những việc mình có thể làm ở nhà hoặc trường, và cách giữ an toàn khi có mưa lũ.','Chọn việc bảo vệ thiên nhiên; khi có cảnh báo thiên tai, làm theo hướng dẫn người lớn và cơ quan chức năng.'],
 [/di tích|lễ hội truyền thống|lịch sử địa phương|lịch sử quê hương|nguồn thông tin|tư liệu/, 'Di tích và lễ hội lưu giữ lịch sử, bản sắc; tìm hiểu qua tài liệu đáng tin, bản đồ, người hiểu biết hoặc tham quan.','Con nêu vì sao cần giữ gìn hiện vật, và làm gì khi tham quan.','Giữ vệ sinh, tuân thủ nội quy, không phá hoại; đối chiếu nguồn khi tìm hiểu.']
 ],
 cong:[
 [/lỗ thoát|thoát nước|úng|tưới quá nhiều|ngập úng/, 'Rễ cần cả nước và ô-xi. Đọng nước lâu làm rễ thiếu ô-xi và dễ úng.','Con quan sát chậu có lỗ dưới đáy và chậu không có lỗ.','Chọn chậu thoát nước tốt, kiểm tra độ ẩm trước khi tưới.'],
 [/xơ dừa|trấu hun|mùn cưa|giá thể hỗn hợp|nhận dạng giá thể|nguồn gốc.*gỗ/, 'Xơ dừa từ vỏ dừa, trấu hun từ vỏ hạt lúa đã hun, mùn cưa từ gỗ, giá thể hỗn hợp gồm nhiều thành phần.','Con nối từng vật liệu với nguyên liệu tạo ra nó.','Nhận dạng theo mô tả, không nhầm xơ dừa với mùn cưa hoặc trấu hun.'],
 [/chậu nhựa|chậu sành|chậu bằng|chậu trồng|chọn chậu|chậu phù hợp/, 'Chậu nhựa nhẹ, dễ di chuyển; chậu sành sứ cứng, thường nặng và dễ vỡ khi va đập. Chậu cần vừa cây, có lỗ thoát nước.','Con so sánh vật liệu, khối lượng, kích thước và độ an toàn.','Chọn đặc điểm đúng của từng loại hoặc chậu phù hợp với cây.'],
 [/hoa đào|hoa mai|hoa sen|hoa hồng/, 'Hoa đào thường nở mùa xuân ở miền Bắc; hoa mai quen thuộc dịp Tết; hoa sen sống ở nước/bùn; hoa hồng thường có gai và mép lá răng cưa.','Con nhớ đặc điểm dễ nhận biết của loài hoa trong đề.','Đối chiếu mùa nở, môi trường hoặc đặc điểm hình thái theo yêu cầu.'],
 [/gieo|trồng cây con|tạo hốc|lấp giá thể|đặt cây|ấn nhẹ|sắp xếp các thao tác/, 'Gieo hạt: chuẩn bị → cho giá thể → gieo → phủ phù hợp → tưới nhẹ. Trồng cây con: tạo hốc → đặt cây thẳng → lấp và ấn nhẹ → tưới.','Con thử kể lại thao tác theo thứ tự, giải thích vì sao không tưới trước khi chuẩn bị.','Xác định đề hỏi gieo hạt hay đặt cây con; chọn đúng bước trước và sau, phủ hạt nhỏ bằng lớp mỏng phù hợp.'],
 [/tưới|độ ẩm|lá héo|thiếu nước|thiếu sáng|ánh sáng|lá vàng|chăm sóc|chăm cây/, 'Cây cần nước và ánh sáng phù hợp. Tưới nhẹ vừa đủ; kiểm tra đất trước khi tưới; tránh tưới lúc nắng gắt.','Con sờ đất xem khô hay ẩm và quan sát lá.','Nếu thiếu nước, tưới vừa đủ; nếu thiếu sáng, chuyển nơi phù hợp; nếu có sâu bệnh, báo người lớn.'],
 [/dụng cụ|găng tay|xẻng|an toàn|bón phân|hạt giống|hạt khỏe/, 'Xẻng nhỏ dùng tạo hốc, bình tưới vòi nhẹ tưới cây, găng tay bảo vệ tay. Hạt giống cần khỏe; phân bón dùng đúng loại và lượng.','Con chọn dụng cụ theo công việc, không tự sử dụng hóa chất.','Chuẩn bị chậu, giá thể, hạt/cây con và dụng cụ cần thiết; vệ sinh, cất đúng nơi sau khi dùng.'],
 [/lợi ích|làm đẹp|dịp lễ|ngày lễ|bẻ cành|ngắt hoa|bảo vệ cây|công viên|cảnh quan|góc lớp|cỏ dại|lá rụng/, 'Hoa, cây cảnh làm đẹp không gian, thể hiện tình cảm và góp phần tạo môi trường xanh. Cần bảo vệ, chăm sóc và giữ vệ sinh.','Con nêu một lợi ích ở nhà, một ở trường và việc làm bảo vệ cây.','Chọn hành động phù hợp; không bẻ cành, hái hoa, giẫm cây; nhổ cỏ nhẹ, thu gom rác đúng chỗ.'],
 [/giá thể/, 'Giá thể là môi trường để rễ bám, giữ ẩm và thông khí cho cây.','Con quan sát giá thể trong chậu và hỏi nó giúp rễ thế nào.','Chọn giá thể phù hợp, không nén quá chặt hoặc để đọng nước.']
 ]};
 const hit=(rules[s.id]||[]).find(x=>x[0].test(low+' '+al));
 if(hit)return g(hit[1],hit[2],[hit[3],'Áp dụng đúng câu hỏi này: '+ans+'.'],/không đúng|không nên|sai/.test(low)?'Đề có từ phủ định; đọc kỹ trước khi chọn.':'Yêu cầu con giải thích bằng lời của mình, không chỉ học thuộc chữ cái.');
 return {knowledge:'Kiến thức cần đối chiếu với nội dung bài học và đáp án của câu này.',ask:'Con hãy đọc lại yêu cầu “'+p.slice(0,160)+'”, xác định cần chọn, điền hay giải thích điều gì.',steps:['Đối chiếu từng dữ kiện trong câu với đáp án/gợi ý: '+ans+'.','Nếu còn phân vân, phụ huynh xem đáp án toàn đề và cùng con kiểm tra lại kiến thức.'],note:'Chưa có lời giải chuyên biệt cho dạng này; không coi phần gợi ý là lời giải đã xác minh.',specific:false};
}
function teachingMarkup(s,e,q){const v=teachingGuide(s,e,q);return '<div class="teaching-guide"><h4>Hướng dẫn phụ huynh dạy con</h4><p><b>Kiến thức cần nhớ:</b> '+esc(v.knowledge)+'</p><p><b>Gợi mở cho con:</b> '+esc(v.ask)+'</p><ol>'+v.steps.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol>'+(v.note?'<p class="teaching-note"><b>Lưu ý:</b> '+esc(v.note)+'</p>':'')+'</div>'}
function guideCards(s,e){return make(s,e).filter(q=>q.kind!=='info').map(q=>'<details class="resultcard"><summary>'+esc(q.label)+' · '+esc((q.prompt||'').slice(0,90))+'</summary><p>'+esc(q.prompt)+'</p>'+draw(q.diagram)+'<p class="right">Đáp án/gợi ý: '+esc(answerText(s,e,q))+'</p>'+teachingMarkup(s,e,q)+'</details>').join('')}
async function guideLibrary(back=parentPage){let token=read('v3-parent','');if(!validCredential(token)){showToast('Cần mở hồ sơ phụ huynh trước.');parentManage();return}const page=app.innerHTML;try{let d=await familyV3('GET',token);if(d.role!=='parent')throw Error('Không đúng quyền phụ huynh');if(app.innerHTML!==page)return}catch(e){showToast('Không xác thực được phụ huynh. '+e.message);return}
 stop();stopFamilyPoll();leaveParent();app.innerHTML='<button id="guideBack">← Quay lại</button><h2>📚 Kho đáp án & hướng dẫn</h2><div class="panel"><p>Chọn môn, đề và mở từng câu. Hướng dẫn được tạo theo dạng bài; câu mở cần phụ huynh đánh giá.</p><label for="guideSubject">Môn</label><select id="guideSubject">'+BANK.map(s=>'<option value="'+s.id+'">'+esc(s.name)+'</option>').join('')+'</select><label for="guideExam">Đề</label><select id="guideExam"></select><div id="guideCards"></div></div>';let ss=document.getElementById('guideSubject'),es=document.getElementById('guideExam');
 const show=async()=>{
  const sid=ss.value,index=+es.value,root=document.getElementById('guideCards');
  let s;
  try{s=await loadSubject(sid)}catch{if(root.isConnected)root.textContent='Chưa tải được kho đáp án.';return}
  if(!root.isConnected||ss.value!==sid||+es.value!==index)return;
  const e=s.exams[index];root.innerHTML=guideCards(s,e)+'<details><summary>Đáp án toàn đề</summary><div class="review">'+esc(e.key)+'</div></details>'};
 const set=()=>{let s=BANK.find(x=>x.id===ss.value);es.innerHTML=examOptions(s);show()};ss.onchange=set;es.onchange=show;document.getElementById('guideBack').onclick=back;set();window.scrollTo(0,0);
}


let familyPoll=0,sendTimer=0,sendBusy=false,sendAgain=false,lastSent=0;
const hex32=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
const validCredential=t=>/^[a-f0-9]{64}$/.test(t||'');
function stopFamilyPoll(){clearInterval(familyPoll)}
async function familyV3(method,token,body){if(!validCredential(token))throw Error('Mã không hợp lệ.');let controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);try{let r=await fetch('/api/family-v3',{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...(token===parentAccess&&accountAlive()?{'X-Parent-Session':parentAccount.session}:{})},cache:'no-store',signal:controller.signal,...(body?{body:JSON.stringify(body)}:{})});if(!r.ok){let error='';try{error=(await r.json()).error||''}catch{}if(error==='assignment required')throw Error('Chỉ được mở đúng bài phụ huynh giao hoặc bài giao đã hết hạn');if(error==='assignment already submitted')throw Error('Bài được giao đã nộp trên một thiết bị');throw Error(r.status===403?'Mã đã bị thu hồi hoặc không đúng quyền':r.status===413?'Dữ liệu vượt giới hạn lưu trữ':r.status===400?'Bài làm có dữ liệu không hợp lệ':r.status===409?'Có cập nhật đồng thời, hãy thử lại':'Không kết nối được ('+r.status+')')}return await r.json()}finally{clearTimeout(timeout)}}
async function sendFamily(){let token=read('v3-child','');if(!validCredential(token))return;clearTimeout(sendTimer);if(sendBusy){sendAgain=true;return}sendBusy=true;sendAgain=false;let success=false;setSyncStatus('Đang đồng bộ bài làm…');try{let all=scopedData(token),key='sync-ack-'+familyScope(token),acked=new Set(read(key,[])),pending=all.history.filter(r=>!acked.has(syncIdentity(r)));let batches=[];for(let i=0;i<pending.length;i+=5)batches.push(pending.slice(i,i+5));if(!batches.length)batches.push([]);let total=0,blocked=0;for(const batch of batches){if(read('v3-child','')!==token)return;let result=await familyV3('PUT',token,{device:syncDevice(),data:{...all,history:batch}});if(read('v3-child','')!==token)return;const rejected=new Set(result.rejected||[]);batch.filter(r=>!rejected.has(r.sid+'-'+r.index+'-'+r.finished)).forEach(r=>acked.add(syncIdentity(r)));if(rejected.size)blocked+=rejected.size;write(key,[...acked].slice(-1000));total=result.historyCount??total}lastSent=Date.now();sendFailures=0;success=true;setSyncStatus('Đã đồng bộ '+total+' bài trên máy chủ · '+new Date().toLocaleTimeString('vi-VN')+(blocked?' · '+blocked+' bài bị từ chối (ngoài quyền, quá hạn hoặc đã nộp), vẫn lưu trên máy.':''))}catch(e){sendFailures++;if(read('v3-child','')===token){setSyncStatus('Chưa đồng bộ: '+e.message+' · Bài vẫn lưu trên máy, sẽ tự thử lại.');syncRetry()}}finally{sendBusy=false;if(sendAgain){sendAgain=false;if(success||read('v3-child','')!==token)sendFamily();else syncRetry()}}}
function queueFamily(now=false){if(!validCredential(read('v3-child','')))return;clearTimeout(sendTimer);if(now)sendFamily();else sendTimer=setTimeout(sendFamily,Math.max(1000,45000-(Date.now()-lastSent)))}
async function launchAssignment(a){if(read('history',[]).some(x=>x.assignmentId===a.id)){showToast('Bài được giao đã nộp.');return}if(Date.now()>=a.due){showToast('Bài đã quá hạn.');return}let s=BANK.find(x=>x.id===a.sid);if(!s?.exams[a.index])return;const page=app.firstElementChild;
 try{await loadSubject(s.id)}catch{showToast('Chưa tải được bài được giao.');return}
 if(page!==app.firstElementChild)return;
 subject=s;start(a.index,a)}
function showAssignment(){const box=document.getElementById('assignmentPanel'),token=read('v3-child','');if(!box||!validCredential(token))return;let busy=false;const refresh=async()=>{if(busy)return;busy=true;try{let d=await familyV3('GET',token);if(document.getElementById('assignmentPanel')!==box)return;if(read('v3-child','')!==token)return;cacheRemoteGrades(d);applyStudyMode(d.mode);let a=d.assignment,s=a&&BANK.find(x=>x.id===a.sid),finished=a&&read('history',[]).some(x=>x.assignmentId===a.id);box.innerHTML='<h3>📋 Bài được giao</h3>'+(a&&s?.exams[a.index]?'<p><b>'+esc(s.name+' · '+displayExamTitle(s,a.index))+'</b></p><p>'+a.minutes+' phút · Hạn '+esc(dateText(a.due))+'</p>'+(finished?'<p class="right">Đã nộp bài</p>':Date.now()>=a.due?'<p class="wrong">Đã quá hạn</p>':'<button id="assignmentStart" class="primary">Bắt đầu / tiếp tục</button>'):'<p>Chưa có bài được giao.</p>');let b=document.getElementById('assignmentStart');if(b)b.onclick=()=>launchAssignment(a)}catch(e){if(document.getElementById('assignmentPanel')===box&&read('v3-child','')===token){if(activeStudent)applyStudyMode('unknown');box.innerHTML='<h3>📋 Bài được giao</h3><p>'+esc(e.message)+'</p>'}}finally{busy=false}};refresh();stopFamilyPoll();familyPoll=setInterval(refresh,45000)}
function childLink(){stop();stopFamilyPoll();leaveParent();app.innerHTML='<button id="linkBack">← Trang chủ</button><h2>Liên kết học sinh</h2><div class="panel"><p>Dán mã mời phụ huynh cấp. Khi liên kết, câu trả lời và lịch sử học được chia sẻ với phụ huynh.</p><input id="linkCode" type="text" maxlength="64" autocomplete="off" autocapitalize="none" placeholder="Mã học sinh"><button id="linkJoin" class="primary">Kết nối</button><button id="linkLeave">Ngắt kết nối</button><button id="forceFamilySync">Gửi lại bài đã làm</button><button id="importEarlier">Nhập cả bài cũ trước khi liên kết</button><p id="linkStatus">'+(validCredential(read('v3-child',''))?'Đã kết nối.':'Chưa kết nối.')+'</p></div>';document.getElementById('linkBack').onclick=home;bindSyncButton();document.getElementById('importEarlier').onclick=async()=>{let t=read('v3-child','');if(!validCredential(t)){showToast('Chưa liên kết học sinh.');return}if(sendBusy){showToast('Đang đồng bộ, hãy thử lại sau.');return}if(await askConfirmation('Xác nhận toàn bộ bài cũ trên máy thuộc đúng học sinh của hồ sơ hiện tại?')){write('scope-start-'+familyScope(t),0);write('sync-ack-'+familyScope(t),[]);sendFamily()}};document.getElementById('linkJoin').onclick=async()=>{let token=document.getElementById('linkCode').value.trim().toLowerCase(),el=document.getElementById('linkStatus');try{let d=await familyV3('GET',token);if(d.role!=='child')throw Error('Không phải mã học sinh.');let scope=familyScope(token),oldScope=read('last-family-scope',''),oldToken=read('v3-child','');if(scope!==oldScope&&(!validCredential(oldToken)||familyScope(oldToken)!==scope)){let importOld=await askConfirmation('Có gửi các bài đã làm trước khi liên kết cho hồ sơ phụ huynh này không? Chọn Gửi bài cũ khi đúng học sinh. Quay lại để chỉ gửi bài mới.','Gửi bài cũ');write('scope-start-'+scope,importOld?0:Date.now());write('sync-ack-'+scope,[])}write('last-family-scope',scope);write('grades-remote',{});write('v3-child',token);cacheRemoteGrades(d);el.textContent='Đã kết nối!';queueFamily(true)}catch(e){el.textContent=e.message}};document.getElementById('linkLeave').onclick=async()=>{if(await askConfirmation('Ngắt chia sẻ trên thiết bị này? Dữ liệu đã gửi vẫn còn.')){write('v3-child','');write('grades-remote',{});clearTimeout(sendTimer);childLink()}}}
function parentChildManage(){if(!accountAlive()||!validCredential(parentAccess)){parentManage();return}stop();stopFamilyPoll();leaveParent();parentMode=true;const token=parentAccess;const student=parentAccount.children.find(c=>c.parentToken===token);if(!student){parentManage();return}app.innerHTML='<button id="manageBack">← Danh sách các con</button><h2>'+esc(student.name)+' · Kết quả học tập</h2><div class="panel"><p id="manageStatus" role="status">Đang tải hồ sơ…</p><div id="familyProfile"></div></div><div class="panel" id="familyAssignment" hidden></div><div class="panel" id="familyResults" hidden></div>';let status=document.getElementById('manageStatus');document.getElementById('manageBack').onclick=parentManage;
 const load=async()=>{let requested=token;try{let d=await familyV3('GET',requested);if(!accountAlive()||parentAccess!==requested||!document.getElementById('familyProfile'))return;if(d.role!=='parent')throw Error('Không đúng quyền phụ huynh.');status.textContent='Đã mở hồ sơ.';document.getElementById('familyProfile').innerHTML='<p>Học sinh: <b>'+esc(d.name)+'</b></p><h3>Chế độ học tập</h3><p class="muted">Đáp án có trong ứng dụng để ôn tập. Bài được giao không dùng để kiểm tra chống gian lận.</p><label for="studentMode">Quyền làm bài của con</label><select id="studentMode"><option value="free">Tự do ôn tập – tất cả đề</option><option value="assigned">Chỉ làm bài phụ huynh giao</option></select><button class="primary" id="saveStudentMode">Lưu chế độ học</button><p id="studentModeStatus" role="status"></p>';const sm=document.getElementById('studentMode'),sms=document.getElementById('studentModeStatus'),smb=document.getElementById('saveStudentMode');sm.value=d.mode==='assigned'?'assigned':'free';smb.onclick=async()=>{smb.disabled=true;try{await familyV3('PATCH',token,{mode:sm.value});sms.textContent='Đã lưu chế độ học. Máy học sinh sẽ cập nhật khi mở bài hoặc làm mới.'}catch(e){sms.textContent=e.message}finally{smb.disabled=false}};
 let box=document.getElementById('familyAssignment');box.hidden=false;box.innerHTML='<h3>Giao bài (một nhiệm vụ hiện hành)</h3><label>Môn</label><select id="familySubject">'+BANK.map(s=>'<option value="'+s.id+'">'+esc(s.name)+'</option>').join('')+'</select><label>Đề</label><select id="familyExam"></select><label>Thời gian</label><select id="familyMinutes"></select><label>Hạn hoàn thành</label><input id="familyDue" type="datetime-local"><button id="sendAssignment" class="primary">Giao bài</button><button id="cancelAssignment">Hủy nhiệm vụ</button><p id="currentAssignment"></p>';let ss=document.getElementById('familySubject'),es=document.getElementById('familyExam'),mins=document.getElementById('familyMinutes'),due=document.getElementById('familyDue');const opts=()=>{let s=BANK.find(x=>x.id===ss.value);es.innerHTML=examOptions(s);mins.innerHTML=timeOptions(DEFAULT_MIN[s.id])};ss.onchange=opts;opts();let date=new Date(Date.now()+86400000);due.value=new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);let current=document.getElementById('currentAssignment');const describe=a=>a?'Đã giao: '+BANK.find(s=>s.id===a.sid)?.name+' · '+displayExamTitle(BANK.find(s=>s.id===a.sid),a.index)+' · '+a.minutes+' phút · Hạn '+dateText(a.due):'Chưa giao bài.';current.textContent=describe(d.assignment);
 document.getElementById('sendAssignment').onclick=async()=>{let end=new Date(due.value).getTime();if(!Number.isFinite(end)||end<=Date.now()){status.textContent='Hạn phải ở tương lai.';return}try{let a={id:hex32(),sid:ss.value,index:+es.value,minutes:+mins.value,due:end};await familyV3('PATCH',token,{assignment:a});current.textContent=describe(a);status.textContent='Đã giao bài.'}catch(e){status.textContent=e.message}};
 document.getElementById('cancelAssignment').onclick=async()=>{if(!await askConfirmation('Hủy nhiệm vụ hiện tại?'))return;try{await familyV3('PATCH',token,{assignment:null});current.textContent=describe(null)}catch(e){status.textContent=e.message}};
 const results=document.getElementById('familyResults');results.hidden=false;let busy=false;const refresh=async()=>{if(busy)return;busy=true;try{let d=await familyV3('GET',requested);await loadProgressSubjects(d.data);if(document.getElementById('familyResults')!==results||parentAccess!==requested||!accountAlive())return;if(results.querySelector('.gradeform:focus-within,.gradeform[data-dirty="true"]')){status.textContent='Đang chấm điểm: lưu điểm trước khi làm mới.';return;}let open=[...results.querySelectorAll('details.resultcard')].map((el,i)=>el.open?i:-1);let data={...(d.data||{}),grades:d.grades||{}};results.innerHTML='<div class="bar"><button id="familyGuide">Kho đáp án & hướng dẫn</button><button id="refreshResults" class="primary">Làm mới kết quả</button></div><p class="muted">Tổng bài trên máy chủ: '+(Array.isArray(data.history)?data.history.length:0)+' · Cập nhật '+esc(dateText(data.updated))+'</p>'+parentDashboard(data,'remote');document.getElementById('refreshResults').onclick=async()=>{if(results.querySelector('.gradeform[data-dirty="true"]')){if(!await askConfirmation('Còn điểm chưa lưu. Bỏ thay đổi để làm mới?'))return;results.querySelectorAll('.gradeform[data-dirty="true"]').forEach(el=>delete el.dataset.dirty)}document.activeElement?.blur();refresh()};bindMarks(results,data,'remote',requested);results.querySelectorAll('details.resultcard').forEach((el,i)=>{if(open.includes(i))el.open=true});document.getElementById('familyGuide').onclick=()=>{stopFamilyPoll();guideLibrary(parentChildManage)}}catch(e){status.textContent=e.message}finally{busy=false}};refresh();stopFamilyPoll();familyPoll=setInterval(refresh,45000);
 }catch(e){status.textContent=e.message}};
load();
}

function examKey(s,i){return s.id+'-'+i}
function recordKey(r){if(!r||typeof r!=='object')return null;let s=BANK.find(s=>s.id===r.sid||s.name===r.name);if(!s)return null;let i=Number.isInteger(r.index)?r.index:s.exams.findIndex(e=>e.title===r.title);return s.exams[i]?examKey(s,i):null}
function compactRecord(r,count){return {count,score:Number(r.score)||0,max:Number(r.max)||0,finished:Number(r.finished)||0,date:String(r.date||'').slice(0,30),elapsed:Number(r.elapsed)||0,expired:!!r.expired}}
function completedIndex(){let v=read('exam-index',null);if(v&&typeof v==='object'&&!Array.isArray(v))return v;let a={};for(const r of read('history',[])){let k=recordKey(r);if(k)a[k]=compactRecord(r,(a[k]?.count||0)+1)}write('exam-index',a);return a}
function rememberCompleted(r){let a=completedIndex(),k=recordKey(r);if(k){a[k]=compactRecord(r,(a[k]?.count||0)+1);write('exam-index',a)}}
function statusData(){let completed=completedIndex(),drafts={};for(const s of BANK)for(let i=0;i<s.exams.length;i++){let k=examKey(s,i),d=read(k,null);if(d?.draft){let qs=make(s,s.exams[i]);drafts[k]={answered:qs.filter((q,j)=>q.kind!=='info'&&String(d.draft[j]??'').trim()).length,total:qs.filter(q=>q.kind!=='info').length,deadline:Number(d.deadline)||0}}}return {completed,drafts}}
function viewProgress(data){let p=data?.examProgress;if(p&&p.completed&&p.drafts&&typeof p.completed==='object'&&typeof p.drafts==='object')return p;let completed={},drafts={};for(const r of data?.history||[]){let k=recordKey(r);if(k)completed[k]=compactRecord(r,(completed[k]?.count||0)+1)}for(const r of data?.drafts||[]){let k=recordKey(r);if(k)drafts[k]={answered:r.answered,total:r.total,deadline:r.deadline}}return {completed,drafts}}
function examState(p,s,i){let k=examKey(s,i),c=p.completed[k],d=p.drafts[k];return {c,d,sid:s.id,index:i,grades:p.grades,state:d?'doing':c?'done':'new'}}
function statusLine(x){let c=x.c,d=x.d;return (d?'<span class="status-doing">'+(d.deadline&&Date.now()>=d.deadline?'Hết giờ · chờ đồng bộ':'Đang làm · '+Number(d.answered||0)+'/'+Number(d.total||0)+' câu')+'</span>':c?'<span class="status-done">✓ Đã nộp bài</span>':'<span class="muted">○ Chưa làm</span>')+(c?' <small>· '+Number(c.count||1)+' lượt · Gần nhất '+esc(gradeLabel({...c,sid:x.sid,index:x.index},x.grades))+(c.expired?' · Hết giờ':'')+'</small>':'')}
function subjectProgress(s,p,exams=[...s.exams.entries()]){let n=exams.length,done=0,doing=0,newCount=0;for(const [i] of exams){let x=examState(p,s,i);if(x.c)done++;if(x.d)doing++;if(!x.c&&!x.d)newCount++}return {n,done,doing,newCount}}
function parentProgress(data){let p={...viewProgress(data),grades:data.grades||{}};return '<h3>Tiến độ toàn bộ ngân hàng đề</h3><p class="muted">Đã nộp tính theo đề khác nhau. Một đề đã nộp có thể đang được làm lại. Điểm trên thang 10; ghi tạm tính nếu còn câu cần chấm.</p>'+BANK.map(s=>{let n=subjectProgress(s,p);return '<details class="resultcard"><summary>'+esc(s.name)+' · '+n.done+'/'+n.n+' đã nộp</summary><progress value="'+n.done+'" max="'+n.n+'"></progress><p>'+n.newCount+' chưa làm · '+n.doing+' đang làm</p>'+[...s.exams.keys()].map(i=>'<div class="detailq"><b>'+esc(displayExamTitle(s,i))+'</b><div>'+statusLine(examState(p,s,i))+'</div></div>').join('')+'</details>'}).join('')}


function examOf(r){if(!r||typeof r!=='object')return null;let s=BANK.find(x=>x.id===r.sid||x.name===r.name);if(!s)return null;let i=Number.isInteger(r.index)?r.index:s.exams.findIndex(e=>e.title===r.title);return s.exams[i]?{s,i,e:s.exams[i]}:null}
function attemptKey(r){let x=examOf(r);return x&&Number.isSafeInteger(r.finished)&&r.finished>0?x.s.id+'-'+x.i+'-'+r.finished:null}
function gradingPlan(s,e){let manual={},auto=0,raw=0;make(s,e).forEach((q,i)=>{if(q.kind==='info')return;raw+=q.pts;if(isAuto(q))auto+=q.pts;else manual[i]=q.pts});if(s.id==='viet'&&!e.items){manual.oral=3;raw+=3}return {raw,auto,manual}}
const gradeRound=n=>Math.round((n+Number.EPSILON)*100)/100;
const gradeNumber=(n,maximumFractionDigits=2)=>(maximumFractionDigits===2?gradeRound(n):n).toLocaleString('vi-VN',{maximumFractionDigits});
const localGrades=()=>({...read('grades-local',{}),...read('grades-remote',{})});
function gradeSummary(r,grades=localGrades()){let x=examOf(r),p=x?gradingPlan(x.s,x.e):{raw:Math.max(10,Number(r.max)||0),auto:Number(r.max)||0,manual:{}};let key=attemptKey(r),marks=key?grades[key]?.marks||{}:{};let rawAuto=x&&r.answers&&typeof r.answers==='object'?make(x.s,x.e).reduce((v,q,i)=>v+(isRight(q,r.answers[i])?q.pts:0),0):Math.max(0,Math.min(p.auto,Number(r.score)||0)),rawManual=0,missing=0;for(const [k,max] of Object.entries(p.manual)){let v=marks[k];if(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max)rawManual+=v;else missing+=max}if(!x&&p.auto<p.raw)missing=p.raw-p.auto;let f=10/p.raw;return {score:gradeRound((rawAuto+rawManual)*f),auto:gradeRound(rawAuto*f),autoMax:gradeRound(p.auto*f),manual:gradeRound(rawManual*f),pending:gradeRound(missing*f),final:missing<1e-9,raw:p.raw,marks,plan:p,key}}

/* Conservative, local, explainable marking suggestions. Never modify confirmed grades. */
function suggestionText(v){return String(v??'').normalize('NFC').toLowerCase().replace(/(\d)[ \u00a0.](?=\d{3}(?:\D|$))/g,'$1').replace(/[\u2010-\u2015−]/g,'-').replace(/[^\p{L}\p{N}²°]+/gu,' ').trim().replace(/\s+/g,' ')}
function suggestMark(s,e,q,a,max,k){
 const result=(points,reason)=>({points:points===null?null:Math.min(max,Math.max(0,gradeRound(points))),reason});
 const p=q?.prompt||'',label=q?.label||'',value=String(a??'').trim();
 if(k==='oral'||/speaking|answer aloud|trả lời.*câu hỏi nói|đọc thành tiếng/i.test(label+' '+p))return result(null,'Cần nghe trực tiếp; hệ thống không có bản ghi âm để đánh giá.');
 const essay=/tập làm văn|viết (?:một )?(?:đoạn|bài) văn/i.test(label+' '+p);
 if(essay)return result(null,'Đánh giá bám đề, nội dung, bố cục, diễn đạt và chính tả; bài viết trên giấy hoặc trên máy cần đọc để xác nhận.');
 if(!value)return result(0,'Không có câu trả lời trên máy; kiểm tra bài giấy nếu có.');
 const ref=String(answerText(s,e,q)||'').trim();
 if(!ref||/^Xem đáp án toàn đề/.test(ref))return result(null,'Chưa có đáp án riêng đủ rõ.');
 const n=suggestionText(value),t=suggestionText(ref);
 if(s.id==='viet'&&/viết hoa|tên riêng/i.test(p)){
  const cap=v=>String(v).normalize('NFC').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
  if(cap(value)===cap(ref))return result(max,'Tên riêng và cách viết hoa khớp đáp án.');
  const expected=ref.split(/[;,\n]+/).map(cap).filter(Boolean),given=value.split(/[;,\n]+/).map(cap).filter(Boolean);
  if(expected.length>=2&&given.length===expected.length){const hit=expected.filter((x,i)=>x===given[i]).length;if(hit>0)return result(max*hit/expected.length,'Viết hoa đúng '+hit+'/'+expected.length+' tên riêng theo đáp án.')}
  return result(null,'Cần kiểm tra chữ hoa và tên riêng; không bỏ qua lỗi viết hoa.');
 }

 if(!n)return result(null,'Câu trả lời chưa đủ thông tin.');
 // Do not treat a generic rubric as a model answer.
 if(/^(?:nêu cách làm phù hợp|kể rõ sự việc|bám đúng đề|trả lời phù hợp|a suitable|0[,.]5 điểm)/i.test(ref)){
  if(s.id!=='anh')return result(null,'Đây là tiêu chí mở, không phải đáp án duy nhất. Cần đánh giá nội dung.');
 }
 if(s.id==='anh'){
  const low=value.toLowerCase().trim().replace(/[.!?]+$/,'').replace(/[’]/g,"'").replace(/\s+/g,' ');
  if(/get up at|suitable time expression/i.test(p+' '+ref)){
   const v=low.replace(/^i get up at /,'');
   if(/^(?:(?:[01]?\d|2[0-3]):[0-5]\d(?: ?(?:am|pm))?|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: (?:o'clock|fifteen|thirty|forty-five|forty five))?(?: (?:am|pm))?)$/.test(v))return result(max,'Thời gian hợp lệ trong câu tiếng Anh.');
  }
  if(/favourite subject|favorite subject|suitable school subject/i.test(p+' '+ref)){
   const v=low.replace(/^my favou?rite subject is /,'');
   if(/^(?:english|maths?|mathematics|science|music|art|pe|p\.e|physical education|vietnamese|history|geography|it|informatics|computer science|technology)$/.test(v))return result(max,'Tên môn học hợp lệ.');
  }
  if(n===t)return result(max,'Trùng với câu mẫu.');
  const example=ref.match(/e\.g\.\s*(.+)/i)?.[1];
  if(example&&n===suggestionText(example))return result(max,'Trùng với ví dụ hợp lệ.');
  if(/on sundays|suitable activity/i.test(p+' '+ref)){
   const v=low.replace(/^on sundays,?\s+i /,'');
   if(/^(?:play (?:football|soccer|chess|badminton|basketball|volleyball|tennis|the piano)|read books|watch tv|listen to music|draw pictures|do (?:housework|homework)|ride (?:a|my) bike|go (?:swimming|shopping|to school)|swim|dance|sing|cook|help my parents)$/.test(v))return result(max,'Hoạt động tiếng Anh phù hợp với mẫu câu.');
  }
  return result(null,'Có thể có nhiều cách trả lời đúng; cần kiểm tra nghĩa và ngữ pháp.');
 }
 if((n===t||n===suggestionText(ref.replace(/^ví dụ[:\s]*/i,'')))&&!essay)return result(max,'Nội dung trùng đáp án mẫu sau chuẩn hóa.');
 // Geometry: only match the final result with its unit, not operands alone.
 if(s.id==='toan'&&/chu vi/i.test(p)&&/diện tích/i.test(p)){
  const pieces=ref.split(';');
  const unit=(v,square)=>{const matches=[...v.matchAll(square?/(\d+(?:[ .]\d{3})*)\s*m(?:²|2|\^2)(?![\p{L}\p{N}])/gu:/(\d+(?:[ .]\d{3})*)\s*m(?![\p{L}\p{N}²^])/gu)];return matches.map(m=>Number(m[1].replace(/[ .]/g,'')))};
  const per=pieces.find(x=>/chu vi/i.test(x)),area=pieces.find(x=>/diện tích/i.test(x));
  const findLast=(x,b)=>unit(x||'',b).at(-1);
  const expected=[findLast(per,false),findLast(area,true)];
  const lines=value.split(/[;\n]+/);
  const found=[lines.filter(x=>/chu vi/i.test(x)).flatMap(x=>unit(x,false)),lines.filter(x=>/diện tích/i.test(x)).flatMap(x=>unit(x,true))];
  if(expected.every(Number.isFinite)&&found.some(x=>x.length)){
   const hit=found.map((a,i)=>a.length>0&&a.at(-1)===expected[i]);
   if(hit.some(Boolean))return result(max*(hit.filter(Boolean).length===2?0.8:0.4),'Đúng '+hit.filter(Boolean).length+'/2 kết quả có đơn vị; đề xuất theo kết quả, phụ huynh kiểm tra cách trình bày và phép tính còn lại.');
  }
 }
 // Explicit ordered blanks and matching: compare only unambiguous separated entries.
 const ordered=/điền|chuyển thể|sắp xếp|thứ tự|nối thông tin/i.test(p)&&!/^ví dụ/i.test(ref);
 const split=v=>v.trim().replace(/[.!?]+$/g,'').split(/[;,\n→>]+/).map(suggestionText).filter(Boolean);
 if(ordered){
  const expected=split(ref),given=split(value);
  if(expected.length>=2&&expected.length<=12&&given.length===expected.length&&expected.every(x=>x.length<=65)){
   const hit=expected.filter((x,i)=>x===given[i]).length;
   if(hit>0)return result(max*hit/expected.length,'Khớp '+hit+'/'+expected.length+' mục theo đúng thứ tự đáp án mẫu.');
  }
 }
 // Enumerated facts: accept exact listed ideas and allow valid alternatives to be reviewed.
 if(/(?:kể(?: tên)?|nêu)\s+(?:ít nhất\s+)?(?:[2-9]|hai|ba|bốn|năm|sáu)\s/i.test(p)){
  const countText=p.match(/(?:kể(?: tên)?|nêu)\s+(?:ít nhất\s+)?([2-9]|hai|ba|bốn|năm|sáu)\s/i)?.[1]?.toLowerCase();
  const count=Number(countText)||({hai:2,ba:3,bốn:4,năm:5,sáu:6}[countText]||0);
  const expected=split(ref.replace(/^ví dụ[:\s]*/i,'')),given=[...new Set(split(value))];
  if(count&&expected.length>=count&&given.length&&given.every(x=>expected.includes(x)))return result(max*Math.min(1,given.length/count),'Có '+given.length+'/'+count+' ý khác nhau khớp đáp án mẫu; kiểm tra các cách diễn đạt khác nếu có.');
 }
 return result(null,'Chưa đủ căn cứ để chấm tự động; đối chiếu đáp án và hướng dẫn, không mặc định câu này sai.');
}
function studentSuggestion(s,e,q,a,i){const sg=suggestMark(s,e,q,a,q.pts,String(i));return '<p class="grade-hint"><b>'+(sg.points===null?'Cần đánh giá thêm':'Điểm đề xuất: '+gradeNumber(sg.points)+'/'+gradeNumber(q.pts))+'</b> · '+esc(sg.reason)+'</p><p class="muted">Đáp án/gợi ý: '+esc(answerText(s,e,q))+'</p>'}
function gradeSuggestions(r,v){
 const x=examOf(r),out={};if(!x||!r.answers||typeof r.answers!=='object'||r.verified===false)return out;
 const qs=make(x.s,x.e);for(const [k,max] of Object.entries(v.plan.manual)){if(Object.hasOwn(v.marks,k))continue;out[k]=suggestMark(x.s,x.e,qs[+k],r.answers[k],max,k)}
 return out;
}
function suggestionSummary(r,v){
 if(v.final)return '';
 const all=gradeSuggestions(r,v),items=Object.entries(all),known=items.filter(([,a])=>a.points!==null);
 if(!known.length)return '';
 const added=known.reduce((n,[,a])=>n+a.points,0)*10/v.raw;
 const covered=known.reduce((n,[k])=>n+v.plan.manual[k],0)*10/v.raw;
 const remain=Math.max(0,v.pending-covered);
 return '<div class="grade-suggestion"><b>Điểm đề xuất: '+gradeNumber(Math.min(10,v.score+added))+'/10</b><p>Gồm điểm đã chấm và '+gradeNumber(added)+' điểm đề xuất ('+known.length+' mục). '+(remain>0.005?'Còn '+gradeNumber(remain)+' điểm tối đa chưa đủ căn cứ đánh giá. ':'')+'Chưa phải điểm chính thức; phụ huynh cần xác nhận.</p></div>';
}

function gradeLabel(r,g){let v=gradeSummary(r,g);return (r.verified===false?'Chưa xác minh · ':'')+ (v.final?'Điểm: ':'Tạm tính: ')+gradeNumber(v.score)+'/10'+(v.final?'':' · Chờ chấm '+gradeNumber(v.pending)+' điểm')}
function scorePanel(r,g=localGrades()){let v=gradeSummary(r,g);return (r.verified===false?'<p class="manual">Bản ghi cũ thiếu câu trả lời; điểm chưa được máy chủ xác minh.</p>':'')+ '<div class="score">'+gradeNumber(v.score)+' / 10</div><p><b>'+(v.final?'Điểm cuối cùng':'Điểm tạm tính – chưa phải điểm cuối cùng')+'</b></p><p>Chấm tự động: '+gradeNumber(v.auto)+'/'+gradeNumber(v.autoMax)+' điểm · Tự luận đã chấm: '+gradeNumber(v.manual)+' điểm</p>'+(v.final?'':'<p class="manual">Còn '+gradeNumber(v.pending)+' điểm cần phụ huynh chấm.</p>')+suggestionSummary(r,v)+(v.raw===20?'<p class="muted">Tiếng Việt: đọc hiểu 7 + đọc thành tiếng 3 + viết 10; tổng chia 2.</p>':v.raw===9.5?'<p class="muted">Đề Khoa học gốc có tổng 9,5 điểm; quy đổi điểm thực đạt × 10/9,5.</p>':'')}
function markPanel(r,g,mode){let x=examOf(r),v=gradeSummary(r,g);if(!x||!v.key||!r.answers||!Object.keys(v.plan.manual).length)return '';if(!mode)return '<p class="muted">Muốn xác nhận điểm đề xuất từ xa, dùng Quản lý học sinh & giao bài (mã phụ huynh riêng).</p>';let qs=make(x.s,x.e),suggestions=gradeSuggestions(r,v);return '<div class="panel gradeform" data-attempt="'+esc(v.key)+'"><h4>Đề xuất & xác nhận điểm tự luận</h4><p class="muted">Hệ thống điền sẵn điểm đề xuất nếu có căn cứ. Kiểm tra câu trả lời, sửa điểm nếu cần rồi bấm xác nhận. Ô trống chưa được chấm; điểm đã xác nhận được giữ nguyên.</p>'+Object.entries(v.plan.manual).map(([k,max])=>{let q=qs[+k],sg=suggestions[k],confirmed=Object.hasOwn(v.marks,k);return '<div class="detailq"><label><b>'+esc(k==='oral'?'Đọc thành tiếng (phụ huynh nghe trực tiếp)':q.label+' · '+(q.prompt||'').slice(0,110))+'</b> (tối đa '+esc(gradeNumber(max,3))+')<input data-grade-key="'+k+'" type="number" inputmode="decimal" min="0" max="'+max+'" step="any" placeholder="Chưa đủ căn cứ" value="'+esc(confirmed?v.marks[k]:sg?.points??'')+'"></label>'+(confirmed?'<p class="right">✓ Điểm đã xác nhận</p>':sg?'<p class="grade-hint">'+(sg.points===null?'Cần đánh giá':'Đề xuất '+gradeNumber(sg.points)+'/'+gradeNumber(max))+' · '+esc(sg.reason)+'</p>':'')+'</div>'}).join('')+'<button class="primary" data-grade-save>Xác nhận / lưu điểm</button><p data-grade-status aria-live="polite"></p><div data-grade-summary>'+scorePanel(r,g)+'</div></div>'}
function bindMarks(root,data,mode,token){if(!mode)return;let g=mode==='remote'?(data.grades||{}):localGrades();root.querySelectorAll('[data-grade-key]').forEach(el=>el.addEventListener('input',()=>{el.closest('.gradeform').dataset.dirty='true'}));root.querySelectorAll('[data-grade-save]').forEach(btn=>btn.onclick=async()=>{let form=btn.closest('.gradeform'),r=(data.history||[]).find(x=>attemptKey(x)===form.dataset.attempt),x=r&&examOf(r);if(!x)return;let p=gradingPlan(x.s,x.e),marks={},status=form.querySelector('[data-grade-status]');for(const el of form.querySelectorAll('[data-grade-key]')){let k=el.dataset.gradeKey;if(el.value.trim()==='')continue;let n=Number(el.value);if(!Number.isFinite(n)||n<0||n>p.manual[k]){status.textContent='Điểm phải từ 0 đến '+gradeNumber(p.manual[k],3)+'.';return}marks[k]=n}btn.disabled=true;try{let key=attemptKey(r),entry={marks,updated:Date.now()};if(mode==='remote')await familyV3('PATCH',token,{grade:{attempt:key,marks}});else{let v=read('grades-local',{});v[key]=entry;write('grades-local',v)}g[key]=entry;status.textContent='Đã lưu điểm.';delete form.dataset.dirty;form.querySelector('[data-grade-summary]').innerHTML=scorePanel(r,g);let sum=form.closest('details')?.querySelector('summary');if(sum)sum.textContent=r.name+' · '+recordTitle(r)+' — '+gradeLabel(r,g)}catch(e){status.textContent=e.message}finally{btn.disabled=false}})}
function historyMarkup(hist){return hist.length?hist.slice(-8).reverse().map(r=>'<p>'+esc(r.name)+' · '+esc(recordTitle(r))+' — <b>'+esc(gradeLabel(r))+'</b> <small>('+esc(r.date)+')</small></p>').join(''):'Chưa có bài đã nộp.'}
function cacheRemoteGrades(d){if(d?.role==='child'&&d.grades&&typeof d.grades==='object'){write('grades-remote',d.grades);let el=document.getElementById('history');if(el)el.innerHTML=historyMarkup(read('history',[]))}}


function numericInteger(s){let v=String(s??'').trim();if(/^[+-]?\d+$/.test(v))return Number(v);if(/^[+-]?\d{1,3}(?:[ .]\d{3})+$/.test(v)&&!(v.includes(' ')&&v.includes('.')))return Number(v.replace(/[ .]/g,''));if(/^[+-]?\d+[,.]0+$/.test(v))return Number(v.replace(',','.'));return NaN}
function syncDevice(){let d=read('sync-device','');if(!/^[a-f0-9]{32}$/.test(d)){d=hex32();write('sync-device',d)}return d}
function familyScope(token){return token.slice(0,32)}
function syncIdentity(r){return attemptKey(r)||JSON.stringify([r.sid,r.index,r.name,r.title,r.date,r.score,r.elapsed])}
function scopedData(token){let d=collect(),since=Number(read('scope-start-'+familyScope(token),0))||0;if(since){d.history=d.history.filter(r=>Number(r.finished)>=since);d.drafts=d.drafts.filter(r=>Number(r.start)>=since);d.examProgress=null}return d}
function setSyncStatus(msg){write('v3-status',msg);let el=document.getElementById('v3SyncStatus');if(el)el.textContent=msg;let link=document.getElementById('linkStatus');if(link)link.textContent=msg}
function syncStatusMarkup(){return '<div class="panel sync-panel"><h3>Đồng bộ bài làm</h3><p id="v3SyncStatus" aria-live="polite">'+esc(read('v3-status','Chưa đồng bộ'))+'</p><button id="forceFamilySync" class="primary">Đồng bộ lại tất cả bài đã làm</button><p class="muted">Gửi lại các bài còn lưu trên máy tới đúng hồ sơ đã liên kết. Không xóa lịch sử trên máy.</p></div>'}
function bindSyncButton(){let b=document.getElementById('forceFamilySync');if(b)b.onclick=async()=>{if(validCredential(read('v3-child',''))){if(sendBusy){setSyncStatus('Đang gửi bài. Hãy bấm lại sau khi hoàn tất.');return}if(await askConfirmation('Gửi lại toàn bộ lịch sử còn lưu thuộc hồ sơ này?')){write('sync-ack-'+familyScope(read('v3-child','')),[]);sendFamily()}}else if(validCode(localCode())){syncNow()}else showToast('Hãy liên kết học sinh bằng mã của phụ huynh trước.')}}
function safeHistory(a){return Array.isArray(a)?a.filter(r=>r&&typeof r==='object'&&examOf(r)):[]}
function safeProgressData(d){let a=d&&typeof d==='object'?d:{};return {...a,history:safeHistory(a.history),drafts:safeHistory(a.drafts)}}
let sendFailures=0;
function syncRetry(){clearTimeout(sendTimer);if(validCredential(read('v3-child','')))sendTimer=setTimeout(sendFamily,Math.min(120000,5000*2**Math.min(sendFailures,5)))}
function forceRecovery(){if(validCredential(read('v3-child','')))queueFamily(true);else if(validCode(localCode()))queueSync(true)}

const pairMatch=location.hash.match(/^#pair=([^.]*(?:\.[^.]+)*)\.([a-f0-9]{64})$/);if(pairMatch){let username='';try{username=decodeURIComponent(pairMatch[1])}catch{}history.replaceState(null,'',location.pathname+location.search);pairStudentPage({username,secret:pairMatch[2]})}else{
 try{await loadSavedSubjects(BASE_PREFIX)}catch{showToast('Chưa tải được bài cũ. Hãy kiểm tra kết nối.')}
 home();
}
for(const [id,fn] of [['uiHome',home],['uiTools',studentTools],['uiParent',parentManage]]){document.getElementById(id).addEventListener('click',()=>{if(document.getElementById('time'))return;fn();window.scrollTo(0,0)})}
window.addEventListener('focus',()=>{if(document.getElementById('time'))tick();else sweepExpired();forceRecovery()});window.addEventListener('online',forceRecovery);document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(document.getElementById('time'))tick();else sweepExpired();forceRecovery()}});setInterval(()=>{if(!document.getElementById('time'))sweepExpired()},15000);
