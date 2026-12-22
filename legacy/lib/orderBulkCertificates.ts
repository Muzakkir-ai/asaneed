import {QURRA} from './qurra';

type Row={issuerKey?:string;registrationNumber?:string;ashrIssuer?:string;issuerCode?:string;studentId?:string;studentName:string;qariId:string;rawi:string;qiraahName:string;tariqNumber?:string};
const readings=QURRA.flatMap(q=>q.rawis.map(rawi=>q.id+'|'+rawi));
function rank(c:Row){
 if(c.ashrIssuer)return readings.length-0.5;
 const i=readings.indexOf(c.qariId+'|'+c.rawi);
 if(i<0)return readings.length*2;
 const heading=c.qiraahName.replace(/[ً-ٰٟـ]/gu,'');
 const tayyiba=!!c.tariqNumber?.trim()||/الطيبة|طيبة النشر|الكبرى/u.test(heading);
 return i+(tayyiba?readings.length:0);
}

// Issuer registration order, then student list order, then transmission order.
export function orderBulkCertificates<T extends Row>(rows:T[]):T[]{
 const issuers=new Map<string,{code:number;students:Map<string,T[]>}>();
 for(const row of rows){
  const key=row.issuerKey||'';
  const code=Number(row.issuerCode??row.registrationNumber?.match(/^\d{2}(\d+)-/)?.[1]??Infinity);
  if(!issuers.has(key))issuers.set(key,{code,students:new Map()});
  const issuer=issuers.get(key)!;
  issuer.code=Math.min(issuer.code,code);
  const id=row.studentId||row.studentName;
  if(!issuer.students.has(id))issuer.students.set(id,[]);
  issuer.students.get(id)!.push(row);
 }
 return [...issuers.values()].sort((a,b)=>a.code-b.code)
  .flatMap(({students})=>[...students.values()].flatMap(group=>group.sort((a,b)=>rank(a)-rank(b))));
}
