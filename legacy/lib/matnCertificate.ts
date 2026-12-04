import {z} from 'zod';
import {matnHeadingSchema,readMatnPresentation} from './matnPresentation';
export type MatnSource={catalogId?:string;name:string;sanadText:string;wordingText?:string;introductionId?:string;conclusionId?:string;sanadFormatting?:string};
// Older structured drafts can omit optional sections. Reject invalid values before rendering a comparison.
const sectionFormats=z.array(z.object({text:z.string(),start:z.number().int().nonnegative(),end:z.number().int().positive()}).passthrough());
export const storedMatnDocument=z.object({
 bookName:z.string().refine(v=>!!v.trim()),sanad:z.string().refine(v=>!!v.trim()),intro:z.string().optional(),
 wording:z.string().optional(),end:z.string().optional(),heading:matnHeadingSchema.nullish(),headingArtworkNumber:z.string().optional(),
 formats:sectionFormats.optional(),introFormats:sectionFormats.optional(),endFormats:sectionFormats.optional(),
 sourceMatn:z.object({id:z.string().optional(),name:z.string().optional(),ownerId:z.string().optional(),guestId:z.string().optional(),
  catalogId:z.string().nullish(),issuerId:z.string().optional(),sourceType:z.enum(['personal','additional']).optional()}).passthrough().nullish()
}).passthrough();
export const defaultMatnWording='وقد قرأ عليَّ mujaaz هذا المتن، فأجزته بروايته عني بالسند المذكور.';
export const matnHeading=(name:string)=>'إجازة في '+name.trim();
export const isMatnHeading=(heading:string)=>heading.startsWith('إجازة في ');
export function matnFormats(raw?:string){
 try{const value=readMatnPresentation(raw).formats;return Array.isArray(value)?value.filter(f=>f&&typeof f.text==='string'&&Number.isInteger(f.start)&&Number.isInteger(f.end)&&f.start>=0&&f.end>f.start&&typeof f.bold==='boolean'&&typeof f.center==='boolean'&&Number.isFinite(f.indent)&&f.indent>=0&&f.indent<=10):[];}catch{return [];}
}
/** Only pre-status rows inherit publication. Managers inspect drafts separately. */
export function findMatnCertificateTemplate<T extends {id:string;ownerId?:string;reusable?:boolean;status?:string|null}>(templates:readonly T[],id?:string,ownerId?:string){
 return templates.find(t=>t.id===id&&(t.status===undefined||t.status==='published')&&((!!ownerId&&t.ownerId===ownerId)||!t.ownerId||t.reusable===true));
}
/** Keep placeholders until the certificate renderer substitutes the actual identities. */
export function assembleMatnCertificate(matn:MatnSource,intro='',end=''){
 if(!matn.name.trim()||!matn.sanadText.trim())throw Error('أكمل اسم المتن وسنده أولًا');
 const replace=(s:string)=>s.replace(/\{\{\s*(?:mujaaz|اسم الطالب|الطالب|المجاز)\s*\}\}/gu,'mujaaz').replace(/\{\{\s*(?:mujeez|اسم الشيخ|الشيخ|المجيز)\s*\}\}/gu,'mujeez').replace(/\{\{\s*(?:kitab_name|اسم المتن|المتن)\s*\}\}/gu,()=>matn.name);
 const wording=matn.wordingText?.trim()||defaultMatnWording;
 return '【بيان القراءة:'+matnHeading(matn.name)+'】\n'+[intro,wording,matn.sanadText,end].filter(s=>s.trim()).map(replace).join('\n\n');
}
