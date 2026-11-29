import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export async function practicePdf(title:string,lines:string[]) {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setAuthor("Custodia Digital");
  const page = doc.addPage([595,842]);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const navy = rgb(.08,.24,.28);
  page.drawRectangle({x:44,y:679,width:507,height:111,color:rgb(.92,.96,.95)});
  page.drawText("CUSTODIA DIGITAL   /   LABORATORIO", {x:62,y:753,font:bold,size:11,color:navy});
  page.drawText(title,{x:62,y:710,font:bold,size:19,color:navy});
  page.drawText(lines.join("\n\n"),{x:62,y:649,font:regular,size:10.5,maxWidth:465,lineHeight:15,color:navy});
  page.drawText("Material académico para revisión de auditoría", {x:62,y:54,font:regular,size:9,color:navy});
  return doc.save();
}

export function downloadPracticeFile(bytes:BlobPart,name:string,type:string) {
  const url = URL.createObjectURL(new Blob([bytes],{type}));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
