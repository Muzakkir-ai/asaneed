// The combined award leaves the center below the prayer empty.
// Keep the heading, signature, dates and issuer at their original size.
export function fitAshrStamp(doc:Document){
 const paper=doc.getElementById('paper'),body=doc.getElementById('body');
 if(!paper||!body)return false;
 const p=paper.getBoundingClientRect();
 if(!p.width)return false;
 const style=doc.getElementById('ashr-stamp-fit')??doc.head.appendChild(doc.createElement('style'));
 style.id='ashr-stamp-fit';
 for(let step=0;step<=12;step++){
  const size=9.8-Math.floor(step/4)*0.2;
  const leading=1-step/100;
  style.textContent=step===0?'':`
   #paper #body{font-size:${size}pt;line-height:${1.52*leading}}
   #paper #body :is(.isnad,.isnad strong,.certificate-route-switch,.companions){line-height:${22.1*leading}px}
  `;
  if((p.bottom-body.getBoundingClientRect().bottom)*297/p.width>=56.3)return true;
 }
 return false;
}
