import { Buffer } from "node:buffer";
export type FamilyExportRow={id:string;family:string;students:{name:string;grade:string;loyalty:boolean}[];tutors:string[];response:{decision:string;respondent:string;estimated_month:string|null;reason:string|null;feedback:string|null;loyalty_ack:boolean;updated_at:string;revision:number}|null};
export const surveyLabels:Record<string,string>={early:"Reinscripción anticipada",later:"Reinscripción posterior",no:"No continúa",unsure:"Indecisa",unanswered:"Sin respuesta"};
export function surveyRows(families:FamilyExportRow[],status:string):string[][]{
 const selected=families.filter(f=>status==="all"||(f.response?.decision||"unanswered")===status);
 return [["ID familiar","Familia / referencia","Alumnos","Grados","Número de alumnos","Alumnos con fidelidad","Tutores registrados","Decisión familiar","Nombre de quien respondió","Mes estimado","Motivo de baja","Retroalimentación","Reconocimiento de pérdida de beneficios","Fecha de respuesta (Mérida)","Revisión","Seguimiento"],...selected.map(f=>{
 const r=f.response;const loyalty=f.students.filter(s=>s.loyalty);
 return [f.id,f.family,f.students.map(s=>s.name).join(" | "),f.students.map(s=>s.grade).join(" | "),String(f.students.length),loyalty.map(s=>s.name).join(" | "),f.tutors.join(" | "),surveyLabels[r?.decision||"unanswered"],r?.respondent||"",r?.estimated_month||"",r?.reason||"",r?.feedback||"",r?.decision==="no"&&loyalty.length?(r.loyalty_ack?"Sí":"No"):"No aplica",r?new Date(r.updated_at).toLocaleString("es-MX",{timeZone:"America/Merida"}):"",r?String(r.revision):"",r?.decision==="early"?"Firma presencial en Dirección":r?.decision==="no"&&loyalty.length?"Renuncia presencial en Dirección":r?"Contactar por WhatsApp":"Esperar respuesta"];
 })];
}
export function csv(rows:string[][]):string{
 return "\uFEFF"+rows.map(row=>row.map(v=>{const s=String(v??"");const safe=/^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(s)?"'"+s:s;return '"'+safe.replace(/"/g,'""')+'"';}).join(",")).join("\r\n");
}
const xml=(s:string)=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function col(n:number){let s="";for(n++;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;}
function crc32(bytes:Buffer){let crc=0xffffffff;for(const b of bytes){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
function zip(files:Record<string,string>):Buffer{
 const local:Buffer[]=[],central:Buffer[]=[];let offset=0,centralLength=0;
 for(const [path,value] of Object.entries(files)){const name=Buffer.from(path),body=Buffer.from(value),crc=crc32(body);const h=Buffer.alloc(30);h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(20,4);h.writeUInt16LE(0x800,6);h.writeUInt16LE(0x21,12);h.writeUInt32LE(crc,14);h.writeUInt32LE(body.length,18);h.writeUInt32LE(body.length,22);h.writeUInt16LE(name.length,26);
 const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50,0);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt16LE(0x21,14);c.writeUInt32LE(crc,16);c.writeUInt32LE(body.length,20);c.writeUInt32LE(body.length,24);c.writeUInt16LE(name.length,28);c.writeUInt32LE(offset,42);
 local.push(h,name,body);central.push(c,name);offset+=h.length+name.length+body.length;centralLength+=c.length+name.length;
 }
 const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);end.writeUInt32LE(centralLength,12);end.writeUInt32LE(offset,16);return Buffer.concat([...local,...central,end]);
}
export function xlsx(rows:string[][]):Buffer{
 const end=col(Math.max(0,(rows[0]?.length||1)-1))+Math.max(1,rows.length);
 const sheet=declaration+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:'+end+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="'+(rows[0]?.length||1)+'" width="25" customWidth="1"/></cols><sheetData>'+rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>'<c r="'+col(j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(String(v??""))+'</t></is></c>').join("")+'</row>').join("")+'</sheetData><autoFilter ref="A1:'+end+'"/></worksheet>';
 return zip({
 "[Content_Types].xml":declaration+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
 "_rels/.rels":declaration+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 "xl/workbook.xml":declaration+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="Reinscripción anticipada" sheetId="1" r:id="rId1"/></sheets></workbook>',
 "xl/_rels/workbook.xml.rels":declaration+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
 "xl/worksheets/sheet1.xml":sheet
 });
}
