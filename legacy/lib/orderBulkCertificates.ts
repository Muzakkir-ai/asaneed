import {QURRA} from './qurra';

type Row={studentId?:string;studentName:string;qariId:string;rawi:string;qiraahName:string;tariqNumber?:string};
const readings=QURRA.flatMap(q=>q.rawis.map(rawi=>q.id+'|'+rawi));
function rank(c:Row){
 const i=readings.indexOf(c.qariId+'|'+c.rawi);
 if(i<0)return readings.length*2;
 const heading=c.qiraahName.replace(/[ً-ٰٟـ]/gu,'');
 const tayyiba=!!c.tariqNumber?.trim()||/الطيبة|طيبة النشر|الكبرى/u.test(heading);
 return i+(tayyiba?readings.length:0);
}

// Keep first student appearance and the dashboard order within a reading.
export function orderBulkCertificates<T extends Row>(rows:T[]):T[]{
 const groups=new Map<string,T[]>();
 for(const row of rows){
  const id=row.studentId||row.studentName;
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id)!.push(row);
 }
 return Array.from(groups.values()).flatMap(group=>group.sort((a,b)=>rank(a)-rank(b)));
}
