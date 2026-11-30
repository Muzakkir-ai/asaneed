import type {BuilderChain,BuilderLibrary} from './bookBuilder';
import {sanadKey} from './unifiedSanad';

/** Explicit, owner-reviewed evidence for specified route IDs ONLY.
 * These are versioned read-only source associations, not continuation records,
 * not new book titles, not permissions, and not scholarly confirmations.
 * The Durrah lists are indexed name witnesses, NOT verbatim transcription.
 * sourceId for a Durrah record is its preserved RIWAYAH record, never a
 * tilawah source ID or a selectable continuation. The citation is the witness.
 */
type PersonWitness={id:string;name:string};
export type UpperEvidence={routeId:string;routeCode:string;bookId:string;parentId:string;authorId:string;qariId:string;rawi:string;scope:string;parents:PersonWitness[];children:PersonWitness[];kind:'independent'|'tilawah'|'published';sourceId:string|null;citation:string;url:string;printed:string[];authorName?:string;parentUrl?:string;rawiClause?:string;notes?:string[]};
export const REVIEWED_UPPER_EVIDENCE:readonly UpperEvidence[]=[
  {
    "routeId": "55453854-6ab9-4806-96c1-33e3a5d11152",
    "routeCode": "1021",
    "bookId": "75a686a9-201d-40f9-8766-52843d691c60",
    "parentId": "d4630280-a7c3-46a8-bbe9-4abf02226d53",
    "authorId": "be205e3e-bac6-4330-8be9-b900d95a6402",
    "qariId": "asim",
    "rawi": "حفص",
    "scope": "kubra",
    "parents": [
      {
        "id": "e7951df4-7dd0-483e-9bad-aeb6de85605d",
        "name": "أبي محمد عبد الرحمن بن أحمد البغدادي"
      },
      {
        "id": "b7168347-e1cf-4fc1-9cd9-d700c25ca21a",
        "name": "أبي عبد الله محمد بن أحمد الصائغ المصري"
      },
      {
        "id": "54abdc11-8eef-401d-8d39-b81fa1c63385",
        "name": "أبي الحسن علي بن شجاع"
      },
      {
        "id": "683508d1-0392-4dca-b9c9-7224d0c9fb5d",
        "name": "أبي الفضل محمد بن يوسف الغزنوي"
      }
    ],
    "children": [
      {
        "id": "38ba849d-9a27-4b49-b92f-d2de7f602df9",
        "name": "أبي الحسين أحمد بن عبد القادر البغدادي"
      },
      {
        "id": "c61d74f3-96bc-4b9f-90c3-00f01ef73604",
        "name": "أبي الحسن علي بن أحمد الحمّامي البغدادي"
      },
      {
        "id": "edc33dee-d06a-439c-a8ad-d88739a15102",
        "name": "أبي بكر أحمد بن عبد الرحمن البختري البغدادي المعروف بـ الولي"
      },
      {
        "id": "a9b56e0a-9f68-4b77-9ab6-a71df2fb84ac",
        "name": "أبي جعفر أحمد بن محمد البغدادي الملقب بـ الفيل"
      },
      {
        "id": "14a6336c-f962-4010-b2d5-0b86ec8e3a80",
        "name": "أبي حفص عمرو بن الصباح النهشـلي"
      },
      {
        "id": "2b7e27cc-dfcb-4291-8368-e08b153bd64f",
        "name": "أبي عمر حفص بن سليمان الكوفي"
      }
    ],
    "kind": "independent",
    "sourceId": "3b725fe2-2be9-467d-97e8-53673126ed84",
    "citation": "المصباح — المرجع المستقل؛ النشر، طريق الحمامي عن الولي (قراءة الحروف لأحمد بن عبد القادر)",
    "url": "https://ar.wikisource.org/wiki/النشر_في_القراءات_العشر/الجزء_الأول",
    "printed": []
  },
  {
    "routeId": "866e0eec-db68-457c-9bda-53745cb126ad",
    "routeCode": "1070",
    "bookId": "d6cd0d9d-c7a8-5720-a24b-ea93cf5d00ea",
    "parentId": "6f25f75d-c201-475a-ba68-118fdd49c0c7",
    "authorId": "e07b2642-bbcd-4abe-9dbf-cf1f3d11e71c",
    "qariId": "abujafar",
    "rawi": "ابن وردان",
    "scope": "sughra",
    "parents": [],
    "children": [
      {
        "id": "7b6d48c2-ac11-4395-b0cd-13f3028776d5",
        "name": "أبي عبد الله محمد بن عبد الرحمن الحنفي"
      },
      {
        "id": "b7168347-e1cf-4fc1-9cd9-d700c25ca21a",
        "name": "أبي عبد الله محمد بن أحمد الصائغ المصري"
      },
      {
        "id": "bcdfcbf4-dbba-471b-911c-24ece84ef5ad",
        "name": "أبي إسحاق إبراهيم بن أحمد بن فارس الإسكندري"
      },
      {
        "id": "44a69ad1-e529-470d-a808-5b06dcb0df40",
        "name": "أبي اليمن زيد بن الحسن الكندي"
      },
      {
        "id": "5083c8b5-9eac-067f-9d6c-9559437a7309",
        "name": "أبي منصور محمد بن عبد الملك ابن خيرون البغدادي"
      },
      {
        "id": "f0ed3c68-2e1b-1cf2-2f95-d76513eff66b",
        "name": "أبي القاسم عبد السيد بن عتاب المقرئ"
      },
      {
        "id": "4901f599-52bf-7350-11e0-ea609364b51e",
        "name": "أبي طاهر محمد بن ياسين الحلبي"
      },
      {
        "id": "d7b86609-ff9b-4c4d-ba0e-4adc768efb3b",
        "name": "أبي الفرج محمد بن إبراهيم الشطوي"
      },
      {
        "id": "b2982c41-7ac1-4b6e-b137-d7e48fe06de5",
        "name": "أبي بكر محمد بن أحمد بن هارون الرازي"
      },
      {
        "id": "5305d204-9b1b-4360-a9c9-2a3413016947",
        "name": "أبي العباس الفضل بن شاذان الرازي"
      },
      {
        "id": "2cdd2347-b4d9-47e5-9848-0937db95b020",
        "name": "أبي الحسن أحمد بن يزيد الحُلواني"
      },
      {
        "id": "03c15006-57e9-471d-b03a-ca53f174b48d",
        "name": "أبِي مُوسَى عِيسَى بن مِينَا بن وَردَانَ المَدَنِي المُلقّب بـ قَالُونَ"
      },
      {
        "id": "19323336-9421-49e2-b608-2609667eb9f7",
        "name": "أبي الحارث عيسى بن وردان"
      }
    ],
    "kind": "tilawah",
    "sourceId": "fe4f6ab0-f135-470a-9631-93eade138a76",
    "citation": "تحبير التيسير — إسناد قراءة أبي جعفر، إسناد التلاوة",
    "url": "https://www.islambook.com/ar/library/heritage-0833ibnjazari-tahbirtaysir?section=13",
    "printed": [
      "محمد بن عبد الرحمن بن علي النحوي",
      "محمد بن أحمد ابن عبد الخالق المصري",
      "الكمال إبراهيم بن أحمد بن فارس التميمي",
      "أبو اليمن الكندي",
      "محمد بن عبد الملك بن الحسن بن خيرون البغدادي",
      "عبد السيد بن عتاب المقرئ",
      "أبو طاهر محمد بن ياسين الحلبي",
      "أبو الفرج الشطوي",
      "أبو بكر ابن هارون",
      "الفضل بن شاذان",
      "الحلواني",
      "قالون",
      "ابن وردان"
    ]
  },
  {
    "routeId": "dac5f604-bfbe-427f-ad1f-9e6987cf7574",
    "routeCode": "1073",
    "bookId": "d6cd0d9d-c7a8-5720-a24b-ea93cf5d00ea",
    "parentId": "6f25f75d-c201-475a-ba68-118fdd49c0c7",
    "authorId": "e07b2642-bbcd-4abe-9dbf-cf1f3d11e71c",
    "qariId": "yaqub",
    "rawi": "رَوح",
    "scope": "sughra",
    "parents": [],
    "children": [
      {
        "id": "ba8e938a-bec1-fe4b-d9f0-21d7dd47c7ff",
        "name": "أبي المعالي محمد بن أحمد ابن اللبان الدمشقي"
      },
      {
        "id": "b7168347-e1cf-4fc1-9cd9-d700c25ca21a",
        "name": "أبي عبد الله محمد بن أحمد الصائغ المصري"
      },
      {
        "id": "bcdfcbf4-dbba-471b-911c-24ece84ef5ad",
        "name": "أبي إسحاق إبراهيم بن أحمد بن فارس الإسكندري"
      },
      {
        "id": "44a69ad1-e529-470d-a808-5b06dcb0df40",
        "name": "أبي اليمن زيد بن الحسن الكندي"
      },
      {
        "id": "0123645f-08c5-4923-8f77-bc00cbcf2462",
        "name": "أبي محمد عبد الله بن علي البغدادي المعروف بـ سبط الخياط"
      },
      {
        "id": "2c94e4bf-b11b-4863-a63c-3ddc0e4d3f39",
        "name": "أبي طاهر أحمد بن علي ابن سوار البغدادي"
      },
      {
        "id": "b7f9c877-e0c6-4992-b768-4703a33abba5",
        "name": "أبي القاسم المسافر بن طيب البصري"
      },
      {
        "id": "7615382f-17ab-4677-8035-404d1ed12c28",
        "name": "أبي الحسن علي بن محمد ابن خشنام المالكي البصري"
      },
      {
        "id": "6b56326a-abb8-422a-a3d1-c90a7a52ba3b",
        "name": "أبي العباس محمد بن يعقوب المعدل التيمي"
      },
      {
        "id": "11ea05ae-2475-4bbc-9f1c-5d538873822c",
        "name": "أبي بكر محمد بن وهب الثقفي القزّاز"
      },
      {
        "id": "5742c016-c26f-4e26-8646-7cea8b2577c9",
        "name": "أبي الحسن روح بن عبد المؤمن الهذلي البصري"
      }
    ],
    "kind": "tilawah",
    "sourceId": "f878636f-8687-4757-859a-0c4a296da569",
    "citation": "تحبير التيسير، ص 189، إسناد قراءة يعقوب، إسناد التلاوة والحواشي",
    "url": "https://najafdesertlibrary.com/book/تحبير-التيسير-في-القراءات-العشر/v/1/p/189",
    "printed": [
      "محمد بن أحمد بالقاهرة المحروسة (حاشية ٦: أبو المعالي ابن اللبان)",
      "أبو عبد الله الصائغ",
      "أبو إسحاق الدمشقي",
      "زيد بن الحسن",
      "عبد الله بن علي",
      "أبو طاهر بن سوار",
      "أبو القاسم المسافر بن الطيب بن عباد البصري",
      "ابن خشنام",
      "أبو العباس التيمي",
      "ابن وهب",
      "روح"
    ]
  },
  {
    "routeId": "07d13ac4-935c-481e-a324-d7af1f947f1d",
    "routeCode": "1078",
    "bookId": "9c5632a0-4be2-4d74-994a-3eb969fcf080",
    "parentId": "bd1e8be3-450f-4d42-94bf-dd3014b0930d",
    "authorId": "2c94e4bf-b11b-4863-a63c-3ddc0e4d3f39",
    "authorName": "أبي طاهر أحمد بن علي ابن سوار البغدادي",
    "qariId": "yaqub",
    "rawi": "رُويس",
    "scope": "kubra",
    "parents": [
      {
        "id": "e7951df4-7dd0-483e-9bad-aeb6de85605d",
        "name": "أبي محمد عبد الرحمن بن أحمد البغدادي"
      },
      {
        "id": "b7168347-e1cf-4fc1-9cd9-d700c25ca21a",
        "name": "أبي عبد الله محمد بن أحمد الصائغ المصري"
      },
      {
        "id": "bcdfcbf4-dbba-471b-911c-24ece84ef5ad",
        "name": "أبي إسحاق إبراهيم بن أحمد بن فارس الإسكندري"
      },
      {
        "id": "44a69ad1-e529-470d-a808-5b06dcb0df40",
        "name": "أبي اليمن زيد بن الحسن الكندي"
      },
      {
        "id": "0123645f-08c5-4923-8f77-bc00cbcf2462",
        "name": "أبي محمد عبد الله بن علي البغدادي المعروف بـ سبط الخياط"
      }
    ],
    "children": [
      {
        "id": "1d2cef01-c2e9-4ecc-b0ed-98ceef5ed141",
        "name": "أبي علي الحسن بن أبي الفضل الشرمقاني"
      },
      {
        "id": "c61d74f3-96bc-4b9f-90c3-00f01ef73604",
        "name": "أبي الحسن علي بن أحمد الحمّامي البغدادي"
      },
      {
        "id": "4ceb57eb-5ed8-4e19-a563-c623d280480f",
        "name": "أبي القاسم عبد الله بن الحسن النخاس البغدادي"
      },
      {
        "id": "34b21ce5-7bab-46a2-b434-99f8815452c4",
        "name": "أبي بكر محمد بن هارون التمار الحنفي"
      }
    ],
    "kind": "published",
    "sourceId": null,
    "citation": "النشر في القراءات العشر، ج 1، كتاب المستنير (إسناد التلاوة)، ص 180–183، رويس: التمار عن النخاس عن الحمامي من طريق الشرمقاني",
    "url": "https://www.islamweb.net/ar/library/content/70/34/قراءة-يعقوب-رواية-رويس",
    "parentUrl": "https://ar.wikisource.org/wiki/النشر_في_القراءات_العشر/الجزء_الأول#كتاب_المستنير",
    "printed": [
      "عبد الرحمن بن أحمد بن علي البغدادي",
      "محمد بن أحمد بن عبد الخالق الصائغ",
      "إبراهيم بن فارس",
      "زيد بن الحسن الكندي",
      "سبط الخياط",
      "ابن سوار",
      "الشرمقاني",
      "الحمامي",
      "النخاس",
      "التمار",
      "رويس"
    ],
    "rawiClause": "عن الإمام أبي عبد الله محمد بن المتوكل البصري المعروف بـ رويس صاحب الرواية",
    "notes": []
  },
  {
    "routeId": "08ad2fd8-6003-482a-9aaa-2335112f08dc",
    "routeCode": "1079",
    "bookId": "9c5632a0-4be2-4d74-994a-3eb969fcf080",
    "parentId": "bd1e8be3-450f-4d42-94bf-dd3014b0930d",
    "authorId": "2c94e4bf-b11b-4863-a63c-3ddc0e4d3f39",
    "authorName": "أبي طاهر أحمد بن علي ابن سوار البغدادي",
    "qariId": "yaqub",
    "rawi": "رَوح",
    "scope": "kubra",
    "parents": [
      {
        "id": "e7951df4-7dd0-483e-9bad-aeb6de85605d",
        "name": "أبي محمد عبد الرحمن بن أحمد البغدادي"
      },
      {
        "id": "b7168347-e1cf-4fc1-9cd9-d700c25ca21a",
        "name": "أبي عبد الله محمد بن أحمد الصائغ المصري"
      },
      {
        "id": "bcdfcbf4-dbba-471b-911c-24ece84ef5ad",
        "name": "أبي إسحاق إبراهيم بن أحمد بن فارس الإسكندري"
      },
      {
        "id": "44a69ad1-e529-470d-a808-5b06dcb0df40",
        "name": "أبي اليمن زيد بن الحسن الكندي"
      },
      {
        "id": "0123645f-08c5-4923-8f77-bc00cbcf2462",
        "name": "أبي محمد عبد الله بن علي البغدادي المعروف بـ سبط الخياط"
      }
    ],
    "children": [
      {
        "id": "b7f9c877-e0c6-4992-b768-4703a33abba5",
        "name": "أبي القاسم المسافر بن طيب البصري"
      },
      {
        "id": "7615382f-17ab-4677-8035-404d1ed12c28",
        "name": "أبي الحسن علي بن محمد ابن خشنام المالكي البصري"
      },
      {
        "id": "6b56326a-abb8-422a-a3d1-c90a7a52ba3b",
        "name": "أبي العباس محمد بن يعقوب المعدل التيمي"
      },
      {
        "id": "11ea05ae-2475-4bbc-9f1c-5d538873822c",
        "name": "أبي بكر محمد بن وهب الثقفي القزّاز"
      }
    ],
    "kind": "published",
    "sourceId": null,
    "citation": "النشر في القراءات العشر، ج 1، كتاب المستنير (إسناد التلاوة)، ص 183–186، روح: ابن وهب عن المعدل عن ابن خشنام من طريق المسافر",
    "url": "https://www.islamweb.net/ar/library/content/70/34/قراءة-يعقوب-رواية-رويس",
    "parentUrl": "https://ar.wikisource.org/wiki/النشر_في_القراءات_العشر/الجزء_الأول#كتاب_المستنير",
    "printed": [
      "عبد الرحمن بن أحمد بن علي البغدادي",
      "محمد بن أحمد بن عبد الخالق الصائغ",
      "إبراهيم بن فارس",
      "زيد بن الحسن الكندي",
      "سبط الخياط",
      "ابن سوار",
      "المسافر بن الطيب",
      "ابن خشنام",
      "المعدل",
      "ابن وهب",
      "روح"
    ],
    "rawiClause": "عن الإمام أبي الحسن روح بن عبد المؤمن الهذلي البصري صاحب الرواية",
    "notes": [
      "في بعض نصوص النشر: علي بن إبراهيم بن خشنام؛ نسبه في معرفة القراء الكبار للذهبي: علي بن محمد بن إبراهيم بن خشنام. الاسم المختصر المحفوظ لا يتغير. https://ablibrary.net/book_content/b/13557/140?lang=ar"
    ]
  }
];

