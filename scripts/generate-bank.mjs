import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {buildRubric,currentPath,loadSource,norm,normalizeOption,readBrowserBank,rubricPath,rubricSource} from './bank-source.mjs';

const letters=['A','B','C','D'];
const isOriginalExtra=e=>!e.displayNumber&&e.title.startsWith('Đề mở rộng');
const stableKey=value=>createHash('sha256').update(value).digest('hex');
function seededOrder(values,seed,label){
 return values.map(value=>({value,key:stableKey(seed+'|'+label(value))}))
  .sort((a,b)=>a.key.localeCompare(b.key))
  .map(entry=>entry.value);
}

async function loadLessons(id){
 const input=await readFile(new URL('../content/'+id+'.txt',import.meta.url),'utf8');
 const lessons=[];
 let lesson;
 for(const [index,raw] of input.split('\n').entries()){
  const line=raw.trim();
  if(!line)continue;
  if(line.startsWith('# ')){
   lesson={title:line.slice(2),passage:[],questions:[],writing:[]};
   lessons.push(lesson);
  }else if(!lesson)throw Error(`${id}:${index+1} thiếu chủ đề.`);
  else if(line.startsWith('> '))lesson.passage.push(line.slice(2));
  else if(line.startsWith('!')){
   const [prompt,answer,...extra]=line.slice(1).split('|').map(s=>s.trim());
   if(!prompt||!answer||extra.length)throw Error(`${id}:${index+1} thiếu bài tự luận hoặc gợi ý.`);
   lesson.writing.push({prompt,answer});
  }else{
   const [prompt,...opts]=line.split('|').map(s=>s.trim());
   if(!prompt||opts.length!==4||opts.some(opt=>!opt)||new Set(opts.map(opt=>normalizeOption(opt,prompt))).size!==4){
    throw Error(`${id}:${index+1} cần bốn lựa chọn khác nhau.`);
   }
   lesson.questions.push({prompt,opts});
  }
 }
 return lessons;
}

function authoredItems(lesson,questions,points){
 const intro={kind:'info',text:[lesson.title,...lesson.passage].join('\n\n')};
 const automatic=questions.map(({prompt,opts},i)=>({kind:'mc',label:'Câu '+(i+1),prompt,opts,correct:'A',pts:1}));
 const [writing]=lesson.writing;
 if(lesson.writing.length!==1)throw Error('Cần một câu tự luận cho '+lesson.title);
 return [intro,...automatic,{kind:'manual',label:'Tự luận',...writing,pts:points}];
}

function spreadLessons(lessons,id){
 const count=20,perExam=8;
 const sets=Array.from({length:count},()=>[]);
 // Start from all unique questions once. Spread each topic across the 20 practice exams.
 const questions=lessons.flatMap((lesson,topic)=>seededOrder(lesson.questions,id+'-'+topic,q=>q.prompt));
 if(new Set(questions.map(q=>norm(q.prompt))).size!==questions.length)throw Error(id+' có câu dẫn trùng trong ngân hàng soạn mới.');
 for(const [i,question] of questions.entries())sets[i%count].push(question);
 const extras=seededOrder(questions,id+'-review',q=>q.prompt);
 let cursor=0;
 for(const set of sets){
  while(set.length<perExam){
   const question=extras[cursor++%extras.length];
   if(!set.includes(question))set.push(question);
  }
  if(set.length!==perExam)throw Error('Cần chỉnh số câu phân bổ cho '+id);
 }
 return sets.map((questions,i)=>{
  const lesson=lessons[i%lessons.length];
  const items=authoredItems({...lesson,title:'Ôn tập tổng hợp'},questions,2);
  items.at(-1).label='Tự luận · '+lesson.title;
  return items;
 });
}

function canShuffle(q){
 return q.kind==='mc'&&q.opts.length===4&&!q.diagram&&!q.opts.every(opt=>/^Clock [A-D]$/.test(opt)||/^Thứ (nhất|hai|ba|tư)$/.test(opt));
}

