// Optical corrections for the canonical name artwork. Keep connectors and route text at 1.
const sizes: Readonly<Record<string,number>> = {
  'qari/nafi.svg': 1,
  'qari/ibnkathir.svg': 1,
  'qari/abiamr.svg': 0.98,
  'qari/ibnamir.svg': 1.025,
  'qari/asim.svg': 1,
  'qari/hamza.svg': 1.085,
  'qari/kisai.svg': 1.035,
  'qari/abujafar.svg': 0.99,
  'qari/yaqub.svg': 1.075,
  'qari/khalaf.svg': 1.045,
  'rawi/nafi-qalun.svg': 1.015,
  'rawi/nafi-warsh.svg': 1,
  'rawi/ibnkathir-bazzi.svg': 1.01,
  'rawi/ibnkathir-qunbul.svg': 1,
  'rawi/abiamr-duri.svg': 0.98,
  'rawi/abiamr-susi.svg': 0.97,
  'rawi/ibnamir-hisham.svg': 1.015,
  'rawi/ibnamir-ibnzakwan.svg': 1,
  'rawi/asim-shuba.svg': 1.055,
  'rawi/asim-hafs.svg': 0.985,
  'rawi/hamza-khalaf.svg': 1.065,
  'rawi/hamza-khallad.svg': 1,
  'rawi/kisai-abulharith.svg': 1.02,
  'rawi/kisai-hafsduri.svg': 0.98,
  'rawi/abujafar-ibnwardan.svg': 1.025,
  'rawi/abujafar-ibnjammaz.svg': 1.015,
  'rawi/yaqub-ruwais.svg': 1.09,
  'rawi/yaqub-rawh.svg': 1.085,
  'rawi/khalaf-ishaq.svg': 1.065,
  'rawi/khalaf-idris.svg': 1.07,
};

export function readingOpticalScale(file:string){
  return Object.hasOwn(sizes,file) ? sizes[file] : 1;
}

// Reduce the built-in whitespace before the route, relative to the line height.
export function routeGapReduction(file:string){
  switch(file){
    case 'qari/ibnkathir.svg':
    case 'qari/ibnamir.svg':
    case 'qari/khalaf.svg': return 0.05;
    case 'qari/abujafar.svg': return 0.018;
    default: return 0;
  }
}
