import type {Artwork} from './artworkCatalog';

// The default numbered third line is Kahf. Freeze the alternative with
// the same pinned artwork base as the rest of the approved certificate.
export function footerArtwork(catalog:Artwork[],issuer:string,choice?:'kahf'|'dua'){
 if(issuer!=='03'||choice!=='dua')return catalog;
 return catalog.map(a=>a.path==='svg/mashaykh/03/line-03.svg'
  ?{...a,path:'svg/mashaykh/03/dua.svg',width:144.4864,height:20.923667}
  :a);
}
