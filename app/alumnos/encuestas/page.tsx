import Link from "next/link";
import { StudentModuleLayout } from "@/components/student-module-layout";
import { requireStudentModuleContext } from "@/lib/student-records";
import { isSupabaseAuthConfigured } from "@/lib/auth";
export const dynamic="force-dynamic";
export default async function Page(){
 const context=await requireStudentModuleContext();
 if(!isSupabaseAuthConfigured()||!["admin","viewer"].includes(context.user.role))return <main style={{padding:32}}>No tienes acceso a encuestas. <Link href="/alumnos">Volver a Alumnos</Link></main>;
 return <StudentModuleLayout eyebrow="Alumnos / Encuestas" title="Encuestas" subtitle="Consulta y descarga las respuestas de las encuestas escolares.">
 <section className="panel" style={{padding:24}}><h2>Encuesta de reinscripción anticipada</h2><p>Ciclo escolar 2027–2028 · Una respuesta por familia</p><Link className="primary-button" prefetch={false} href="/alumnos/encuestas/reinscripcion-anticipada">Ver resultados</Link></section>
 </StudentModuleLayout>;
}
