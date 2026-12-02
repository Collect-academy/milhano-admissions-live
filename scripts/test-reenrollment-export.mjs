import assert from "node:assert/strict";
import {csv,xlsx,surveyRows} from "../lib/reenrollment-export.ts";
const fixture=[{id:"demo-a",family:"Prueba A",students:[{name:"Niño & Niña",grade:"2.º",loyalty:true}],tutors:["Tutor A"],response:{decision:"no",respondent:"Tutor A",estimated_month:null,reason:"=1+1",feedback:'Coma, comillas " y\nacentos á',loyalty_ack:true,updated_at:"2026-12-02T20:00:00Z",revision:1}},{id:"demo-b",family:"Prueba B",students:[{name:"Alumno B",grade:"3.º",loyalty:false}],tutors:[],response:null}];
const rows=surveyRows(fixture,"all");
assert.equal(rows.length,3);assert.equal(surveyRows(fixture,"unanswered").length,2);assert.equal(surveyRows(fixture,"no")[1][7],"No continúa");
const text=csv(rows);assert.ok(text.startsWith("\uFEFF"));assert.ok(text.includes('"\'=1+1"'));assert.ok(text.includes('comillas ""'));
const zip=xlsx(rows), files=new Map();let off=0;
while(zip.readUInt32LE(off)===0x04034b50){const len=zip.readUInt32LE(off+18),nameLen=zip.readUInt16LE(off+26),extra=zip.readUInt16LE(off+28);const name=zip.toString("utf8",off+30,off+30+nameLen);const start=off+30+nameLen+extra;files.set(name,zip.toString("utf8",start,start+len));off=start+len;}
assert.equal(zip.readUInt32LE(off),0x02014b50);assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);assert.equal(files.size,5);
const sheet=files.get("xl/worksheets/sheet1.xml");assert.ok(sheet.includes('ref="A1:P3"'));assert.ok(sheet.includes("Niño &amp; Niña"));assert.ok(sheet.includes('t="inlineStr"'));assert.ok(sheet.includes("=1+1"));assert.ok(!sheet.includes("<f>"));console.log("Survey export tests passed");
