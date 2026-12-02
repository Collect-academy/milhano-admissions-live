import "server-only";
import { redirect } from "next/navigation";
import { isSupabaseAuthConfigured, requireAdmissionsAppUser } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabase-admin";

export type BillingCompany = "collect" | "milhano";
export type Vendor = { sort_order: number; concept: string; category: string; portal_url: string | null; gmail_terms: string | null; account_verified: boolean };
export async function requireBillingAdmin() {
  const user = await requireAdmissionsAppUser();
  if (!isSupabaseAuthConfigured() || user.role !== "admin") redirect("/");
  return user;
}
export async function getBillingVendors(company: BillingCompany) {
  await requireBillingAdmin();
  const { data, error } = await createSupabaseAdmin().from("milhano_billing_vendors_v1")
    .select("sort_order,concept,category,portal_url,gmail_terms,account_verified")
    .eq("company",company).order("sort_order");
  if (error) return { vendors: [] as Vendor[], unavailable: true };
  return { vendors: (data ?? []) as Vendor[], unavailable: false };
}
export function safePortal(value: string | null) {
  if (!value) return null;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : null; }
  catch { return null; }
}
export function gmailSearch(terms: string | null, month: string) {
  if (!terms) return null;
  const [year,m] = month.split("-").map(Number);
  const next = new Date(Date.UTC(year,m,1)).toISOString().slice(0,10).replaceAll("-","/");
  const query = terms + " {invoice receipt facture reçu billing payment paiement} after:" + month.replace("-","/") + "/01 before:" + next;
  return "https://mail.google.com/mail/u/0/#search/" + encodeURIComponent(query);
}
