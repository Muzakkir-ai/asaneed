// Reserve the center below the prayer without changing the original typography.
export function fitAshrStamp(doc:Document){
 const paper=doc.getElementById('paper'),body=doc.getElementById('body');
 if(!paper||!body)return false;
 const p=paper.getBoundingClientRect();
 // The pinned Ashr frame's inner rule is 10.5 mm from the bottom at center.
 const innerRuleInsetMm=10.5;
 const stampClearanceMm=44;
 return p.width>0 && (p.bottom-body.getBoundingClientRect().bottom)*297/p.width>=innerRuleInsetMm+stampClearanceMm;
}
