export const frameRevision='473956a1105e056d09f05a22ff778ff705169463';
export const frameNames=['ashr-sd','muzz-umar','shatbiya-durrah','tayyiba','others'] as const;
export type FrameName=typeof frameNames[number];
export function frameUrl(name:FrameName){
 return '/api/certificate-assets/'+frameRevision+'/templates/borders/'+name+'.svg';
}
export function frameFor(issuer:string,paired:boolean,heading:string,route?:string):FrameName {
 if(paired && (issuer==='03'||issuer==='04'))return 'muzz-umar';
 if(route?.trim()||/الطيبة|طيبة النشر|الكبرى/u.test(heading.replace(/[ً-ٰٟـ]/gu,'')))return 'tayyiba';
 return ['01','03','04'].includes(issuer)?'shatbiya-durrah':'others';
}
const inks={
 'muzz-umar':['#502136','#b5527c'],
 'shatbiya-durrah':['#1c3354','#5180b4'],
 tayyiba:['#144349','#3a8e95'],
 others:['#63382c','#c17d51']
};
export function toneFrame(svg:string,name:FrameName,primary:string){
 if(name==='ashr-sd')return svg;
 if(!/^#[0-9a-f]{6}$/i.test(primary))throw Error('Invalid primary colour');
 const light=primary.replace(/[0-9a-f]{2}/gi,pair=>{
  const n=parseInt(pair,16);
  return Math.round(n+(255-n)*.41).toString(16).padStart(2,'0');
 });
 const [dark,pale]=inks[name];
 if(!svg.includes(dark)||!svg.includes(pale))throw Error('Unexpected border artwork');
 return svg.replace(/#[0-9a-f]{6}/gi,hex=>hex===dark?primary:hex===pale?light:hex);
}