export function explicitUpperSanadEvidence(lib:BuilderLibrary,route:BuilderChain){
 const ref=REVIEWED_UPPER_EVIDENCE.find(r=>r.routeId===route.id);
 if(!ref)return null;
 const book=lib.books.find(b=>b.id===ref.bookId&&!b.archived);
 const parent=lib.chains.find(c=>c.id===ref.parentId&&!c.archived&&c.kind==='book'&&c.book_id===ref.bookId);
 const same=(branches:BuilderChain['branches']|undefined,expected:PersonWitness[])=>!!branches&&branches.length===1&&branches[0].length===expected.length&&branches[0].every((n,i)=>n.person_id===expected[i].id);
 const registry=([...ref.parents,...ref.children]).every(w=>lib.people.some(p=>p.id===w.id&&!p.archived&&[p.name,...(p.aliases||[]).map(a=>a.name)].some(name=>sanadKey(name)===sanadKey(w.name))));
 const source=(lib.continuationSections||[]).filter(s=>s.id===ref.sourceId&&!s.continuation&&s.body.trim());
 // Published evidence is a cited name index, not a fabricated workspace
 // source or a selectable continuation. Bind the preserved legacy rawi clause.
 const published=ref.kind==='published';
 const sourceAvailable=published?route.confirmed&&route.continuation_ids==null&&!route.continuation_override&&!!ref.rawiClause&&route.continuation.split('،',1)[0]===ref.rawiClause:source.length===1;
 const author=lib.people.find(p=>p.id===ref.authorId&&!p.archived&&p.name.trim());
 const valid=route.kind==='route'&&!route.archived&&route.route_code===ref.routeCode&&route.book_id===ref.bookId&&route.book_chain_id===ref.parentId&&route.qari_id===ref.qariId&&route.rawi===ref.rawi&&route.reading_scope===ref.scope&&book?.author_id===ref.authorId&&!!author&&registry&&same(parent?.branches,ref.parents)&&same(route.branches,ref.children)&&sourceAvailable&&(!ref.authorName||[author?.name,...(author?.aliases||[]).map(a=>a.name)].some(name=>!!name&&sanadKey(name)===sanadKey(ref.authorName!)));
 const sourceText=ref.kind==='independent'?(source[0]?.body||''):'فهرس أسماء الشاهد (ليس نقلاً حرفياً):\n'+ref.printed.join(' ← ');
 return {ref,valid,sourceText:[ref.parentUrl,sourceText,...(ref.notes||[])].filter(Boolean).join('\n\n'),sourceId:ref.kind==='independent'?ref.sourceId:null};
}