function distributeAnswers(subject,editions){
 const counts=Object.fromEntries(letters.map(l=>[l,0]));
 const chosen=editions.flatMap((exam,edition)=>exam.items.filter(canShuffle).map(q=>({q,edition})));
 const fixed=[...subject.exams.filter(e=>!isOriginalExtra(e)).flatMap(e=>e.items),
  ...editions.flatMap(e=>e.items.filter(q=>!canShuffle(q)))];
 for(const q of fixed)if(q.kind==='mc'&&q.opts.length===4)counts[q.correct]++;
 for(const {q,edition} of chosen){
  const correctIndex=letters.indexOf(q.correct);
  const correct=q.opts[correctIndex];
  const distractors=q.opts.slice();
  distractors.splice(correctIndex,1);
  const other=seededOrder(distractors,`${subject.id}:${edition}:${q.prompt}`,opt=>opt);
  const min=Math.min(...Object.values(counts));
  const choices=letters.filter(l=>counts[l]===min);
  const slot=seededOrder(choices,`${subject.id}:${edition}:${q.label}`,l=>l)[0];
  other.splice(letters.indexOf(slot),0,correct);
  q.opts=other;q.correct=slot;
  counts[slot]++;
 }
}

function answerKey(items){
 const answers=items.flatMap(q=>{
  if(q.kind==='info')return [];
  const answer=q.kind==='mc'?`${q.correct}. ${q.opts[letters.indexOf(q.correct)]}`:q.correct??q.answer;
  return [q.label+': '+answer];
 });
 const listening=items.filter(q=>q.kind==='info'&&q.audio).map(q=>q.audio);
 if(listening.length)answers.push('Kịch bản bài nghe:',...listening);
 return answers.join('\n');
}

function makeEdition(subject,original,index,items){
 const number=original.title.match(/\d+$/)?.[0];
 const ordinal=index+subject.exams.filter(e=>!isOriginalExtra(e)).length+(subject.id==='anh'?1:0);
 if(!number)throw Error('Đề luyện thêm thiếu số.');
 return {title:'Đề luyện thêm mới '+String(index+1).padStart(2,'0'),displayNumber:ordinal,
  ...(subject.id==='anh'?{audioIndex:subject.exams.indexOf(original)}:{}),items};
}

function copyEnglish(exam){
 return exam.items.map((q,i)=>q.kind==='manual'?{...q,answer:exam.manualAnswers[i]}:{...q});
}

const check=process.argv.includes('--check');
const source=await loadSource();
const subjects=readBrowserBank(source).map(s=>({...s,exams:s.exams.filter(e=>!e.displayNumber)}));
const editions={};
for(const s of subjects){
 const lessons=s.id==='anh'?null:await loadLessons(s.id);
 let itemSets;
 if(s.id==='viet')itemSets=lessons.map(lesson=>authoredItems(lesson,lesson.questions,10-lesson.questions.length));
 else if(!['toan','anh'].includes(s.id))itemSets=spreadLessons(lessons,s.id);

 const originals=s.exams.filter(isOriginalExtra);
 if(originals.length!==20)throw Error('Thiếu đề cần cập nhật ở '+s.id);
 const newExams=originals.map((original,index)=>{
  let items;
  if(s.id==='toan'){
   items=original.items.filter(q=>!['Câu 13','Câu 14','Câu 15','Câu 16'].includes(q.label)).map(q=>({...q}));
   items.push({kind:'manual',label:'Tự luận',...lessons[0].writing[index],pts:4});
  }else if(s.id==='anh')items=copyEnglish(original);
  else items=itemSets[index];
  return makeEdition(s,original,index,items);
 });
 distributeAnswers(s,newExams);
 editions[s.id]=newExams.map(e=>({...e,key:answerKey(e.items)}));
}
const current=JSON.stringify(editions)+'\n';
const merged=readBrowserBank({...source,current});
const files=new Map([[currentPath,current],[rubricPath,rubricSource(buildRubric(merged))]]);
const dataDirectory=new URL('../src/data/',import.meta.url);
const original=JSON.parse(source.legacy);
const catalog=original.map(subject=>{
 const exams=[...subject.exams.map(e=>e.title.startsWith('Đề mở rộng')?{...e,archived:true}:e),...editions[subject.id]];
 files.set(new URL(subject.id+'.json',dataDirectory),JSON.stringify(exams)+'\n');
 const metadata=exams.map(({title,displayNumber,archived,audioIndex})=>({title,displayNumber,archived,audioIndex}));
 return {...subject,exams:metadata};
});
files.set(new URL('catalog.json',dataDirectory),JSON.stringify(catalog)+'\n');
for(const [path,body] of files){
 if(check){
  if(await readFile(path,'utf8')!==body)throw Error('Ngân hàng đề chưa đồng bộ: '+path.pathname+'. Chạy npm run content:build.');
 }else await writeFile(path,body);
}
