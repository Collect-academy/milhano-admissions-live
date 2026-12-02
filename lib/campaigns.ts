import "server-only";
import { createSupabaseAdmin } from "@/lib/supabase-admin";
export type Campaign = { pipeline_id: string; name: string; event_key: string | null };
export type CampaignMember = { opportunity_id: string; contact_id: string|null; first_observed_at: string|null; current_pipeline: string|null; current_stage: string|null; in_replica: boolean; stage_changes: number; possible_duplicates: number; st_booked: boolean; trial_booked: boolean; feedback_booked: boolean; closed: boolean; history: {at:string;from:string;to:string}[] };
export type CampaignPayload = { summary: { opportunities:number; contacts:number; known_entry:number; st_booked:number; trial_booked:number; feedback_booked:number; closed:number; possible_duplicates:number; current_replica:number }; members: CampaignMember[]; open_house: {registered:number;registered_present:number;walk_ins:number;present_total:number}|null };
export async function getCampaignRegistry() {
 const {data,error}=await createSupabaseAdmin().from("milhano_campaign_registry_v1").select("pipeline_id,name,event_key").order("name");
 return {campaigns:(data??[]) as Campaign[], unavailable:!!error};
}
export async function getCampaignReport(pipelineId:string,offset:number) {
 const {data,error}=await createSupabaseAdmin().rpc("milhano_get_campaign_report_v1",{p_pipeline_id:pipelineId,p_offset:offset});
 return error || !data ? null : data as CampaignPayload;
}
