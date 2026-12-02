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

export function AppNav({ locale, showStudents = false, showBilling = false, showReenrollment = false }: {
  locale: Locale; showStudents?: boolean; showLeadership?: boolean; showBilling?: boolean; showReenrollment?: boolean;
}) {
  const pathname = usePathname();
  const [menu, setMenu] = useState<"operations" | "administration" | null>(null);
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
    return <Link key={item.href} href={item.href} prefetch={item.href === "/reinscripciones" ? false : undefined} aria-current={active ? "page" : undefined}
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
    {group("operations", locale === "es" ? "Operación" : "Operations", operations)}
    {group("administration", locale === "es" ? "Administración" : "Administration", administration)}
    {showStudents ? link({ href: "/alumnos", en: "Students", es: "Alumnos" }) : null}
    {link({ href: "/open-house", en: "Open House", es: "Open House" })}
    {showReenrollment ? link({ href: "/reinscripciones", en: "Re-enrollment", es: "Reinscripciones" }) : null}
    {showBilling ? link({ href: "/billing-center", en: "Billing Center", es: "Billing Center" }) : null}
  </nav>;
}
