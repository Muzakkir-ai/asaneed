/** Numbering is presentation-only: actual positions on visible saved paths,
 * sorted from highest (smallest ordinal) to lowest. Equal positions have
 * identical numeric labels; identity and edge membership are not labels. */
export type SanadPositionLabel={position:number;parallel:string};
export function sanadPresentation(paths:readonly (readonly string[])[]){
 const positions=new Map<string,Set<number>>();
 for(const path of paths)path.forEach((id,i)=>{
  const own=positions.get(id)??new Set<number>();
  own.add(i+1);positions.set(id,own);
 });
 const result=new Map<string,SanadPositionLabel[]>();
 for(const [id,own] of positions)result.set(id,[...own].sort((a,b)=>a-b).map(position=>({position,parallel:''})));
 return result;
}
