// Reserve the center below the prayer without changing the original typography.
export function fitAshrStamp(doc:Document){
 const paper=doc.getElementById('paper'),body=doc.getElementById('body');
 if(!paper||!body)return false;
 const p=paper.getBoundingClientRect();
 return p.width>0 && (p.bottom-body.getBoundingClientRect().bottom)*297/p.width>=56.3;
}
