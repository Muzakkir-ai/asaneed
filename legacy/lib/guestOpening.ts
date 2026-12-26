import type {AssemblySection} from './assembleIjazah';

type Opening={quranIntro?:string;quranLead?:string};
export function guestOpening(section:AssemblySection,profile:Opening){
 if(section.sectionType==='introduction'&&profile.quranIntro)return {...section,body:profile.quranIntro};
 if(section.sectionType!=='wording'||!profile.quranLead)return section;
 const marker='{{القراءة/الرواية}}';
 const start=section.body.indexOf(marker);
 if(start<0)throw Error('لا يوجد موضع القراءة في كلمات الإجازة');
 return {...section,body:profile.quranLead+' '+section.body.slice(start)};
}
