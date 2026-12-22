import assert from 'node:assert/strict';
import {printWarnings,columnClearanceMm} from '../legacy/lib/visiblePrintBounds';
import {studioBase,allowedAsset} from '../legacy/lib/assetPaths';
const sha='a'.repeat(40);
assert.equal(studioBase('https://cdn.jsdelivr.net/gh/Muzakkir-ai/fonts@'+sha),'/api/certificate-assets/'+sha);
assert.equal(studioBase('https://raw.githubusercontent.com/Muzakkir-ai/fonts/'+sha),'/api/certificate-assets/'+sha);
assert.equal(studioBase('https://cdn.jsdelivr.net/gh/other/fonts@main'),'https://cdn.jsdelivr.net/gh/other/fonts@main');
for(const path of ['svg/basmalah.svg','svg/mashaykh/04/name.svg','fonts/MAJALLA.TTF','svg/riwayah-aimma/common/imam.svg'])assert.ok(allowedAsset(sha,path));
for(const path of ['.env','svg/catalog.json','svg/../n','fonts/another.ttf','svg/private.svg','svg/riwayah-aimma/../private.svg'])assert.ok(!allowedAsset(sha,path));
assert.ok(!allowedAsset('../main','svg/ijazah.svg'));
for(const z of [.65,.87,1,1.59]){
 const box=(top:number,bottom:number,left=16,right=281)=>({top:top*z,bottom:bottom*z,left:left*z,right:right*z});
 const page=box(0,210,0,297),head=[box(15,50)],body=[box(52,165)],foot=[box(168,194)];
 const rightColumn=box(168,194,193,281);
 assert.ok(Math.abs(columnClearanceMm(page,rightColumn,[box(130,144)],188*z)-44)<1e-6);
 const centeredPrayer=box(156,165,108,189);
 const clearance=(line:ReturnType<typeof box>)=>columnClearanceMm(page,rightColumn,[line,centeredPrayer]);
 assert.ok(Math.abs(clearance(box(145,154))-44)<1e-6);
 assert.ok(clearance(box(154,155,213,216))<44);
 assert.ok(clearance(box(154,165,260,281))>44);
 assert.deepEqual(printWarnings(page,body,foot,head),[]);
 assert.match(printWarnings(page,body,[box(165.1,194)],head)[0],/0.10/);
 assert.match(printWarnings(page,body,[box(164,194)],head)[0],/تداخل/);
 assert.match(printWarnings(page,body,foot,[box(15,54)])[0],/العنوان/);
 assert.match(printWarnings(page,body,foot,head,[[box(154,160)],[box(159,165)]])[0],/الخاتمة/);
 assert.match(printWarnings(page,body,[box(167,200)],head)[0],/السفلي/);
 assert.deepEqual(printWarnings(page,[box(52,169,120,160)],[box(168,194,20,80)],head),[]);
}
console.log('PASS print clearances and asset restrictions');
