export const locationId = "ZzRtp9n8n76ARy99VzJc";
export const calendars = [
 {id:"t1zZRpZ6fyGt09fWUjur",key:"st",label:"School Tour"},
 {id:"a0bvCaXgCdVwSrgPELza",key:"pasadias",label:"Pasadía"},
 {id:"Vkw8NTh2ag1QyEzu962b",key:"retro",label:"Retroalimentación"},
] as const;
export const statuses = [
 {value:"new",label:"New"},{value:"confirmed",label:"Confirmed"},
 {value:"showed",label:"Show"},{value:"noshow",label:"No show"},
 {value:"cancelled",label:"Cancelled"},{value:"invalid",label:"Invalid"},
] as const;
export type CalendarKey = typeof calendars[number]["key"];
export type Status = typeof statuses[number]["value"];
export type Opportunity = {
 id:string; name:string|null; pipeline:string|null; stage:string|null; student:string|null; grade:string|null;
};
export type AuditEntry = {actor_name:string;prior_status:string;requested_status:string;observed_status:string|null;outcome:string;created_at:string;detail:string|null};
export type AgendaRow = {
 id:string; calendarId:string; calendarKey:CalendarKey; calendarName:string;
 contactId:string|null; contactName:string|null; phone:string|null; email:string|null;
 title:string; start:string; end:string|null; bookedAt:string|null; status:string; live:boolean; syncedAt:string|null;
 guardian:string|null; child:string|null; grade:string|null; identitySource:string; identityReview:boolean;
 opportunity:Opportunity|null; related:Opportunity[]; attribution:string|null; override:string|null;
 qrLinked:boolean; qrPossible:boolean; qrState:string|null;
 owner:string|null; ownerId:string|null; notes:string|null; address:string|null;
 audit:AuditEntry[];
};
export const ghlRoot = "https://app.gohighlevel.com/v2/location/"+locationId;
export const contactLink = (id:string) => ghlRoot+"/contacts/detail/"+encodeURIComponent(id);
export const opportunityLink = (id:string) => ghlRoot+"/opportunities/list/"+encodeURIComponent(id)+"?tab=OpportunityDetails";
export const calendarLink = ghlRoot+"/calendars";
export function statusLabel(s:string){return statuses.find(x=>x.value===s)?.label??s??"Sin dato";}
export function meridaDate(value:string|Date){return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Merida",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(value));}
export function normalizedStatus(v:unknown){const s=String(v??"").toLowerCase().trim();return ({show:"showed",attended:"showed",completed:"showed",no_show:"noshow","no-show":"noshow",canceled:"cancelled",active:"confirmed"} as Record<string,string>)[s]??s;}
