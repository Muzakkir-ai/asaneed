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
export type UpperEvidence={routeId:string;routeCode:string;bookId:string;parentId:string;authorId:string;qariId:string;rawi:string;scope:string;parents:PersonWitness[];children:PersonWitness[];branchChildren?:PersonWitness[][];sharedTails?:{branch:number;via:number}[];printedBranches?:string[][];kind:'independent'|'tilawah'|'published';sourceId:string|null;citation:string;url:string;printed:string[];authorName?:string;parentUrl?:string;rawiClause?:string;notes?:string[]};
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
    "printed": [],
    "notes": ["قراءة الحروف لأحمد بن عبد القادر على الحمامي؛ لا تحمل على التلاوة الكاملة بلا قيد."]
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
    "notes": ["الشاهد إسناد التلاوة بقراءة القرآن كله؛ لا يخلط بإسناد رواية الكتاب بلفظ أخبرنا."] ,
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
    "notes": ["هوية ابن اللبان مؤيدة بحاشية الصفحة؛ الشاهد فهرس أسماء إسناد التلاوة لا نص مطابق حرفيا."] ,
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
    "notes": ["إسناد التلاوة بمضمن المستنير؛ لا يساوى بإسناد رواية الكتاب، ولا يستبدل التتمة النصية القديمة."]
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
      "إسناد التلاوة بمضمن المستنير؛ لا يساوى بإسناد رواية الكتاب، ولا يستبدل التتمة النصية القديمة.",
      "في بعض نصوص النشر: علي بن إبراهيم بن خشنام؛ نسبه في معرفة القراء الكبار للذهبي: علي بن محمد بن إبراهيم بن خشنام. الاسم المختصر المحفوظ لا يتغير. https://ablibrary.net/book_content/b/13557/140?lang=ar"
    ]
  },
{
  "routeId": "f11ed029-b1d3-4091-b6ca-0dec951b4dff",
  "routeCode": "1071",
  "bookId": "d6cd0d9d-c7a8-5720-a24b-ea93cf5d00ea",
  "parentId": "6f25f75d-c201-475a-ba68-118fdd49c0c7",
  "authorId": "e07b2642-bbcd-4abe-9dbf-cf1f3d11e71c",
  "qariId": "abujafar",
  "rawi": "ابن جمّاز",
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
      "id": "0123645f-08c5-4923-8f77-bc00cbcf2462",
      "name": "أبي محمد عبد الله بن علي البغدادي المعروف بـ سبط الخياط"
    },
    {
      "id": "2c94e4bf-b11b-4863-a63c-3ddc0e4d3f39",
      "name": "أبي طاهر أحمد بن علي ابن سوار البغدادي"
    },
    {
      "id": "1d2cef01-c2e9-4ecc-b0ed-98ceef5ed141",
      "name": "أبي علي الحسن بن أبي الفضل الشرمقاني"
    },
    {
      "id": "5412ca49-0756-4211-b6af-198b9a6d6d86",
      "name": "أبي بكر محمد بن عبد الله ابن المَرزُبان الإصبهاني"
    },
    {
      "id": "b72f0e40-578c-44bd-9c4e-7caa2555fcc7",
      "name": "أبي عمر محمد بن أحمد الخرقي"
    },
    {
      "id": "900c5761-e43d-4325-bf64-6b3c5054b4f8",
      "name": "أبي عبد الله محمد بن جعفر الأشناني"
    },
    {
      "id": "74e681cc-78e6-4eb3-b9e0-a39af457382f",
      "name": "أبي عبد الله محمد بن أحمد الثقفي الكسائي"
    },
    {
      "id": "878816ca-ac0c-4525-a0d4-80af167da396",
      "name": "أبي بكر محمد بن عبد الله بن شاكر الصيرفي"
    },
    {
      "id": "ac05b54a-c292-40f9-8936-cd91963d1469",
      "name": "أبي العباس أحمد بن سهل الطيان"
    },
    {
      "id": "df7c060e-206e-4a71-9742-36637f3266d2",
      "name": "أبي عمران موسى بن عبد الرحمن الإصبهاني البزاز"
    },
    {
      "id": "a1f25565-ec90-43e0-bf8c-822770315e16",
      "name": "أبي عبد الله محمد بن عيسى ابن رزين الإصبهاني"
    },
    {
      "id": "0463f531-6bdb-41ba-9f9a-1097be08ac15",
      "name": "أبي أيوب سليمان بن داود الهاشمي"
    },
    {
      "id": "a383f50e-d92f-41d5-9f50-806536e1a717",
      "name": "أبي إسحاق إسماعيل بن جعفر المدني"
    },
    {
      "id": "82f7d503-780d-4eab-963b-ee7aaa43865a",
      "name": "أبي الربيع سليمان بن مسلم المعروف بـ ابن جمّاز المدني"
    }
  ],
  "kind": "tilawah",
  "sourceId": "7caf4df4-e078-4653-b049-bd220f96bacc",
  "citation": "تحبير التيسير، إسناد قراءة أبي جعفر، رواية ابن جماز، إسناد التلاوة (ص 185 وما بعدها)",
  "url": "https://www.islambook.com/ar/library/heritage-0833ibnjazari-tahbirtaysir?section=13",
  "printed": [
    "أبو عبد الله محمد بن عبد الرحمن الحنفي",
    "محمد بن أحمد الصائغ",
    "أبو إسحاق بن فارس",
    "أبو اليمن",
    "سبط الخياط",
    "ابن سوار",
    "الشرمقاني",
    "ابن المرزبان",
    "محمد بن أحمد الخرقي",
    "الأشناني",
    "محمد بن أحمد الثقفي الكسائي",
    "ابن شاكر الصيرفي",
    "أحمد بن سهل الطيان",
    "موسى بن عبد الرحمن البزاز",
    "ابن رزين",
    "سليمان بن داود الهاشمي",
    "إسماعيل بن جعفر",
    "ابن جماز"
  ],
  "notes": [
    "إسناد التلاوة بقراءة القرآن كله على الحنفي، لا إسناد رواية الكتاب الآخر. صيغة الشرمقاني المختصرة في المطبوع توافق الهوية المصححة المحفوظة؛ لا تغيير للأسماء أو النصوص."
  ]
},
{
  "routeId": "7e3e1226-0fbe-457b-b025-6f8daa50bf93",
  "routeCode": "1072",
  "bookId": "d6cd0d9d-c7a8-5720-a24b-ea93cf5d00ea",
  "parentId": "6f25f75d-c201-475a-ba68-118fdd49c0c7",
  "authorId": "e07b2642-bbcd-4abe-9dbf-cf1f3d11e71c",
  "qariId": "yaqub",
  "rawi": "رُويس",
  "scope": "sughra",
  "parents": [],
  "children": [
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
    },
    {
      "id": "6b2897c3-c382-4ff8-8d23-3dbf69ccfb53",
      "name": "أبي العز محمد بن الحسين بن بندار الواسطي"
    },
    {
      "id": "6e02ecdd-e00c-400b-ab11-29439c370e1f",
      "name": "أبي علي الحسن بن القاسم الواسطي المعروف بـ غلام الحرَّاس"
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
    },
    {
      "id": "8016d6e5-3061-4258-8e20-9bf5be6eb4fd",
      "name": "أبي عبد الله محمد بن المتوكل البصري المعروف بـ رويس"
    }
  ],
  "kind": "tilawah",
  "sourceId": "0e8def16-bc4c-4b5c-b70e-5ee7720bd457",
  "citation": "تحبير التيسير، ص 187، إسناد قراءة يعقوب، رواية رويس، إسناد التلاوة",
  "url": "https://najafdesertlibrary.com/book/تحبير-التيسير-في-القراءات-العشر/v/1/p/187",
  "printed": [
    "عبد الرحمن بن أحمد بن علي البغدادي",
    "محمد بن أحمد المصري",
    "إبراهيم بن أحمد الإسكندري",
    "زيد بن الحسن",
    "عبد الله بن علي البغدادي",
    "أبو العز القلانسي",
    "الحسن بن القاسم الواسطي",
    "الحمامي",
    "النخاس",
    "التمار",
    "رويس"
  ],
  "notes": [
    "تلاوة القرآن كله على البغدادي؛ طريق أبي العز القلانسي من طريق الشاطبية والدرة، مستقل عن طريق المستنير 1078 من الطيبة."
  ]
},
{
  "routeId": "9a9e6529-625f-4e81-bf9e-63de55317cc9",
  "routeCode": "1074",
  "bookId": "d6cd0d9d-c7a8-5720-a24b-ea93cf5d00ea",
  "parentId": "6f25f75d-c201-475a-ba68-118fdd49c0c7",
  "authorId": "e07b2642-bbcd-4abe-9dbf-cf1f3d11e71c",
  "qariId": "khalaf",
  "rawi": "إسحاق",
  "scope": "sughra",
  "parents": [],
  "children": [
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
      "id": "814e71a4-887e-4b19-b354-2946313abaad",
      "name": "أبي القاسم هبة الله بن أحمد بن الطَّبَري البغدادي"
    },
    {
      "id": "98dda267-f183-4896-ae2e-17231a05325f",
      "name": "أبي بكر محمد بن علي البغدادي الخياط"
    },
    {
      "id": "9b9708b6-dc06-40c9-88f0-699f06f5086f",
      "name": "أبي الحسين أحمد بن عبد الله السُوسَنْجِرْدِي البغدادي"
    },
    {
      "id": "f65d6ca1-6700-4054-9561-f534c1b3ccf0",
      "name": "أبي الحسن محمد بن عبد الله الطوسي المعروف بابن أبي عمر النقاش"
    },
    {
      "id": "89a0f5aa-3b84-481e-8498-547ab2a09325",
      "name": "أبي يعقوب إسحاق بن إبراهيم الوراق"
    }
  ],
  "branchChildren": [
    [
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
        "id": "814e71a4-887e-4b19-b354-2946313abaad",
        "name": "أبي القاسم هبة الله بن أحمد بن الطَّبَري البغدادي"
      },
      {
        "id": "98dda267-f183-4896-ae2e-17231a05325f",
        "name": "أبي بكر محمد بن علي البغدادي الخياط"
      },
      {
        "id": "9b9708b6-dc06-40c9-88f0-699f06f5086f",
        "name": "أبي الحسين أحمد بن عبد الله السُوسَنْجِرْدِي البغدادي"
      },
      {
        "id": "f65d6ca1-6700-4054-9561-f534c1b3ccf0",
        "name": "أبي الحسن محمد بن عبد الله الطوسي المعروف بابن أبي عمر النقاش"
      },
      {
        "id": "89a0f5aa-3b84-481e-8498-547ab2a09325",
        "name": "أبي يعقوب إسحاق بن إبراهيم الوراق"
      }
    ],
    [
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
        "id": "814e71a4-887e-4b19-b354-2946313abaad",
        "name": "أبي القاسم هبة الله بن أحمد بن الطَّبَري البغدادي"
      },
      {
        "id": "98dda267-f183-4896-ae2e-17231a05325f",
        "name": "أبي بكر محمد بن علي البغدادي الخياط"
      },
      {
        "id": "9b9708b6-dc06-40c9-88f0-699f06f5086f",
        "name": "أبي الحسين أحمد بن عبد الله السُوسَنْجِرْدِي البغدادي"
      },
      {
        "id": "f65d6ca1-6700-4054-9561-f534c1b3ccf0",
        "name": "أبي الحسن محمد بن عبد الله الطوسي المعروف بابن أبي عمر النقاش"
      }
    ]
  ],
  "sharedTails": [
    {
      "branch": 1,
      "via": 0
    }
  ],
  "kind": "tilawah",
  "sourceId": "af1c5d30-6ed1-4433-8e67-169e20880f4c",
  "citation": "تحبير التيسير، إسناد قراءة خلف، رواية إسحاق الوراق، إسناد التلاوة على الشيخين",
  "url": "https://www.islambook.com/ar/library/heritage-0833ibnjazari-tahbirtaysir?section=14",
  "printed": [
    "أبو محمد الشافعي المصري",
    "محمد بن أحمد بن عبد الخالق المصري",
    "الكمال بن فارس",
    "زيد بن الحسن",
    "هبة الله بن أحمد بن الطبر",
    "محمد بن علي بن موسى الخياط",
    "أبو الحسين السوسنجردي",
    "ابن أبي عمر الطوسي",
    "إسحاق الوراق"
  ],
  "printedBranches": [
    [
      "أبو عبد الله الحنفي",
      "محمد بن أحمد بن عبد الخالق المصري",
      "الكمال بن فارس",
      "زيد بن الحسن",
      "هبة الله بن أحمد بن الطبر",
      "محمد بن علي بن موسى الخياط",
      "أبو الحسين السوسنجردي",
      "ابن أبي عمر الطوسي",
      "إسحاق الوراق"
    ]
  ],
  "notes": [
    "الشيخان الحنفي وأبو محمد الشافعي يلتقيان بالصائغ؛ القراءة إلى إسحاق عبر النقاش. الفرع الأقصر يستعمل ذيل الفرع الأول المحفوظ من النقاش إلى إسحاق؛ لا تضاف عقدة ولا وصلة جديدة."
  ]
},
{
  "routeId": "11dab698-aa9c-4308-87d0-7d6f22e5c4a1",
  "routeCode": "1075",
  "bookId": "d6cd0d9d-c7a8-5720-a24b-ea93cf5d00ea",
  "parentId": "6f25f75d-c201-475a-ba68-118fdd49c0c7",
  "authorId": "e07b2642-bbcd-4abe-9dbf-cf1f3d11e71c",
  "qariId": "khalaf",
  "rawi": "إدريس",
  "scope": "sughra",
  "parents": [],
  "children": [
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
    },
    {
      "id": "7952062c-7106-4dda-88a6-46eaa1aa4e95",
      "name": "أبي المعالي ثابت بن بُندَار الدينوري البقال"
    },
    {
      "id": "f5f78fc4-c84d-4941-9c99-52b0757cf8a0",
      "name": "القاضي أبي العلاء محمد بن علي الواسطي"
    },
    {
      "id": "f5677971-c2de-403c-80c9-fa115d664da4",
      "name": "أبي بكر أحمد بن جعفر القَطِيعِي البغدادي"
    },
    {
      "id": "5dc94fab-004b-48ff-b9d7-23855041c2de",
      "name": "أبي الحسن إدريس بن عبد الكريم الحداد الكوفي"
    }
  ],
  "branchChildren": [
    [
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
      },
      {
        "id": "7952062c-7106-4dda-88a6-46eaa1aa4e95",
        "name": "أبي المعالي ثابت بن بُندَار الدينوري البقال"
      },
      {
        "id": "f5f78fc4-c84d-4941-9c99-52b0757cf8a0",
        "name": "القاضي أبي العلاء محمد بن علي الواسطي"
      },
      {
        "id": "f5677971-c2de-403c-80c9-fa115d664da4",
        "name": "أبي بكر أحمد بن جعفر القَطِيعِي البغدادي"
      },
      {
        "id": "5dc94fab-004b-48ff-b9d7-23855041c2de",
        "name": "أبي الحسن إدريس بن عبد الكريم الحداد الكوفي"
      }
    ],
    [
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
      },
      {
        "id": "b5a341b3-3388-4030-9532-c3f313ba8e59",
        "name": "أبي الفضل عبد القاهر بن عبد السلام الشريف المكي"
      },
      {
        "id": "3c74bbe2-1744-493d-9f19-cf4f6e7779cb",
        "name": "أبي عبد الله محمد بن الحسين الكارزِينِي"
      },
      {
        "id": "7226aed3-d74e-47af-b78d-4211c4f23325",
        "name": "أبي العباس الحسن بن سعيد المُطَّوِّعِي البصري"
      },
      {
        "id": "5dc94fab-004b-48ff-b9d7-23855041c2de",
        "name": "أبي الحسن إدريس بن عبد الكريم الحداد الكوفي"
      }
    ]
  ],
  "kind": "tilawah",
  "sourceId": "7c1edfab-3260-4b33-b2bf-f4e2f3413fcd",
  "citation": "تحبير التيسير، إسناد قراءة خلف، رواية إدريس، إسناد التلاوة بطريقي القطيعي والمطوعي",
  "url": "https://www.islambook.com/ar/library/heritage-0833ibnjazari-tahbirtaysir?section=14",
  "printed": [
    "عبد الرحمن بن أحمد الواسطي",
    "محمد بن أحمد بن عبد الخالق المعدل",
    "إبراهيم بن أحمد",
    "أبو اليمن",
    "سبط الخياط",
    "ثابت بن بندار البقال",
    "أبو العلاء الواسطي",
    "أحمد بن جعفر القطيعي",
    "إدريس"
  ],
  "printedBranches": [
    [
      "عبد الرحمن بن أحمد الواسطي",
      "محمد بن أحمد بن عبد الخالق المعدل",
      "إبراهيم بن أحمد",
      "أبو اليمن",
      "سبط الخياط",
      "عبد القاهر بن عبد السلام العباسي",
      "محمد بن الحسين الكارزيني",
      "الحسن بن سعيد المطوعي",
      "إدريس"
    ]
  ],
  "notes": [
    "الفرعان يلتقيان في إدريس. قراءة الواسطي على القطيعي مقيدة بعبارة «من الكتاب»؛ لا توصف بأنها تلاوة كاملة بلا قيد. الألفاظ المختصرة والنسب في المطبوع فهرس للشاهد لا تعديل للاسم المحفوظ."
  ]
}
];

