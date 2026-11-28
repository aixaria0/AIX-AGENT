import {getDocument,GlobalWorkerOptions} from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
GlobalWorkerOptions.workerSrc=worker;
export async function readPdfUpload(bytes:Uint8Array):Promise<{text:string}|{error:string}>{
 try{
  const doc=await getDocument({data:bytes,isEvalSupported:false,useSystemFonts:true}).promise;
  try{let text="";const pages=Math.min(doc.numPages,100);let processed=0;
   for(let i=1;i<=pages&&text.length<96000;i++){const page=await doc.getPage(i);const content=await page.getTextContent();text+="\n[Page "+i+"]\n"+content.items.map(x=>"str" in x?x.str:"").join(" ");processed=i;page.cleanup();}
   if(!text.replace(/\[Page \d+\]/g,"").trim())return {error:"No extractable PDF text; attach page images for vision analysis."};
   return {text:text.slice(0,96000)+(processed<doc.numPages||text.length>96000?"\n[PDF extraction truncated: page or character limit]":"")};
  }finally{await doc.destroy()}
 }catch{return {error:"PDF could not be opened (encrypted, damaged or unsupported)."}}
}
