import catalog from './data/catalog.json' with {type:'json'};
const loaders={
 toan:()=>import('./data/toan.json'),
 viet:()=>import('./data/viet.json'),
 khoa:()=>import('./data/khoa.json'),
 su:()=>import('./data/su.json'),
 cong:()=>import('./data/cong.json'),
 anh:()=>import('./data/anh.json'),
};
const pending=new Map();
export const BANK=catalog;

export function loadSubject(id){
 const s=BANK.find(subject=>subject.id===id);
 if(!s)return Promise.resolve(null);
 if(!pending.has(id)){
  const request=loaders[id]().then(({default:exams})=>{
   exams.forEach((exam,i)=>Object.assign(s.exams[i],exam));
   return s;
  }).catch(error=>{pending.delete(id);throw error});
  pending.set(id,request);
 }
 return pending.get(id);
}
