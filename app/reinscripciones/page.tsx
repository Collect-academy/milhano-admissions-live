import { redirect } from "next/navigation";
export default async function Page({searchParams}:{searchParams:Promise<{status?:string}>}){
const status=(await searchParams).status;
redirect("/alumnos/encuestas/reinscripcion-anticipada"+(typeof status==="string"?"?status="+encodeURIComponent(status):""));
}
