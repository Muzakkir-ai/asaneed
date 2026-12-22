import assert from 'node:assert/strict';
import {frameFor,frameNames,frameRevision,toneFrame} from '../legacy/lib/certificateFrames';
import {allowedAsset} from '../legacy/lib/assetPaths';

for(const code of ['03','04']){
 assert.equal(frameFor(code,true,'من الطيبة','107'),'muzz-umar');
 assert.equal(frameFor(code,false,'من طريق الدرة'),'shatbiya-durrah');
}
assert.equal(frameFor('01',false,'من طريق المستنير','101'),'tayyiba');
assert.equal(frameFor('05',false,'مِنَ الطَّيِّبَةِ'),'tayyiba');
assert.equal(frameFor('05',false,'من طريق الدرة'),'others');
assert.equal(frameFor('01',false,'من طريق الشاطبية'),'shatbiya-durrah');
assert.equal(toneFrame('#785321 #c69c54','ashr-sd','#ffffff'),'#785321 #c69c54');
assert.equal(toneFrame('#1c3354 #5180b4','shatbiya-durrah','#5180b4'),'#5180b4 #98b4d3');
for(const n of frameNames)assert.ok(allowedAsset(frameRevision,'templates/borders/'+n+'.svg'));
assert.ok(!allowedAsset('main','templates/borders/others.svg'));
assert.ok(!allowedAsset(frameRevision,'templates/borders/../ashr-v1.html.gz'));
assert.equal(toneFrame('#63382c #c17d51','others','#5180b4'),'#5180b4 #98b4d3');
