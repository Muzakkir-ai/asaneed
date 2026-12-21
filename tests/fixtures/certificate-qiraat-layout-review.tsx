'use client';
import {useState} from 'react';
import CertificatePrint from '../../legacy/components/CertificatePrint';
import BulkCertificateManager from '../../legacy/components/BulkCertificateManager';
import {defaultCertificateFilters} from '../../legacy/lib/certificateFilters';
import '../../app/studio/studio.css';

// Synthetic (not historical/authenticated) qira'at certificate used only for
// visual/physical-position regression of the actual SVG heading renderer.
const cert={
 id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',studentName:'محمد بن أحمد',
 completionDate:'2026-11-09',hijriDayOffset:0,sanadId:'synthetic-qiraat',
 qiraahName:'برواية حفص عن الإمام عاصم من طريق الشاطبية والتيسير',notes:'',
 certificateNumber:2,registrationNumber:'2609-0102',issuerKey:'user:synthetic',qariId:'',rawi:'',
 publicationStatus:'draft',shaykhId:'synthetic',shaykhName:'الشيخ الاختباري',
 additionalShaykh:'',snapshotChain:'',snapshotHeading:'',snapshotFormatting:'',
} as const;
const heading='برواية حفص عن الإمام عاصم من طريق الشاطبية والتيسير';
const chain='【بيان القراءة:'+heading+'】\nالحمد لله رب العالمين، فقد قرأ عليَّ محمد بن أحمد القرآن الكريم كاملًا بالسند المتصل.\nفأجزته بما قرأ عليَّ وأوصيته بتقوى الله تعالى، وصلى الله وسلم على نبينا محمد.';
const preview={
 chain,heading,
 formatting:JSON.stringify({phrases:[],settings:null,palette:null,appearanceDefaults:false}),
 source:'current',issuerName:'الشيخ عبد الله بن أحمد',
 footerProfile:{footerLineStyles:'',scientificQualification:'',showScientificQualification:true,
  printedName:'',teachingRole:'',madrasaName:'',madrasaPlace:'',centerStampText:'',
  showTeachingRole:true,showMadrasaName:true,showMadrasaPlace:true},
};
export default function CertificateQiraatReview(){
 const [batch,setBatch]=useState(false);
 const [snapshotMode,setSnapshotMode]=useState<'draft'|'legacy'|'qr'|'none'|'number'|'legacy-fixed'|'corrected'>('draft');
 const [approved,setApproved]=useState<{chain:string;heading:string;formatting:string}|null>(null);
 const certificate=snapshotMode==='draft'?(approved?{...cert,publicationStatus:'final',snapshotChain:approved.chain,snapshotHeading:approved.heading,snapshotFormatting:approved.formatting}:cert):{
  ...cert,id:snapshotMode,publicationStatus:'final',snapshotChain:chain,snapshotHeading:heading,
  snapshotFormatting:JSON.stringify({
   verificationToken:'synthetic-historical-token',
   printMode:snapshotMode==='legacy'?undefined:(snapshotMode==='legacy-fixed'||snapshotMode==='corrected')?'number':snapshotMode,
   ...(snapshotMode==='legacy-fixed'?{headerPosition:'fixed',settings:{contentScalePercent:100}}:{}),
   ...(snapshotMode==='corrected'?{headerPosition:'fixed',footerWidthLinked:true,qiraatFormattingVersion:2,renderRevision:1,sanadEmphasisVersion:1,settings:{contentScalePercent:100,sanadAutoFitStep:0}}:{}),
  }),
 };
 if(batch)return <div className="zite-app"><BulkCertificateManager filters={defaultCertificateFilters} data={{asaneed:[]} as any} readOnly={false} onClose={()=>setBatch(false)} onChanged={()=>{}}/></div>;
 return <div className="zite-app min-w-0" dir="rtl" data-testid="certificate-qiraat-layout-review">
  <script id="certificate-review-data" type="application/json"
   dangerouslySetInnerHTML={{__html:JSON.stringify(preview)}}/>
  <div className="no-print">
   <button onClick={()=>setBatch(true)}>bulk fixture</button>
   {(['legacy','qr','none','number','legacy-fixed','corrected'] as const).map(mode=>
    <button key={mode} onClick={()=>setSnapshotMode(mode)}>{mode}</button>)}
  </div>
  <CertificatePrint key={snapshotMode} cert={certificate as any}
   sanad={{id:'synthetic-qiraat',title:heading,qiraahName:'',chain:snapshotMode==='draft'&&approved?approved.chain:chain,shaykhId:'synthetic'}}
   shaykhName="الشيخ عبد الله بن أحمد" onClose={()=>{}} onFinalized={setApproved}/>
 </div>;
}
