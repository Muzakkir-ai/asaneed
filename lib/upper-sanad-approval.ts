import {createHash} from 'node:crypto';
import type {BuilderLibrary,BuilderChain} from '../legacy/lib/bookBuilder';
import {explicitUpperSanadEvidence} from '../legacy/lib/upperSanadEvidence';
import {validateRoute} from '../legacy/lib/sanadConsistency';

// Owner-authorized comparison approvals dated 2026-11-30.
// These are source/version pins, not production table checksums or writes.
// Approval is invalidated when the bound route, source, or reviewed path changes.
const PINS = [
  {
    "route_code": "1021",
    "revision": 7,
    "parent_revision": 7,
    "continuation_hash": "0a16422562886f568d27b7cc5905614955e47015135e414e117fcb4feee02eb3",
    "source_id": "3b725fe2-2be9-467d-97e8-53673126ed84",
    "source_hash": "4367c290631bcc6fa29920eb65d4831bd1d59d0c2c33568aebcf5202d67d7eac"
  },
  {
    "route_code": "1070",
    "revision": 9,
    "parent_revision": 2,
    "continuation_hash": "269a66900d7d39c8492c40e84be8a965f6e7a5553fbf81635f9c3ef53b51bf7a",
    "source_id": "fe4f6ab0-f135-470a-9631-93eade138a76",
    "source_hash": "1fcaa5e74d44e4d3098f920fe200c973cf9f0457d9bdd8e38a75ca39ed2f755d"
  },
  {
    "route_code": "1071",
    "revision": 8,
    "parent_revision": 2,
    "continuation_hash": "269a66900d7d39c8492c40e84be8a965f6e7a5553fbf81635f9c3ef53b51bf7a",
    "source_id": "7caf4df4-e078-4653-b049-bd220f96bacc",
    "source_hash": "48d222c1a8363ad772a441762e4ad796711ae258a5d52f393bcf0bb3c9b66ead"
  },
  {
    "route_code": "1072",
    "revision": 7,
    "parent_revision": 2,
    "continuation_hash": "fd5ea9b30cee5dd9388abf3510598aad72bd453c3a4f1fcb34f3b82b45883416",
    "source_id": "0e8def16-bc4c-4b5c-b70e-5ee7720bd457",
    "source_hash": "93943dfa5451bf8cc5d00b59c6158b0d8c312b28571bc535e4befe66475acc0b"
  },
  {
    "route_code": "1073",
    "revision": 9,
    "parent_revision": 2,
    "continuation_hash": "fd5ea9b30cee5dd9388abf3510598aad72bd453c3a4f1fcb34f3b82b45883416",
    "source_id": "f878636f-8687-4757-859a-0c4a296da569",
    "source_hash": "0808f9918f9dd20d0ae04eaf5c6637723c273c0df03cc8e5a1f9aa02513e28dc"
  },
  {
    "route_code": "1074",
    "revision": 8,
    "parent_revision": 2,
    "continuation_hash": "5dc8fd33a2af74af1c379fe462e8860f52fe83044165e8e662f72025045ce4d9",
    "source_id": "af1c5d30-6ed1-4433-8e67-169e20880f4c",
    "source_hash": "fdb571de179cecddf14e792403deb6cb37dd097565d8da93d9415c86f492e8a8"
  },
  {
    "route_code": "1075",
    "revision": 9,
    "parent_revision": 2,
    "continuation_hash": "5dc8fd33a2af74af1c379fe462e8860f52fe83044165e8e662f72025045ce4d9",
    "source_id": "7c1edfab-3260-4b33-b2bf-f4e2f3413fcd",
    "source_hash": "33625173c6bdd1f906a67f110a9e6de1ac0fd226dacd87c6a33f1a549351058a"
  },
  {
    "route_code": "1078",
    "revision": 2,
    "parent_revision": 2,
    "continuation_hash": "48d639688ec460f6eb32a28b12205b13c8511846732ebf9b9d3aa7f9c2ffb5d0",
    "source_id": null,
    "source_hash": null
  },
  {
    "route_code": "1079",
    "revision": 2,
    "parent_revision": 2,
    "continuation_hash": "e3b89ff0b00f61b88172c28b1252d910525b903138ba2a31a858ac936ee2a563",
    "source_id": null,
    "source_hash": null
  }
] as const;
const digest=(value:string)=>createHash('sha256').update(value,'utf8').digest('hex');
export function approvedUpperComparison(lib:BuilderLibrary,route:BuilderChain,audit=validateRoute(lib,route)){
 const pin=PINS.find(p=>p.route_code===route.route_code);
 const evidence=explicitUpperSanadEvidence(lib,route);
 const parent=lib.chains.find(c=>c.id===route.book_chain_id&&!c.archived);
 if(!pin||!evidence?.valid||!route.confirmed||!parent?.confirmed||route.revision!==pin.revision||parent.revision!==pin.parent_revision||digest(route.continuation)!==pin.continuation_hash||evidence.ref.sourceId!==pin.source_id||audit.status==='error'||audit.pathsChecked===0||audit.pathsChecked!==audit.pathsMatched)return false;
 if(pin.source_id){const source=(lib.continuationSections||[]).filter(s=>s.id===pin.source_id&&!s.continuation);if(source.length!==1||digest(source[0].body)!==pin.source_hash)return false;}
 return true;
}
export const UPPER_COMPARISON_APPROVAL_DATE='2026-11-30';
