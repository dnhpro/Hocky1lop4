import assert from 'node:assert/strict';
import {test} from 'node:test';
import {correct,integer,merge,validMarks} from '../lib/family-data.js';
import {derivedParentToken,legacyChildHash,migrateRoster,parentHash} from '../lib/parent-credentials.js';
import {sha} from '../lib/family-data.js';
import bank from '../lib/grading-bank.js';

test('Đọc số nguyên Việt Nam và chấm đáp án',()=>{
 for(const value of ['2 200','2.200','2200,0','2200.0'])assert.equal(integer(value),2200);
 for(const value of ['2,2','2.20','1 200.300',''])assert.ok(Number.isNaN(integer(value)));
 assert.equal(correct({kind:'exact',correct:'2 200',numeric:true},'2.200'),true);
 assert.equal(correct({kind:'exact',correct:'Hà Nội'},' hà nội! '),true);
 assert.equal(correct({kind:'mc',correct:'A'},'B'),false);
});

test('Gộp lịch sử chống trùng và tính lại điểm',()=>{
 const r={sid:'toan',index:0,finished:2000,elapsed:1000,score:999,answers:{1:'B'}};
 const pending={sid:'toan',index:0,start:1000,answers:{1:'B'}};
 const old=merge(null,{history:[],drafts:[pending]},'legacy',1500);
 const result=merge(old,{history:[r,r]},'legacy',2500);
 assert.equal(result.history.length,1);
 assert.equal(result.history[0].score,0.5);
 assert.equal(result.drafts.length,0);
 assert.equal(result.examProgress.completed['toan-0'].count,1);
});

test('Điểm tự luận nằm trong giới hạn của rubric đúng phiên bản',()=>{
 for(const index of [0,26]){
  const {manual}=bank['toan-'+index], attempt='toan-'+index+'-2000';
  assert.equal(validMarks(attempt,manual),true);
  const [key]=Object.keys(manual);
  assert.equal(validMarks(attempt,{[key]:manual[key]+0.01}),false);
 }
 assert.equal(validMarks('toan-999-2000',{}),false);
});

test('Chuyển roster cũ sang hash và giữ mã HMAC ổn định',()=>{
 const previous=process.env.PARENT_TOKEN_SECRET;
 process.env.PARENT_TOKEN_SECRET='x'.repeat(32);
 try{
  const username='test-account',id='a'.repeat(32),oldParent=id+'b'.repeat(32),oldChild=id+'c'.repeat(32);
  const roster=migrateRoster({username,children:[{id,name:'Học sinh',parentToken:oldParent,childToken:oldChild}]});
  const [child]=roster.children;
  assert.equal(child.parentToken,undefined);
  assert.equal(child.childToken,undefined);
  assert.equal(parentHash(child),sha(oldParent));
  assert.equal(legacyChildHash(child),sha(oldChild));
  const generated=derivedParentToken(sha(username),id);
  assert.match(generated,/^[a-f0-9]{64}$/);
  assert.equal(generated.slice(0,32),id);
  assert.equal(generated,derivedParentToken(sha(username),id));
  assert.notEqual(generated,derivedParentToken(sha('other-account'),id));
 }finally{
  if(previous===undefined)delete process.env.PARENT_TOKEN_SECRET;
  else process.env.PARENT_TOKEN_SECRET=previous;
 }
});
