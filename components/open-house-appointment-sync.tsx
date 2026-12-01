"use client";
import {useState} from "react";
type Props={type:"trial"|"feedback";id:string;state:string;date:string;startAt?:string|null;appointmentId?:string|null;detail?:string|null;admin:boolean;active:boolean};
const labels:Record<string,string>={pending:"Pendiente GHL",failed:"Pendiente · revisar",legacy:"Pendiente GHL",confirmed:"Confirmada GHL",sending:"En proceso",review:"Requiere conciliación",rejected:"Rechazada"};
export default function AppointmentSync(p:Props){
 const [busy,setBusy]=useState(false),[msg,setMsg]=useState("");
 async function run(mode:"sync"|"verify"|"link"){
  if(busy)return;
  let appointment_id="",start_at="";
  if(p.type==="feedback"&&!p.startAt&&(mode==="sync"||mode==="link")){
   const hour=window.prompt("Hora local de Mérida (HH:MM)");if(!hour||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(hour))return;
   start_at=p.date+"T"+hour+":00-06:00";
  }
  if(mode==="link"){const id=window.prompt("ID de la cita existente en GHL. Confirma que corresponde al mismo alumno.");if(!id)return;appointment_id=id.trim();}
  if(mode==="sync"&&!window.confirm("¿Sincronizar esta reserva con GHL? Si no existe, se creará una cita y podrán dispararse reminders."))return;
  if(mode==="link"&&!window.confirm("¿Vincular la cita existente sin enviar nuevos reminders?"))return;
  setBusy(true);setMsg("Comprobando GHL…");
  try{const r=await fetch("/api/open-house/appointment-sync",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({type:p.type,id:p.id,mode,appointment_id,start_at})});const d=await r.json();setMsg(d.detail??d.error??"Revisar GHL.");if(d.ok){window.alert(d.detail??"Resultado guardado.");window.location.reload();}}
  catch{setMsg("No se pudo verificar. Actualiza y revisa GHL antes de repetir.");}finally{setBusy(false);}
 }
 return <div><strong>{p.active?(labels[p.state]??p.state):"Cancelada"}</strong>{p.appointmentId&&<small style={{display:"block",overflowWrap:"anywhere"}}>GHL: {p.appointmentId}</small>}{p.detail&&<small style={{display:"block"}}>{p.detail}</small>}{p.admin&&p.active&&<div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:6}}>{["pending","failed","legacy"].includes(p.state)&&<button disabled={busy} onClick={()=>void run("sync")}>Sincronizar GHL</button>}{(p.type==="trial"||p.startAt)&&<button disabled={busy} onClick={()=>void run("verify")}>Verificar GHL</button>}{!p.appointmentId&&p.state!=="confirmed"&&<button disabled={busy} onClick={()=>void run("link")}>Vincular existente</button>}</div>}{msg&&<small role="status">{msg}</small>}</div>;
}
