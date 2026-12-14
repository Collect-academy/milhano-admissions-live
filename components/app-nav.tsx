"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { Locale } from "@/lib/locale";
import styles from "./app-nav.module.css";

type NavLink = { href: string; en: string; es: string };
const operations: NavLink[] = [
  { href: "/whatsapp", en: "WhatsApp", es: "WhatsApp" },
  { href: "/llamadas", en: "Calls", es: "Llamadas" },
  { href: "/agentes", en: "Agents", es: "Agentes" },
  { href: "/sofia", en: "Sofía AI", es: "Sofía IA" },
];
const administration: NavLink[] = [
  { href: "/reconciliation", en: "Reconciliation", es: "Reconciliación" },
  { href: "/logs", en: "Logs", es: "Logs" },
  { href: "/sistema", en: "System", es: "Sistema" },
];
function isActive(path: string, href: string) {
  return path === href || (href !== "/" && path.startsWith(href + "/"));
}

export function AppNav({ locale, showStudents = false, showBilling = false }: {
  locale: Locale; showStudents?: boolean; showLeadership?: boolean; showBilling?: boolean;
}) {
  const pathname = usePathname();
  const [menu, setMenu] = useState<"operations" | "administration" | "appointments" | null>(null);
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !navRef.current?.contains(event.target)) setMenu(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") setMenu(null);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  function link(item: NavLink, inMenu = false) {
    const active = isActive(pathname, item.href) || (item.href === "/campanas" && isActive(pathname, "/pipeline"));
    return <Link prefetch={false} key={item.href} href={item.href} aria-current={active ? "page" : undefined}
      onClick={() => setMenu(null)} className={`nav-link ${active ? "nav-link-active" : ""} ${inMenu ? styles.menuLink : ""}`}>
      {item[locale === "es" ? "es" : "en"]}
    </Link>;
  }
  function group(id: "operations" | "administration", label: string, links: NavLink[]) {
    const active = links.some(item => isActive(pathname, item.href));
    return <div className={styles.group}>
      <button type="button" className={`nav-link ${styles.trigger} ${active ? "nav-link-active" : ""}`}
        aria-expanded={menu === id} aria-controls={`dashboard-nav-${id}`}
        onClick={() => setMenu(menu === id ? null : id)}>
        {label}<ChevronDown size={14} aria-hidden="true" />
      </button>
      {menu === id ? <div className={styles.menu} id={`dashboard-nav-${id}`}>{links.map(item => link(item, true))}</div> : null}
    </div>;
  }
  return <nav ref={navRef} aria-label={locale === "es" ? "Secciones del dashboard" : "Dashboard sections"} className={`app-nav ${styles.nav}`}>
    {link({ href: "/", en: "Summary", es: "Resumen" })}
    {link({ href: "/campanas", en: "Campaigns", es: "Campañas" })}
    <div className={styles.group} onMouseEnter={()=>setMenu("appointments")} onMouseLeave={()=>setMenu(current=>current==="appointments"?null:current)}>
      <div className={styles.split}>
        {link({href:"/citas",en:"Appointments",es:"Citas"})}
        <button type="button" aria-label={locale==="es"?"Tipos de citas":"Appointment types"} aria-expanded={menu==="appointments"} aria-controls="dashboard-nav-appointments" className={styles.arrow} onClick={()=>setMenu(menu==="appointments"?null:"appointments")}><ChevronDown size={14}/></button>
      </div>
      {menu==="appointments"?<div className={styles.menu} id="dashboard-nav-appointments">
        {[{href:"/citas?calendar=st",en:"School Tours",es:"ST"},{href:"/citas?calendar=pasadias",en:"Trial days",es:"Pasadías"},{href:"/citas?calendar=retro",en:"Feedback",es:"Retro"}].map(item=>link(item,true))}
      </div>:null}
    </div>
    {group("operations", locale === "es" ? "Operación" : "Operations", operations)}
    {group("administration", locale === "es" ? "Administración" : "Administration", administration)}
    {showStudents ? link({ href: "/alumnos", en: "Students", es: "Alumnos" }) : null}
    {link({ href: "/open-house", en: "Open House", es: "Open House" })}
    {showBilling ? link({ href: "/billing-center", en: "Billing Center", es: "Billing Center" }) : null}
  </nav>;
}
