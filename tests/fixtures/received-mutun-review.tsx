'use client';
import {useEffect,useState} from 'react';
import MatnTemplateLibrary from '../../legacy/components/MatnTemplateLibrary';
import MyCertificatesPage from '../../legacy/components/MyCertificatesPage';
import '../../app/studio/studio.css';

export default function ReceivedMutunReview(){
 const [received,setReceived]=useState(false);
 useEffect(()=>{setReceived(location.search.includes('received'));},[]);
 return <main dir="rtl" className="zite-app min-h-screen bg-background p-3 text-foreground sm:p-6"><div className="mx-auto max-w-4xl">
  {received?<MyCertificatesPage onPrint={()=>{}}/>:<MatnTemplateLibrary/>}
 </div></main>;
}
