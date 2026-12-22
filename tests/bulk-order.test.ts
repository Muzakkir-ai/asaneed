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
