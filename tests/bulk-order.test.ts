import assert from 'node:assert/strict';
import {QURRA} from '../legacy/lib/qurra';
import {orderBulkCertificates} from '../legacy/lib/orderBulkCertificates';
const rows=['student2','student1'].flatMap(studentId=>['','1010'].flatMap(tariqNumber=>
 QURRA.flatMap(q=>q.rawis.map(rawi=>({studentId,studentName:'same',qariId:q.id,rawi,tariqNumber,qiraahName:''})))));
const mixed=rows.slice(0,40).reverse().flatMap((row,i)=>[row,rows[79-i]]);
assert.deepEqual(orderBulkCertificates(mixed),rows);
const fallback={...rows[0],qiraahName:'مِنَ الطَّيِّبَةِ'};
assert.deepEqual(orderBulkCertificates([fallback,rows[19]]),[rows[19],fallback]);
console.log('PASS two students, twenty readings per scope, route heading fallback');
const make=(issuerKey:string,registrationNumber:string,i:number)=>({...rows[i],issuerKey,registrationNumber});
const a=make('a','2601-0101',0),b=make('b','2602-0101',0);
const award={...a,ashrIssuer:'issuer',registrationNumber:''};
const later=make('a','2601-0401',20),other=make('a','2601-0201',40);
assert.deepEqual(orderBulkCertificates([b,later,other,award,a]),[a,award,later,other,b]);
