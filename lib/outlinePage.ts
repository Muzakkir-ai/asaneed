import {PDFDocument,PDFDict,PDFName,PDFRawStream,PDFArray,decodePDFRawStream} from 'pdf-lib';
import * as fontkit from '@pdf-lib/fontkit';

const key=PDFName.of;
const number=(n:number)=>String(+n.toFixed(9));
type Command={command:string;args:number[]};
function outline(commands:Command[]){
 let x=0,y=0,out='';
 for(const {command,args:a} of commands){
  if(command==='closePath'){out+='h\n';continue}
  if(command==='quadraticCurveTo'){
   const [u,v,s,t]=a;
   out+=[(x+2*u)/3,(y+2*v)/3,(s+2*u)/3,(t+2*v)/3,s,t].map(number).join(' ')+' c\n';
  }else{
   const op=command==='moveTo'?'m':command==='lineTo'?'l':command==='bezierCurveTo'?'c':null;
   if(!op)throw Error('Unknown glyph command');
   out+=a.join(' ')+' '+op+'\n';
  }
  x=a[a.length-2];y=a[a.length-1];
 }
 return out+'f\n';
}

// Accept only Chromium's horizontal Identity-H output. Retain the shaped glyph
// IDs, line origins and offsets; never reshape Arabic from extracted Unicode.
export async function outlinePage(bytes:Uint8Array){
 const pdf=await PDFDocument.load(bytes,{updateMetadata:false});
 if(pdf.getPageCount()!==1)throw Error('Expected one A4 page');
 const page=pdf.getPage(0).node,resources=page.Resources()!;
 const fonts=resources.lookup(key('Font'),PDFDict);
 const objects=resources.lookupMaybe(key('XObject'),PDFDict)??pdf.context.obj({});
 resources.set(key('XObject'),objects);
 const built=new Map<string,fontkit.Font>();
 const load=(name:string)=>{
  let font=built.get(name);
  if(!font){
   const dict=fonts.lookup(key(name),PDFDict);
   if(String(dict.get(key('Encoding')))!=='/Identity-H')throw Error('Unsupported PDF encoding');
   const descendant=dict.lookup(key('DescendantFonts'),PDFArray).lookup(0,PDFDict);
   const stream=descendant.lookup(key('FontDescriptor'),PDFDict).lookup(key('FontFile2')) as PDFRawStream;
   font=fontkit.create(decodePDFRawStream(stream).decode());built.set(name,font);
  }
  return font;
 };
 const stream=page.Contents();
 if(!(stream instanceof PDFRawStream))throw Error('Unexpected page stream');
 const raw=Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1');
 const output=raw.replace(/\bBT\b([\s\S]*?)\bET\b/g,(_,block:string)=>{
  let name='',type3=false,scale=0,lx=0,ly=0,x=0,out='';
  const tokens=block.replace(/\/Span\s*<<.*?>>\s*BDC|\/ReversedChars\s+BMC|\bEMC\b/g,'').trim().split(/\s+/);
  const stack:string[]=[];
  for(const op of tokens){
   if(/^[-.\d]+$|^\/F\d+$|^<[\da-fA-F]*>$/.test(op)){stack.push(op);continue}
   if(op==='Tf'&&stack.length===2){
    name=stack[0].slice(1);
    const dict=fonts.lookup(key(name),PDFDict);
    type3=String(dict.get(key('Subtype')))==='/Type3';
    scale=type3?Number(stack[1])*Number(dict.lookup(key('FontMatrix'),PDFArray).get(0)):Number(stack[1])/load(name).unitsPerEm;
   }else if(op==='Tm'&&stack.length===6&&stack.slice(0,4).join(' ')==='1 0 0 -1'){
    x=lx=Number(stack[4]);ly=Number(stack[5]);
   }else if(op==='Td'&&stack.length===2){
    lx+=Number(stack[0]);ly-=Number(stack[1]);x=lx;
   }else if(op==='Tj'&&type3&&stack.length===1&&/^<(?:[a-fA-F0-9]{2})*>$/.test(stack[0])){
    const dict=fonts.lookup(key(name),PDFDict);
    for(const code of stack[0].slice(1,-1).match(/../g)??[]){
     const id=key('g'+parseInt(code,16).toString(16).toUpperCase());
     const data=dict.lookup(key('CharProcs'),PDFDict).lookup(id) as PDFRawStream;
     const src=Buffer.from(decodePDFRawStream(data).decode()).toString('latin1');
     if(!src.includes(' d1')||src.includes(' Do'))throw Error('Non-vector glyph');
     out+='q '+number(scale)+' 0 0 '+number(scale)+' '+number(x)+' '+number(ly)+' cm '+src.slice(src.indexOf(' d1')+3)+' Q\n';
     x+=Number(src.split(' ')[0])*scale;
    }
   }else if(op==='Tj'&&stack.length===1&&/^<(?:[\da-fA-F]{4})*>$/.test(stack[0])){
    const font=load(name);
    for(const code of stack[0].slice(1,-1).match(/.{4}/g)??[]){
     const glyph=font.getGlyph(parseInt(code,16)),id=key('Outline'+name+code);
     const commands=(glyph.path as unknown as {commands:Command[]}).commands;
     if(commands.length){
      if(!objects.has(id)){
       const path=pdf.context.flateStream(outline(commands),{Type:'XObject',Subtype:'Form',BBox:[-65536,-65536,65536,65536],Resources:{}});
       objects.set(id,pdf.context.register(path));
      }
      out+='q '+number(scale)+' 0 0 '+number(-scale)+' '+number(x)+' '+number(ly)+' cm '+id+' Do Q\n';
     }
     x+=glyph.advanceWidth*scale;
    }
   }else throw Error('Unsupported text operator '+op.slice(0,12));
   stack.length=0;
  }
  if(stack.length)throw Error('Incomplete text');
  return out;
 });
 if(!built.size||/\bBT\b/.test(output))throw Error('Missing outlines');
 resources.delete(key('Font'));
 page.set(key('Contents'),pdf.context.register(pdf.context.flateStream(Buffer.from(output,'latin1'))));
 // Copy only reachable graphics, dropping unused subset fonts and source streams.
 const clean=await PDFDocument.create();
 const [single]=await clean.copyPages(pdf,[0]);clean.addPage(single);
 return clean.save({useObjectStreams:false});
}
