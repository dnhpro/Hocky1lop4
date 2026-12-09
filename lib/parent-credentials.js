import {createHmac} from 'node:crypto';
import {sha} from './family-data.js';

export function derivedParentToken(accountId,id){
 const secret=process.env.PARENT_TOKEN_SECRET;
 if(!secret)return null;
 if(secret.length<32)throw Object.assign(Error('Cấu hình khóa phụ huynh chưa hợp lệ.'),{status:503});
 return id+createHmac('sha256',secret).update('parent/v1:'+accountId+':'+id).digest('hex').slice(0,32);
}

export function parentHash(child){
 return child.parentHash||(child.parentToken?sha(child.parentToken):null);
}

export function legacyChildHash(child){
 return child.childHash||(child.childToken?sha(child.childToken):null);
}

export function migrateRoster(account){
 if(!process.env.PARENT_TOKEN_SECRET||!account.children?.some(c=>c.parentToken||c.childToken))return account;
 derivedParentToken(sha(account.username),account.children[0].id);
 return {...account,children:account.children.map(child=>{
  const {parentToken,childToken,...rest}=child;
  return {...rest,...(parentToken?{parentHash:parentHash(child)}:{}),...(childToken?{childHash:legacyChildHash(child)}:{})};
 })};
}
