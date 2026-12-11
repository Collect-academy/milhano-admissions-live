import Link from "next/link";
import {openHouseActor} from "@/lib/open-house";
import {eventInterest} from "@/lib/open-house-event-interest";
import {trial} from "@/lib/open-house-trial";
import TrialAdmin from "@/components/open-house-trial-admin";
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<{event?:string}>}){
 const event=(await searchParams).event;
 const actor=await openHouseActor();if(!actor)return <main style={{padding:24}}>Inicia sesión. <Link href="/login?next=/open-house/pasadias">Ingresar</Link></main>;
 try{const data=await trial("list",{},actor.id);if(data.error)return <main style={{padding:24}}>Acceso no autorizado. <Link href="/open-house">Volver</Link></main>;const feedback=await eventInterest("list",{},actor.id).catch(()=>({error:"No se pudo consultar feedback."}));return <TrialAdmin initial={{...data,responses:feedback.responses??[],feedback_error:!!feedback.error}} user={actor.displayName} initialScope={event==="dec"?"closing":event==="nov"?"nov":"all"}/>;}catch{return <main style={{padding:24}}>No se pudo cargar la agenda. <Link href="/open-house">Volver</Link></main>;}
}