// Al-Nashr I:91 independently attests the additional teacher; the existing independent source stays verbatim.
export const MISBAH_PARENT_WITNESS={routeId:'55453854-6ab9-4806-96c1-33e3a5d11152',parentId:'d4630280-a7c3-46a8-bbe9-4abf02226d53',teacher:{id:'7b6d48c2-ac11-4395-b0cd-13f3028776d5',name:'أبي عبد الله محمد بن عبد الرحمن الحنفي'},citation:'النشر في القراءات العشر، ج ١ ص ٩١، كتاب المصباح',url:'https://ablibrary.net/book_content/b/8339/99?lang=ar',note:'ابن الصائغ وابن البغدادي كلاهما عن الصائغ؛ استبعد فرع ابن الجندي من التمثيل بطلب المالك، مع بقاء ذكره وقيد القراءة إلى أثناء النحل في الأصل.'} as const;
export function explicitUpperSanadEvidence(lib:BuilderLibrary,route:BuilderChain){
 const ref=REVIEWED_UPPER_EVIDENCE.find(r=>r.routeId===route.id);
 if(!ref)return null;
 const book=lib.books.find(b=>b.id===ref.bookId&&!b.archived);
 const parent=lib.chains.find(c=>c.id===ref.parentId&&!c.archived&&c.kind==='book'&&c.book_id===ref.bookId);
 const same=(branches:BuilderChain['branches']|undefined,expected:PersonWitness[])=>!!branches&&branches.length===1&&branches[0].length===expected.length&&branches[0].every((n,i)=>n.person_id===expected[i].id);
 const expectedBranches=ref.branchChildren||[ref.children];
 const matchesBranches=route.branches.length===expectedBranches.length&&expectedBranches.every((branch,i)=>same([route.branches[i]],branch));
 const completedBranches=expectedBranches.map(branch=>branch.map(w=>w.id));
 let sharedTailValid=true;
 for(const join of ref.sharedTails||[]){const a=completedBranches[join.branch],b=completedBranches[join.via];const end=a?.at(-1),at=b?.indexOf(end!);if(!a||!b||!end||at===undefined||at<0||at!==b.lastIndexOf(end)||at===b.length-1||new Set([...a,...b.slice(at+1)]).size!==a.length+b.length-at-1){sharedTailValid=false;continue;}completedBranches[join.branch]=[...a,...b.slice(at+1)];}
 const parallelParents=ref.routeId===MISBAH_PARENT_WITNESS.routeId?[[...ref.parents],[MISBAH_PARENT_WITNESS.teacher,...ref.parents.slice(1)]]:null;
 const parallel=!!parallelParents&&parent?.branches.length===2&&parallelParents.every((branch,i)=>same([parent.branches[i]],branch));
 const parentMatches=same(parent?.branches,ref.parents)||parallel;
 const registry=([...ref.parents,...(parallel?[MISBAH_PARENT_WITNESS.teacher]:[]),...expectedBranches.flat()]).every(w=>lib.people.some(p=>p.id===w.id&&!p.archived&&[p.name,...(p.aliases||[]).map(a=>a.name)].some(name=>sanadKey(name)===sanadKey(w.name))));
 const source=(lib.continuationSections||[]).filter(s=>s.id===ref.sourceId&&!s.continuation&&s.body.trim());
 // Published evidence is a cited name index, not a fabricated workspace
 // source or a selectable continuation. Bind the preserved legacy rawi clause.
 const published=ref.kind==='published';
 const sourceAvailable=published?route.confirmed&&route.continuation_ids==null&&!route.continuation_override&&!!ref.rawiClause&&route.continuation.split('،',1)[0]===ref.rawiClause:source.length===1;
 const author=lib.people.find(p=>p.id===ref.authorId&&!p.archived&&p.name.trim());
 const valid=route.kind==='route'&&!route.archived&&route.route_code===ref.routeCode&&route.book_id===ref.bookId&&route.book_chain_id===ref.parentId&&route.qari_id===ref.qariId&&route.rawi===ref.rawi&&route.reading_scope===ref.scope&&book?.author_id===ref.authorId&&!!author&&registry&&parentMatches&&matchesBranches&&sharedTailValid&&sourceAvailable&&(!ref.authorName||[author?.name,...(author?.aliases||[]).map(a=>a.name)].some(name=>!!name&&sanadKey(name)===sanadKey(ref.authorName!)));
 const sourceText=ref.kind==='independent'?(source[0]?.body||''):'فهرس أسماء الشاهد (ليس نقلاً حرفياً):\n'+[ref.printed,...(ref.printedBranches||[])].map(branch=>branch.join(' ← ')).join('\n(ح)\n');
 return {ref,valid,parallelParent:parallel,completedBranches,sourceText:[ref.parentUrl,sourceText,...(parallel?[MISBAH_PARENT_WITNESS.citation,MISBAH_PARENT_WITNESS.url,MISBAH_PARENT_WITNESS.note]:[]),...(ref.notes||[])].filter(Boolean).join('\n\n'),independentText:source[0]?.body||'',sourceId:ref.kind==='independent'?ref.sourceId:null};
}
