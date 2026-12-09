-- A durable single in-flight write per appointment; works with transaction poolers.
create unique index if not exists appointment_status_audit_pending_unique
on admissions_ops.appointment_status_audit(appointment_id) where outcome='pending';
