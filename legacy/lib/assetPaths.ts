import {frameNames,frameRevision} from './certificateFrames';
import {numberedArtworkPath} from './artworkCatalog';

export function studioBase(base:string){
 return base.replace(/^https:\/\/(?:cdn\.jsdelivr\.net\/gh\/Muzakkir-ai\/fonts@|raw\.githubusercontent\.com\/Muzakkir-ai\/fonts\/)([a-f0-9]{40}|main)$/i,'/api/certificate-assets/$1');
}
export function allowedAsset(revision:string,path:string){
 if(revision===frameRevision&&frameNames.some(n=>path==='templates/borders/'+n+'.svg'))return true;
 if(!/^(?:[a-f0-9]{40}|main)$/.test(revision))return false;
 return /^fonts\/QCF4_Hafs_(?:29|34)_W\.ttf$/.test(path)
  || /^fonts\/(?:BahijMuna-(?:Black|Bold)|KSARegular(?:_B)?|MAJALLAB?|DigitalKhattV2|QCF2375|SakkalKitab-(?:Bold|Regular)|kfgqpc-arabic-symbols-01-regular_ufonts\.com)\.(?:ttf|TTF)$/.test(path)
  || /^svg\/(?:border-black|basmalah(?:-2)?|ijazah|qari-zaka|qiraat-sd|jazariya-ijazah|jazariya-second|tuhfa-ijazah|zakaullah(?:-0[23])?|mashaykh\/zakaullah-03)\.svg$/.test(path)
  || /^svg\/riwayah-aimma\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.svg$/.test(path)
  || path==='svg/mashaykh/03/dua.svg'
  || !!numberedArtworkPath(path);
}
