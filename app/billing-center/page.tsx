import Link from "next/link";
import { DashboardLayout } from "@/components/dashboard-layout";
import { getBillingVendors, gmailSearch, requireBillingAdmin, safePortal, type BillingCompany } from "@/lib/billing-center";
import { getDashboardLocale } from "@/lib/i18n";
import { tr } from "@/lib/locale";

export const dynamic = "force-dynamic";
type Params = { company?: string; month?: string };
export default async function BillingCenter({ searchParams }: { searchParams: Promise<Params> }) {
  await requireBillingAdmin();
  const params = await searchParams;
  const locale = await getDashboardLocale();
  const t = (en: string, es: string) => tr(locale,en,es);
  const company: BillingCompany = params.company === "milhano" ? "milhano" : "collect";
  const now = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Merida",year:"numeric",month:"2-digit"}).formatToParts(new Date());
  const current = now.find(p=>p.type==="year")?.value + "-" + now.find(p=>p.type==="month")?.value;
  const month = typeof params.month === "string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(params.month) ? params.month : current;
  const { vendors, excludedCount, unavailable } = await getBillingVendors(company, month);
  const withPortal = vendors.filter(v=>safePortal(v.portal_url)).length;
  return <DashboardLayout eyebrow="Finance · Billing Center" title="Billing Center"
    subtitle={t("Separate company billing directories. Review only the relevant month and account.","Directorios de facturación independientes. Consulta el mes y la cuenta correspondientes.")}
    statusLabel={unavailable ? t("Source unavailable","Fuente no disponible") : `${vendors.length} ${t("concepts","conceptos")} · ${month}`}>
    <section className="panel">
      <div className="panel-heading"><h2>{t("Company","Empresa")}</h2></div>
      <div className="filter-actions">
        <Link className={company==="collect"?"primary-button":"secondary-button"} href={`/billing-center?company=collect&month=${month}`} aria-current={company==="collect"?"page":undefined}>Collect Academy</Link>
        <Link className={company==="milhano"?"primary-button":"secondary-button"} href={`/billing-center?company=milhano&month=${month}`} aria-current={company==="milhano"?"page":undefined}>Milhano</Link>
      </div>
      <form method="get" className="filter-grid" style={{marginTop:16}}>
        <input type="hidden" name="company" value={company}/>
        <label className="filter-field"><span>{t("Billing month","Mes de facturación")}</span><input name="month" type="month" defaultValue={month} min="2000-01" max="2099-12" required/></label>
        <div className="filter-actions"><button type="submit" className="primary-button">{t("Apply","Aplicar")}</button></div>
      </form>
      {!unavailable && excludedCount > 0 ? <p className="panel-note">{excludedCount} {t("concepts excluded for the selected month according to the cashflow schedule.","conceptos excluidos para el mes seleccionado según el calendario del cashflow.")}</p> : null}
    </section>
    {unavailable ? <section className="panel" role="alert">{t("The catalog could not be loaded. This does not mean there are no expenses.","No se pudo cargar el catálogo. Esto no significa que no existan gastos.")}</section> :
      !vendors.length ? <section className="panel"><h2>{t("Catalog not configured","Catálogo aún no configurado")}</h2><p>{t("No active concepts for this company and month. No expenses from the other company are displayed.","No hay conceptos activos para esta empresa y mes. No se muestran gastos de la otra empresa.")}</p></section> :
      <>
        <section className="panel"><div className="panel-heading"><h2>{company==="collect"?"Collect Academy":"Milhano"}</h2></div>
          <p>{vendors.length} {t("concepts","conceptos")} · {withPortal} {t("portal links","accesos a portales")} · {vendors.filter(v=>v.account_verified).length} {t("accounts verified","cuentas verificadas")}</p>
          <p className="panel-note">{t("Initial portal links are not proof of account access. Gmail opens the selected month; check that the correct corporate account is active. No invoice or payment is marked received by opening a link.","Los accesos iniciales no prueban acceso a la cuenta. Gmail abre la búsqueda del mes; verifica que esté activa la cuenta corporativa correcta. Abrir un enlace no marca facturas ni pagos como recibidos.")}</p>
        </section>
        <section className="panel"><div className="table-scroll"><table>
          <thead><tr><th>{t("Concept","Concepto")}</th><th>{t("Category","Categoría")}</th><th>{t("Billing portal","Portal de facturación")}</th><th>Gmail</th><th>{t("Account","Cuenta")}</th></tr></thead>
          <tbody>{vendors.map(v=>{
            const url=safePortal(v.portal_url), gmail=gmailSearch(v.gmail_terms,month);
            return <tr key={v.sort_order}><td><strong>{v.concept}</strong></td><td>{v.category}</td>
              <td>{url?<a className="button-link" target="_blank" rel="noopener noreferrer" href={url}>{t("Open portal","Abrir portal")}</a>:t("Manual / pending","Manual / pendiente")}</td>
              <td>{gmail?<a className="button-link" target="_blank" rel="noopener noreferrer" href={gmail}>{t("Find documents","Buscar documentos")}</a>:"—"}</td>
              <td>{v.account_verified?t("Verified","Validada"):t("Pending account validation","Pendiente de validar cuenta")}</td></tr>;
          })}</tbody>
        </table></div></section>
      </>}
  </DashboardLayout>;
}
