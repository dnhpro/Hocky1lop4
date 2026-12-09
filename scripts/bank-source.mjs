import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const appPath=new URL('../src/app.js',import.meta.url);
const legacyPath=new URL('../src/data/legacy.json',import.meta.url);
const audioPath=new URL('../assets/audio-files.json',import.meta.url);
export const currentPath=new URL('../src/data/current.json',import.meta.url);
export const rubricPath=new URL('../lib/grading-bank.js',import.meta.url);

export async function loadSource(){
 const [app,legacy,current,audio]=await Promise.all([appPath,legacyPath,currentPath,audioPath].map(path=>readFile(path,'utf8')));
 return {app,legacy,current,audio};
}

export function readBrowserBank({app,legacy,current,audio}){
 const startup=app.lastIndexOf('const pairMatch=');
 if(startup<0)throw Error('Không tìm thấy mã nguồn ngân hàng đề.');
 const script=app.slice(0,startup).replace(/^import .*?;$/gm,'');
 const source=`const BANK=${legacy};const CURRENT_EXAMS=${current};const AUDIO_FILES=${audio};
 for(const subject of BANK){
  for(const exam of subject.exams)if(exam.title.startsWith('Đề mở rộng'))exam.archived=true;
  subject.exams.push(...(CURRENT_EXAMS[subject.id]||[]));
 }`+script+`
 BANK.map(s=>({id:s.id,name:s.name,exams:s.exams.map(e=>({
  ...e,items:make(s,e),plan:gradingPlan(s,e),manualAnswers:make(s,e).map(q=>q.kind==='manual'?answerText(s,e,q):null)
 }))}));`;
 const bank=vm.runInNewContext(source,{window:{addEventListener(){}},document:{getElementById(){}}},{timeout:5000});
 return JSON.parse(JSON.stringify(bank));
}

export function buildRubric(subjects){
 const entries=subjects.flatMap(s=>s.exams.map((exam,index)=>{
  const questions=Object.fromEntries(exam.items.flatMap((q,i)=>{
   if(q.kind==='info')return [];
   const answer=(q.kind==='mc'||q.kind==='exact')&&q.correct!=null&&q.correct!==''
    ? {correct:q.correct,numeric:q.numeric===true}
    : {};
   return [[String(i),{kind:q.kind,pts:q.pts,...answer}]];
  }));
  return [s.id+'-'+index,{name:s.name,title:exam.title,manual:exam.plan.manual,auto:exam.plan.auto,questions}];
 }));
 return entries;
}

export function rubricSource(entries){
 return '// Cập nhật bằng npm run content:build.\nexport default {\n'+entries.map(([k,v])=>` ${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')+'\n};\n';
}

export function norm(value){
 return String(value??'').normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g,' ').trim();
}
export function normalizeOption(value,prompt){
 // Capitalization questions deliberately compare spellings that differ only in case.
 return /cách viết nào đúng/i.test(prompt)?value.normalize('NFC').trim():norm(value);
}
