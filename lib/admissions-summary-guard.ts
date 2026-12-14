import "server-only";
import { getAdmissionsV2Payload, type AdmissionsV2Payload } from "@/lib/admissions-v2";
import { createReadGuard } from "@/lib/dashboard-read-guard";

const read = createReadGuard<AdmissionsV2Payload>({
  maxEntries: 12,
  fallbackMs: 300_000,
  report: event => console.info(JSON.stringify({ event: "dashboard.summary.read", ...event, release: process.env.VERCEL_GIT_COMMIT_SHA ?? "local" })),
});

export function getGuardedAdmissionsSummary(start: string, end: string) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Merida", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return read(JSON.stringify([day, start, end]), () => getAdmissionsV2Payload(start, end, AbortSignal.timeout(20_000)));
}
