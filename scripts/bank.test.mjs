import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import bank from '../lib/grading-bank.js';
import {historyRecord,integer,validExamIndex,validMarks} from '../lib/family-data.js';
import {buildRubric,loadSource,norm,normalizeOption,readBrowserBank} from './bank-source.mjs';

const subjects=readBrowserBank(await loadSource());
const letters=['A','B','C','D'];
const needsVariety=new Set(['viet','khoa','su','cong']);

test('Mọi đề khớp rubric máy chủ, có đáp án hợp lệ và được tính theo thang 10',()=>{
 assert.deepEqual(Object.fromEntries(buildRubric(subjects)),bank);
 let total=0;
 for(const s of subjects){
  for(const [i,e] of s.exams.entries()){
   const title=s.name+' / '+e.title;
   assert.equal(validExamIndex(s.id,i),true,title);
   const legacyScale=s.id==='viet'&&!e.displayNumber&&!e.archived?20:s.id==='khoa'&&i===0?9.5:10;
   assert.ok(Math.abs(e.plan.raw-legacyScale)<0.0001,title+' sai tổng điểm thô');
   assert.ok(Math.abs((e.plan.auto+Object.values(e.plan.manual).reduce((a,b)=>a+b,0))*10/e.plan.raw-10)<0.0001,title+' quy đổi sai');
   const answers={};
   const seen=new Set();
   for(const [qIndex,q] of e.items.entries()){
    if(q.kind==='info')continue;
    assert.ok(Number.isFinite(q.pts)&&q.pts>0,title+' có điểm câu không hợp lệ');
    if(q.kind==='mc'){
     assert.ok(q.opts.length>=2&&q.opts.length<=4,title+' thiếu hoặc thừa lựa chọn');
     assert.ok(letters.slice(0,q.opts.length).includes(q.correct),title+' lệch đáp án');
     assert.equal(new Set(q.opts.map(option=>normalizeOption(option,q.prompt))).size,q.opts.length,title+' có lựa chọn trùng');
    }
    if(q.kind==='exact'){
     assert.ok(typeof q.correct==='string'&&q.correct.trim(),title+' thiếu đáp án điền');
     if(q.numeric)assert.ok(Number.isSafeInteger(integer(q.correct)),title+' có đáp án số sai');
    }
    if(q.kind!=='manual')answers[qIndex]=q.correct;
    if(e.displayNumber){
     assert.ok(q.prompt?.trim(),title+' thiếu câu dẫn');
     if(q.kind==='manual')assert.ok(q.answer?.trim(),title+' thiếu gợi ý chấm');
     const key=norm(q.prompt);
     assert.ok(!seen.has(key),title+' có câu trùng trong đề');
     seen.add(key);
    }
   }
   const record=historyRecord({sid:s.id,index:i,finished:123,answers});
   assert.equal(record.verified,true,title);
   assert.ok(Math.abs(record.score-e.plan.auto)<0.0001,title+' chấm khác trình duyệt');
   assert.equal(validMarks(s.id+'-'+i+'-123',e.plan.manual),true,title);
   total++;
  }
  assert.equal(validExamIndex(s.id,s.exams.length),false);
 }
 assert.equal(total,277);
});

test('Các mã đề đã phát hành giữ nguyên rubric chấm của 157 đề cũ',()=>{
 const original={};
 for(const s of subjects){
  for(const [i,e] of s.exams.entries()){
   if(!e.displayNumber)original[s.id+'-'+i]=bank[s.id+'-'+i];
  }
 }
 assert.equal(Object.keys(original).length,157);
 // SHA-256 of JSON.stringify() applied to the rubric from commit fc2a6b8.
 assert.equal(createHash('sha256').update(JSON.stringify(original)).digest('hex'),'5e755fdfadc5ec422fd47f4202df9b38dd4b1098b886656ff339bf5f1e741ea1');
});

test('Đề hiện hành đủ đa dạng và cân bằng đáp án bốn lựa chọn theo môn',t=>{
 for(const s of subjects){
  const active=s.exams.filter(e=>!e.archived);
  assert.equal(active.length,s.id==='anh'?27:26);
  const choices=active.flatMap(e=>e.items.filter(q=>q.kind==='mc'&&q.opts.length===4));
  const unique=new Set(choices.map(q=>norm(q.prompt))).size;
  const distribution=letters.map(letter=>choices.filter(q=>q.correct===letter).length);
  const duplicateRate=(choices.length-unique)/choices.length*100;
  t.diagnostic(`${s.name}: ${unique}/${choices.length} câu khác nhau; lặp ${duplicateRate.toFixed(1)}%; A/B/C/D ${distribution.join('/')}`);
  assert.ok(Math.max(...distribution)-Math.min(...distribution)<=1,s.name+' mất cân bằng A/B/C/D');
  if(needsVariety.has(s.id)){
   assert.ok(unique>=150,s.name+' chưa đủ 150 câu bốn lựa chọn khác nhau');
   assert.ok(duplicateRate<28,s.name+' lặp quá nhiều');
  }
 }
});

test('Có 20 bài tự luận Toán và các đề nghe mới giữ đúng tệp âm thanh',()=>{
 const maths=subjects.find(s=>s.id==='toan').exams.filter(e=>e.displayNumber);
 const writing=maths.flatMap(e=>e.items.filter(q=>q.kind==='manual'));
 assert.equal(writing.length,20);
 assert.equal(new Set(writing.map(q=>norm(q.prompt))).size,20);
 assert.ok(writing.every(q=>q.pts===4));
 const english=subjects.find(s=>s.id==='anh').exams;
 for(const e of english.filter(exam=>exam.displayNumber)){
  assert.ok(e.audioIndex>=7&&e.audioIndex<27);
  const original=english[e.audioIndex];
  const audios=exam=>exam.items.filter(q=>q.kind==='info'&&q.audio).map(q=>q.audio);
  assert.deepEqual(audios(e),audios(original));
  const winningChoices=exam=>exam.items.filter(q=>q.kind==='mc').map(q=>[q.prompt,q.opts[letters.indexOf(q.correct)]]);
  assert.deepEqual(winningChoices(e),winningChoices(original));
  assert.ok(e.key.includes('Kịch bản bài nghe:'));
 }
});
