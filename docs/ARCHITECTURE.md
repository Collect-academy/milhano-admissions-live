# Arquitectura técnica de Milhano — mapa para mantenimiento seguro

**Fecha de auditoría:** 2026-11-23. **Fuente primaria:** HEAD de GitHub main y esquema/funciones vivas de Supabase. Ver README.md y AGENTS.md antes de modificar. La configuración activa de n8n y ElevenLabs **no** está validada por el repositorio.

## 1. Servicios y responsabilidad del dato

GHL (CRM, oportunidades, stages, citas, llamadas y mensajes)
→ n8n (webhooks, normalización, reconcile y orquestación)
→ Supabase (histórico, métricas, overrides, formularios, campañas)
→ Next.js 16 / App Router + Supabase Admin server-only
→ Vercel (despliegue del dashboard).

ElevenLabs «Sofía» utiliza WhatsApp Calling y workflows n8n para permisos, intentos, post-call y cambios de stage; no debe perder funcionalidad ni cambiar de proveedor por modificaciones del dashboard.

- Proyecto Supabase: milhano-operations (mhfncmxlpwzyuupxjlxo), PostgreSQL 17.6, región us-east-2.
- Zona horaria: America/Merida; el cutoff operativo Setter es 14:30.
- 2026-11-23: ~67 tablas + 62 vistas en public; esquema ticketing con 14 tablas; sofia_internal con 2 tablas. Son cifras de inventario, no contratos fijos.
- 2 tareas pg_cron activas: milhano-sofia-due-campaigns (* * * * *) y milhano-sofia-expired-claims-safe-review (cada 5 min).
- Sin Edge Functions registradas en el proyecto en la auditoría.
- Conector n8n no disponible para consulta directa desde esta auditoría; las versiones JSON de la carpeta n8n NO equivalen a su estado live.

## 2. Autenticación y secretos

- proxy.ts: ruta privada requiere Supabase Auth con claims cuando hay configuración; exenciones para registro público After School y boletaje. Hay fallback Basic Auth cuando faltan variables Supabase (revisar antes de producción).
- lib/auth.ts: roles admin, advisor, viewer, student_staff; la identidad se resuelve contra milhano_app_users. student_staff se restringe a Alumnos.
- lib/supabase/server.ts: cliente SSR con cookies.
- lib/supabase-admin.ts: acceso service-role exclusivamente en servidor; no exponer SUPABASE_SECRET_KEY en React ni documentación.
- Variables de ejemplo en .env.example; los secretos verdaderos pertenecen a Vercel/n8n/gestor de credenciales.
- Los módulos públicos y los pagos requieren análisis de auth/CSRF/webhooks propio antes de cambios.

## 3. Índice de rutas y código

| Ruta / dominio | Frontend y librerías | Fuentes de datos |
|---|---|---|
| / (V2 Summary) | app/page.tsx, components/admissions-v2-cascade.tsx, components/summary-source-switcher.tsx, lib/admissions-v2.ts | milhano_get_admissions_v2_payload, manual EOD, stage map |
| /v2/leads | app/v2/leads/page.tsx, lib/admissions-v2.ts, lib/lead-timing.ts | milhano_get_v2_closer_metric_events; métricas auxiliares aisladas |
| /agentes | app/agentes/page.tsx, components/agent-conversion-funnel.tsx, lib/agent-analytics.ts, lib/agent-productivity.ts | milhano_get_agent_activity, milhano_get_setter_agent_journey, milhano_get_agent_closer_metrics, overrides |
| /analisis-leads | app/analisis-leads/page.tsx, components/lead-timing-lab.tsx, lib/timing-v3-metrics.ts | milhano_get_timing_analytics_v3 y milhano_get_management_evidence_v1 |
| /pipeline | app/pipeline/page.tsx, lib/data.ts | vw_milhano_pipeline_current, milhano_v2_stage_map |
| /eod | app/eod/page.tsx, app/eod/actions.ts, lib/eod-manual.ts, lib/eod-tours.ts | EOD submissions, snapshot, GHL/manual reconciliation |
| /sofia, /sofia/campanas | lib/sofia-analytics.ts, app/api/sofia/* | ai_campaigns, ai_campaign_members, dispatch_attempts, ai_call_insights, runtime_control |
| /alumnos | app/alumnos/actions.ts, lib/student-records.ts, student-form* y formato3* | milhano_students, form_records, permisos, fotos |
| /after-school | app/(dashboard)/after-school, app/(public)/after-school, lib/after-school | as26_* y Stripe |
| /boletos | app/boletos, app/api/boletos, lib/ticketing | ticketing.* (Postgres directo), Stripe |
| /reconciliation, /sistema, /logs | lib/reconciliation.ts, lib/system-health.ts, lib/data.ts | registros de auditoría, controles EOD, salud |

**Código crítico compartido:** lib/date-range.ts, lib/operational-date.ts, lib/supabase-admin.ts, lib/auth.ts, components/dashboard-layout.tsx y componentes de tablas. Cambiarlos implica probar todas las rutas que los usan.

## Milhano Platform / Space — prototipo público

- `/plataforma_mockup`: demostración independiente para stakeholders, sin login de aplicación; HTML/CSS/JS autocontenido en `app/plataforma_mockup/route.ts`. Usa la paleta del dashboard sin compartir su layout ni componentes. Siete vistas navegables, monedas ficticias, retos, ahorro, metas educativas, conversión ilustrativa y perfiles de demostración. Estado local por navegador, sin cuentas reales, datos de alumnos, API, BD, GHL, n8n ni pagos. No indexar; CSP sin conexiones externas. El nombre y los valores no están aprobados como producto final.

- Running Milhano: martes de 06:00 a 07:00 (Mérida), 10 MC por km como hipótesis de demostración. Registro local por martes no futuro, distancia positiva con un decimal, acreditación en billetera e historial, duplicados rechazados; datos de running visibles en inicio, billetera y familia. Verificación real de distancia/asistencia pendiente de definir; sin GPS, pagos, cuentas o BD.

- `proxy.ts` exceptúa exclusivamente la ruta exacta; el resto de la autenticación y las rutas operativas permanecen intactas. Despliegue por integración GitHub/Vercel; comprobar acceso anónimo y regresión de login tras publicación. Rollback: revertir el commit.

## 4. V2 oficial e híbrido: contratos

### 4.1 Origen de números

- V2 Auto/GHL: public.milhano_get_admissions_v2_payload(date,date), apoyado en funciones base v21/cohort, vw_milhano_appointment_events_v22, vw_milhano_opportunities_current y otros modelos operativos.
- V2 Manual: sumas EOD entregadas/validadas. Se puede seleccionar Manual (EOD) en UI; los números no sustituyen ni corrigen GHL.
- Agentes: atribución desde eventos reales y Audit Logs GHL primero, con fallback controlado y milhano_agent_metric_overrides para casos históricos. «Calls made» operativamente representa oportunidades únicas trabajadas por movimiento real de stage, no llamadas telefónicas literales.
- No se deben crear stages ni opportunities ficticios para conciliar manual con automático.
- Setter usa lead operacional con cutoff 14:30 Mérida. Closer y las citas usan sus fechas reales.

### 4.2 Metodología de citas y fechas

- El evento se identifica por appointment_id. Los hermanos pueden compartir ghl_contact_id, y vw_milhano_appointment_events_v22 decide metric_opportunity_id con ranking por tipo/fecha.
- **Citas sin opportunity:** la vista canónica puede conservar una cita real con metric_opportunity_id nulo; V2 School Tour Scheduled incluye esos appointments en el KPI aunque el RPC histórico de detalle (INNER JOIN) los omitía. Desde 2026-11-30, lib/admissions-v2.ts recupera solo los no vinculados para ese desglose y muestra contact ID sin generar oportunidades ficticias. Cualquier test debe confirmarse en origen antes de excluirse o eliminarse.
- La vista de eventos canónica incorpora status overrides, appointment exclusions, date_added override vía vw_milhano_ghl_appointments_metrics y normalización de tipo.
- **Booked:** date_added local en el rango; la cita puede tener fecha futura o pasada.
- **Scheduled:** start_time convertido a scheduled_date en Mérida, dentro del rango y estado distinto de cancelled/canceled.
- **Attended:** scheduled_date en rango y status en showed/completed/show/attended.
- Los tres indicadores NO son el mismo conjunto ni necesariamente forman una progresión monotónica dentro de un solo intervalo.

**Calendarios y separación (2026-11-23):**

- School Tour oficial: `t1zZRpZ6fyGt09fWUjur` (no modificado).
- Pasadía oficial: `a0bvCaXgCdVwSrgPELza`.
- Retroalimentación: `Vkw8NTh2ag1QyEzu962b`.
- En GHL, algunas citas de Retroalimentación siguen con `appointment_type=trial_day`. Esto **ya no debe contaminar Pasadía** en las scorecards; se filtra por `calendar_id` en un nuevo read model **sin modificar** `vw_milhano_appointment_events_v22`, los registros de GHL ni n8n.
- **Seis métricas independientes:** `trial_days_booked / trial_days_scheduled / trial_days_showed` para Pasadía; `feedback_booked / feedback_scheduled / feedback_attended` para Retroalimentación.
- **Booked** filtra `booked_date` en Mérida; **Scheduled** filtra `scheduled_date` y estado distinto de canceled/cancelled; **Attended** filtra `scheduled_date` y estado positivo. Cada cita cuenta una vez por su `appointment_id`.
- **Modelo común:** `public.milhano_get_calendar_appointment_rows_v1(date,date,text)` SECURITY INVOKER, acceso solo service_role. Fuente `supabase/migrations/20261123_milhano_calendar_split_pasadia_retro_v1.sql`.
- **Capa de código:** `lib/admissions-calendar-metrics.ts` paginada, con utilidades `calendarMetricSummary`, `calendarMetricRows` y `calendarRowsAsLeads`. `lib/admissions-v2.ts` añade scorecards de calendario al JSON oficial sin modificar la función SQL oficial; `lib/agent-analytics.ts` conserva School Tours y el criterio de selección de agente del RPC existente, pero utiliza el mismo read model para ambos calendarios.
- **Paneles:** General Auto y Closer Auto en V2 muestran Pasadía y Retroalimentación por separado; Agentes/Cinthia repite las seis cifras mediante el mismo modelo y enlaza los mismos drilldowns. Setter conserva su atribución de productividad sin cambios; Manual EOD agregado no permite separar citas por calendario y permanece intacto.
- **Agenda hoy:** `Pasadías Hoy` se corrige para no incluir Retroalimentación, y se agrega `Retroalimentación Hoy`.
- **Base de comparación SQL 1–23 nov 2026 al momento de revisar:** Pasadía Booked 6 / Scheduled 6 / Attended 2; Retroalimentación 4 / 4 / 2. Los outcomes pueden cambiar al sincronizar GHL, por lo que son cifras de fixture, no objetivos fijos.
- **Semántica importante:** Booked, Scheduled y Attended pueden comprender citas distintas del mismo mes. No calcular tasas de conversión entre esos totales sin cohortes por appointment_id.

### 4.3 Closed: transición real vs. entrada inicial

- **Error corregido el 2026-11-30:** la función oficial histórica `milhano_get_admissions_v2_payload_v21_base` contaba cualquier evento válido hacia Closed/Enrolled, incluidos `stage_entry` generados al crear/importar oportunidades. La función histórica de detalle replicaba el problema. No eran eventos de conversión.
- **Regla vigente Auto/GHL:** únicamente `vw_milhano_stage_events_metrics` con `event_type=stage_change`, `is_valid=true`, `is_inferred=false`, `from_stage` no nulo y distinto de `to_stage`, destino Closed/Enrolled y fecha del movimiento en Mérida dentro del periodo. Se usa DISTINCT por oportunidad.
- **Modelo:** nueva RPC `milhano_get_verified_closed_events_v1(date,date,text)`, SECURITY INVOKER, service_role-only. `lib/admissions-v2.ts` usa esa misma lista para el valor de Closed en V2 General/Closer Auto y para su desglose; la función SQL oficial V2 y la productividad de Agentes no se tocaron.
- **Mediciones contrastadas:** 23–27 nov 2026: antes 1 / corregido 0; noviembre entero: antes 5 / corregido 2; septiembre: antes 6 / corregido 4; octubre: permanece 1. Los 2 cambios reales de noviembre ocurrieron el 9 nov. **Ojo:** las oportunidades aún figuran `status=open` en GHL, así que el KPI representa una transición a la etapa Closed/Enrolled, *no un comprobante de inscripción*.
- La vía Manual EOD permanece con su número reportado; no hay migración ni escritura sobre oportunidades GHL.

### 4.4 Tiempos / atribución

- lib/lead-timing.ts y milhano_get_management_evidence_v1 usan primer stage_change válido, primera cita o outbound manual registrado.
- Una cita creada prueba que hubo gestión **a más tardar** en ese momento; no demuestra la hora exacta de llamada WhatsApp humana. Expresar como límite ≤.
- Ignorar stage_entry inicial importado; no medir tiempos negativos como validaciones reales.
- Análisis V3 es exploratorio y no debe cambiar ni duplicar automáticamente conteos oficiales. Tabla de 50 filas por página, gráficos del conjunto filtrado completo.

## 5. n8n / sincronizaciones

En repositorio n8n/ existen exportaciones versionadas:
- 01 Full Reconciliation V4.1: recupera snapshots GHL, stage map y realiza upserts.
- 02 Opportunity Live Sync: ingesta webhooks GHL, valida origen, actualiza opportunity/stages a través de Supabase.
- 09 Refresh Orchestrator: WhatsApp, llamadas, citas, system health, EOD bajo condiciones.
- Sofía WF03 alimentación individual, WF04 post-call, WF05 decisiones, WF06 scheduler, WF07 outcomes/reintentos y flujos de permisos.

Los archivos JSON pueden mostrar active:false **aunque la versión activa en n8n sea otra**. Confirmar siempre la ejecución activa y conexiones del servicio antes de alterar workflows. Nunca asumir que refrescar dashboard significa ejecutar llamadas.

Estado observado el 2026-11-23:
- Opportunities, webhook_inbox, conciliaciones de WhatsApp y llamadas recibían registros recientes.
- Conectores ghl_call_reconciliation y ghl_whatsapp_reconciliation reportaban éxito el 23 nov.
- Último full_reconciliation visible: 17 nov con estado success, sin fallos reportados.
- pg_cron Sofía cada minuto y cada 5 minutos; live_dispatch_enabled=true, stage_writes_enabled=true, automatic_retry_enabled=true, max_outbound_attempts=2.
- No modificar estos flags para probar scorecards.

## 6. Riesgos y deuda técnica (NO aplicar remedios masivos)

1. **Seguridad:** public.milhano_ai_setter_dispatches tenía RLS=false y grants de lectura/escritura a anon/auth. Revisar consumidores n8n/Sofía, crear plan compatible y corregir con pruebas antes de tocarla.
2. **Datos de alumnos:** vw_milhano_student_directory no es security_invoker, tiene grant SELECT anon; devuelve datos sensibles incluidos CURP y nacimiento. Revisar acceso efectivo y corregir con prioridad sin romper permisos.
3. **RPC antiguas:** 40 funciones SECURITY DEFINER invocables por anon y 42 por authenticated según asesor Supabase. Clasificar funciones una por una y revocar innecesarias; no tratar todas como explotables sin analizar.
4. **Calidad:** monitor opportunities_unknown_stage reportó 1617, pero join directo de IDs encontró 12 oportunidades sin mapeo (10 Mensaje Requested + 2 Leads COLDEM); revisar definición histórica del chequeo antes de corregir números.
5. **Datos futuros:** un evento excel_legacy con fecha 2027-07-06 se registró como válido; revisar al analizar periodos.
6. **Rendimiento:** EXPLAIN (ANALYZE) en noviembre 1–23: V2 ≈1.38–1.48 s; Agentes actividad ≈0.58 s; journey ≈0.47 s; Timing V3 ≈0.50 s; nueva consulta Pasadía Scheduled ≈0.077 s. Son tiempos SQL, no frontend final. Optimizar V2 de forma aislada con pruebas de regresión de conteos.
7. **GitHub:** main no protegida al auditar; package.json usa latest en paquetes esenciales (lockfile existente), revisar CI/protección y política de versiones de forma separada.
8. **Documentación legada:** docs/MILHANO_PROJECT_NOTES.md inicia en V17; no debe considerarse más actual que este documento y la BD viva.
9. **Boletaje y After School:** contienen rutas públicas y pagos Stripe; requieren pruebas propias, ajenas al cambio de pasadías.

## 7. Pruebas mínimas por cambio

- Identificar owner del dato, unidad, periodo y IDs de referencia.
- Guardar baseline de métricas V2/Agentes antes de alterar fuente compartida.
- Revisar SQL y permisos; función read-model nueva preferiblemente aislada y solo service_role.
- Comprobar conteo de scorecard = filas de drilldown para el mismo periodo, scope y filtros, incluyendo cancelaciones, citas de hermanos y reserva fuera del periodo.
- .github/workflows/dashboard-ci.yml verifica PRs del dashboard: npm install --no-audit --no-fund --package-lock=false; npx tsc --noEmit --incremental false; npm run build. El package-lock heredado está desincronizado y requiere corrección aislada posterior. Validar resultado del check y la revisión visual de Vercel antes de merge.
- Confirmar que Selector Manual EOD/Auto GHL y Agentes siguen idénticos.
- Si cualquier cambio afecta n8n, hacer pruebas explícitas de activación/entrega y rollback; el cambio Scheduled no necesita n8n.
- Actualizar CHANGELOG.md en el mismo commit. Documentar estado real de deployment y rollback, no afirmar que se ejecutó una prueba no realizada.


## Open House — 2026-11-27 (implementación propuesta 2026-11-25)

- Rutas /open-house (staff autenticado; admin o membresía openhouse.staff), /open-house/registro (pública únicamente el 27, 07:00–15:30 Mérida), APIs exactas /api/open-house/staff y /api/open-house/public.
- Schema privado openhouse: una familia por contacto GHL/evento, citas múltiples y horarios originales, asistencia y horario real separados, asignación equilibrada por bloque serializada con advisory lock, auditoría y outbox idempotente. Importación inicial de openhouse_import.source_snapshots; no sobrescribe asistencia. RPC public.milhano_oh_v1 SECURITY INVOKER, solo service_role; RLS y sin acceso anon/authenticated a tablas. No logs de PII en repositorio.
- Lookup público requiere teléfono/email exacto, devuelve nombre enmascarado; nombre solo no enumera familias. Confirmación exige nombre completo coincidente o teléfono y correo exactos. Límites DB global e IP HMAC. Staff puede corregir y registrar walk-ins; no muta GHL.
- Outbox registra notificaciones; envío opcional vía webhook GHL dedicado configurado en OPEN_HOUSE_GHL_WELCOME_WEBHOOK_URL; DND y sin contacto bloqueados, claim atómico y sin reintento ambiguo. submitted significa aceptación del webhook, no entrega de WhatsApp; sin n8n para lookup, asistencia, distribución y actualización. Sincronización manual desde Vercel por HTTPS directo a GHL; token de lectura obtenido de Vault vía DATABASE_URL o variable privada. Validación de paginación y conjunto de contactos antes de merge. No sobrescribe asistencia ni correcciones. No cambiar pg_net.
- After School oculto del menú sin borrar rutas, datos ni automatizaciones. Ricardo permitido por membresía; alta de otros operadores explícita por admin. Revisar permisos y pruebas antes de merge.

- **Actualización Open House (2026-11-25):** manual por defecto, al abrir la vista o pulsar Actualizar; sincronizar GHL explícitamente también recarga. Guardar asistencia no vuelve a solicitar la lista completa. Únicamente el 27/11/2026, agenda de 06:00 a 15:30 cada media hora, apagado a las 16:00 (America/Merida); no consultas en pestaña oculta, durante edición/guardado, ni solicitudes de actualización simultáneas. Sin cron, SQL ni n8n nuevos.

- Excepción temporal aplicada 26/11: QR lookup y verificación en producción habilitados un día antes; confirmación válida devuelve preview_verified sin escritura de asistencia/outbox/auditoría ni despacho. Mantiene rate limits y protección de identidad. La excepción expira por fecha en DB; no requiere cron. No cambia ventana real del 27/11. Sin cambio de stage todavía.

## Open House: pasadías y recorrido (2026-11-26)
- Public /open-house/pasadia y POST exacto /api/open-house/pasadia; API server-only con disponibilidad por grado, HMAC rate-limit, idempotencia por request_id, deduplicación por alumno/tutor/grado y advisory lock global para reservar/cancelar/bloquear. RLS en schema privado; RPC public.milhano_oh_trial_v1 SECURITY INVOKER solo service_role. /open-house/pasadias y API privada permiten staff autorizado consultar; solo admin cancela/bloquea. GHL no se modifica por reserva local; mirror Pasadía bloquea día completo si tiene cita externa activa sin grado normalizado. Fuente inicial GHL directa 0 citas en el rango; mientras no exista integración bidireccional, todas las altas deben usar esta agenda. No cron ni polling de pasadías.
- Recorrido cliente puro, offsets 0/2/4 por seis rondas, todos en estación 7; 8–10 min por estación, traslados y hora real ajustables, cierre sin hora final. Datos de familias presentes según snapshot manual existente. Impresión por grupo o general.
- Stage sync reemplaza webhook de bienvenida: RPC service-only milhano_oh_stage_v1 claim/finish y retry admin; 26/11 solo TEST exacto (pM8JTFat5Mi02AHQPy9G), 27/11 todos los elegibles, posterior retry admin. GET verifica opportunityId/contactId/pipeline/status; PUT solo pipelineStageId Asistido si stage previo permitido. DND, sin oportunidad única o avanzada bloqueados. Si timeout/fallo, review; no reintentos ciegos. submitted = etapa confirmada, no entrega WhatsApp. No modifica Sofía, permisos pg_net, n8n ni otras pipelines. No envíos de prueba automáticos.

- 26/11/2026 — En Open House, durante 27/11/2026 06:00–16:00 Mérida, los cambios de familias/outbox generan una señal privada Supabase Realtime sin PII (una por transacción). Solo usuarios activos autorizados para OH, sin permiso de leer tablas privadas; el cliente agrupa señales (1.2 s, mínimo 5 s entre refrescos reactivos), no consulta cuando está oculto o editando, y conserva respaldo de 30 min y botón manual. Fuera de la ventana se desactiva la suscripción; no se crean cron ni workflows n8n. Recorrido muestra las tres coordinaciones siempre, impresión general o individual con horarios y familias (nombre, grado y asistentes si disponibles), offsets 0/2/4 intactos.

- Corrección tras prueba de infraestructura: Realtime DB Broadcast no pudo insertar por falta de partición activa en realtime.messages (SQLSTATE 23514); se retiró la policy nueva y el acceso al helper, sin tocar configuración compartida. Implementación final: contador privado openhouse.change_revision (una actualización por transacción en ventana 27/11 06:00–16:00), RPC service-only milhano_oh_revision_v1 y GET staff?revision=1 autorizado. Cada 30 s solo en pestaña visible y ventana activa se consulta el contador; descarga completa únicamente al detectar cambios, al conectar por primera vez, tras guardar localmente o respaldo de 30 min/manual. Agrupa refrescos, sin solapamientos y sin polling fuera del evento. Prueba SQL: contador avanza una vez en 4 cambios simulados en misma transacción; rollback, maestros autorizado, usuario desconocido bloqueado. Sin n8n. Esta implementación sustituye el intento Realtime anterior.

- 26/11/2026: las rutas QR públicas /open-house/registro y /open-house/pasadia ahora entregan HTML/CSS y JS ES5 independiente (XHR, tabla calendario, UUID emitido por servidor; sin hidratación React, AbortController, crypto.randomUUID de cliente o Intl). Mantiene APIs/QR y validación SQL. La confirmación de ingreso real o preview válido del 26 emite cookie firmada HttpOnly/Secure, 48 h, path API; el formulario de pasadía recupera nombre/correo solo con WhatsApp coincidente y sesión verificada, o nombre completo + WhatsApp coincidentes de una única familia presente si se cambia de dispositivo. Sin teléfono solo ni PII pública, RPC service-only y rate limit. Manual siempre disponible. No n8n, no GHL adicional, no cambios a dashboard privado. Objetivo Safari/iOS antiguos; prueba en hardware pendiente.

- 26/11/2026: orden del formulario público: alumno, grado, calendario, WhatsApp, búsqueda de familia, tutor, correo. Búsqueda al completar teléfono y botón explícito Buscar familia; muestra familia verificada seleccionable y autocompleta datos, permite edición. Si no hay sesión verificada, nombre completo + teléfono de asistente presente; no expone datos por teléfono solo. HTML ES5/XHR orientado a iOS 12.5.7; sin validación física aún. QR sin cambios.

- Pasadías: búsqueda por WhatsApp de 10 dígitos sin pedir nombre adicional; una coincidencia se vincula automáticamente, varias se seleccionan. Sin cookie de ingreso se muestran datos enmascarados y se recuperan los datos completos únicamente dentro de la transacción de reserva; con cookie válida se muestran completos. Edición manual disponible. Se retira Actualizar cupos; disponibilidad inicial por grado y recarga automática si reserva rechazada por cupo o fecha cerrada. RPC original conserva lock y revalidación. ES5/XHR intactos, calendario confirmado por operador en iOS 12.5.7. Sin polling/n8n/GHL adicionales.

- 27/11/2026: registro QR por WhatsApp exacto, sin nombre obligatorio; selección automática si una coincidencia, radio si varias. Nombre completo del tutor visible por coincidencia exacta (decisión operativa del usuario), correo enmascarado incluso con cookie; sin búsqueda pública por nombre ni cambios de ventana. Pasadía mantiene datos completos de contacto solo al guardar. RPC antigua de perfil revocada. Riesgo residual: conocer el teléfono permite ver nombre y confirmar; conservar rate limits y apoyo staff. Nueva /open-house/retroalimentacion pública (ES5/XHR, calendario por grado) y /open-house/retroalimentaciones privada; misma regla de fechas y bloqueos administrativos de pasadía. Modo previa declarada o pasadía agendada, verifica reserva local por teléfono/alumno/grado, valida fecha estrictamente posterior si existe reserva activa aun si se declaró previa, revalida al guardar bajo lock compartido. Si no existe reserva local en modo agendada, solicita verificar/registrar pasadía. Fecha reservada sin hora/cupo de retro definidos; admisiones confirma horario; pasadía previa declarada requiere revisión. Agenda privada con acceso OH; no GHL, n8n ni polling adicional. No altera pasadías ni QR existentes.

- 27/11/2026: registro QR restaura búsqueda alternativa por nombre completo exacto normalizado (sin búsqueda parcial), teléfono tiene prioridad, resultados con nombre completo y correo oculto; total real 1–100 adultos+niños obligatorio en UI, opcional para clientes antiguos. Campo actual_total separado de desglose previo; confirmaciones repetidas no sobrescriben un total existente; staff puede corregirlo. Listado/estadísticas/recorrido muestran total sin doble conteo. Recorrido genera cuatro PDF locales desde snapshot de familias, sin nuevas consultas ni dependencias, en un ZIP nombrado por turno (General, Jose-Lugo, Miguel, Aurora). Mantiene secuencia 0/2/4 e impresión anterior. Sin cambios GHL, pasadías, retroalimentación, n8n. Riesgo: nombre completo conocido permite confirmar, solo exact match y rate limit.

- 27/11/2026: Retroalimentación consulta horarios reales de calendario GHL Vkw8NTh2ag1QyEzu962b por API server-only, 60 min, inicios cada 30 min según GHL. Cruza días permitidos por RPC original, ES5/XHR selección de horario. Claim SQL por request_id + intervalo sin solapamiento; reconsulta slots al confirmar, verifica contacto existente y crea cita oficial con validaciones de GHL activas, toNotify false (no activa automatizaciones). Guarda appointment ID y estado confirmed solo tras respuesta verificable; rechazo libera, timeout ambiguo queda review/sending sin reintento automático. Agenda privada muestra hora/estado. No crea contactos nuevos ni cambia owners/stages. Sin cron ni n8n nuevo. Lectura GHL comprobada; escritura real pendiente de prueba del usuario. No se modifican QR, pasadías, asistencia ni Sofía.


### Open House — sincronización de citas QR (2026-12-01)

- Agendas privadas `/open-house/pasadias` y `/open-house/retroalimentaciones`: reservas locales, GHL ID/estado, acciones admin individuales Sincronizar, Verificar y Vincular existente. Alta manual desde el mismo formulario QR. No exponer datos de las agendas en enlaces públicos.
- Pasadía: reserva local y cupo primero; `after()` de Next.js dispara sincronización server-only. Hora GHL 06:45–07:15 (llegada al campus 06:45); título alumno | grado, `toNotify:true` para workflows de GHL. Se omite free-slot individual solo para pasadía (cupo por grado en SQL, visitas simultáneas). Las citas GHL externas no conciliadas siguen bloqueando el día conservadoramente; las locales vinculadas no vuelven a consumir cupo. No hay cron ni ejecución n8n adicional para crear citas. Los workflows existentes pueden replicar a Google.
- Retro: conserva horario real GHL y bloqueo de intervalos. Nuevas citas habilitan automations. La acción admin permite gestionar legacy con horario válido y conciliar registros existentes; nunca vuelve a crear una cita confirmada o incierta. Cancelar/reagendar una cita GHL sigue siendo operación separada.
- RPC service-only `milhano_oh_appointment_sync_v1`: claim/finish con nonce y lock compartido. POST ambiguo -> review; GET exacto o vínculo explícito validado por contacto, calendario, fecha y hora. No crear contactos ni cambiar pipeline/owner. No backfill masivo, no tocar Sofía.

- Pasadía 2026-12-01 (HTTP 422): antes de crear una cita, leer calendario round_robin y exigir un único responsable seleccionado; enviar su `assignedUserId` y el offset local validado (06:45–07:15). Conservar capacidad por grado en SQL. Diagnóstico HTTP sanitizado por operación/campos/categorías/trace; nunca cuerpo completo.

- Pasadía: nuevas citas GHL 07:00–07:30 Mérida; llegada QR 06:45. Conciliación permite la ventana histórica 06:45–07:15 con identidad verificada, sin duplicarla. Backend normaliza fecha de claim SQL; no cambiar retroalimentación.

- **Regla definitiva Pasadía (2026-12-01):** GHL 06:45–07:15, aunque existan visitas simultáneas; Google Calendar 07:00–14:00 FREE; WhatsApp usa el inicio de la cita. El backend envía `ignoreFreeSlotValidation:true`, `ignoreDateRange:true` y el host seleccionado únicamente para Pasadía. SQL mantiene cupo por grado/fecha y fechas autorizadas. Verificación admite la ventana temporal anterior de 07:00–07:30 solo para evitar duplicados; ajustar citas existentes por separado, sin volver a crearlas. Una verificación admin sin coincidencia propia ni ambigua permite sincronizar una reserva en revisión. Retroalimentación no cambia.


## Módulos aislados propuestos (2026-12-02)

- `components/app-nav.tsx` y CSS module: menús Operación/Administración, sin borrar rutas. Legacy sigue accesible desde el selector de Resumen. `/pipeline` mantiene filtros/export y pagina su lectura antes del filtro operacional; `/campanas` no reutiliza sus KPIs de admisiones.
- `app/billing-center/page.tsx`, `lib/billing-center.ts`: autorización admin individual antes de leer `milhano_billing_vendors_v1`, selección obligatoria de empresa en consulta, mes para búsquedas Gmail. No hay acceso cliente a tabla, pagos, facturas ni importes. Las empresas están segregadas por company; no mostrar datos de otra empresa ni usar Basic Auth fallback.
- `app/campanas/page.tsx`, `lib/campaigns.ts`: autenticar antes de leer; registry por GHL pipeline ID. Membership de origen persistente + observaciones actuales y eventos válidos; Open House agrega familias de su esquema existente. Contacto deduplicado no implica que dos opportunities correspondan al mismo alumno. Candidatos de Setter/Closer por contacto y fecha se reportan aparte; solo identidad exacta o link explícito validado permite atribución. RPC SECURITY INVOKER service_role-only, paginación de 50. El historial mostrado cubre los eventos observados, no garantiza historial completo de GHL. Booked usa calendario oficial y date_added posterior a entrada observada. Closed requiere transición real, no stage_entry. No cambiar V2/Agentes/WhatsApp/Sofía.
- Dependencia: migración aditiva `20261202100000_milhano_billing_campaign_registry.sql`, seed privado, posteriormente ingesta append-only de oportunidades para campañas nuevas y backfill histórico. No inventar campañas sin ID. Ante fuente no disponible mostrar error, no ceros.


## Reinscripción familiar (2026-12-02)

Reinscripciones 2027–2028: /reinscripcion (público, código familiar Halloween), /api/reinscripcion/familia (sesión HttpOnly, rate limit, server-only), /alumnos/encuestas/reinscripcion-anticipada (roles admin/viewer y acceso Alumnos). 67 familias, 81 alumnos, una respuesta vigente por familia con historial. Esquema privado reenrollment_family y RPC milhano_reenroll_family_v1 solo service_role. Padrón privado, no datos personales en GitHub. Sin cron, n8n, GHL, Cometa API ni firma electrónica. Menú sin prefetch para esta ruta. El interruptor settings.enabled permite cierre inmediato; rollback frontend por revert. No contar intención como pago. Prueba inicial de interfaz a cargo del usuario; pruebas SQL transaccionales de login, decisiones, reconocimiento y deduplicación aprobadas.


### Encuestas — 2026-12-02

Alumnos → Encuestas (`/alumnos/encuestas`) → Encuesta de reinscripción anticipada (`/alumnos/encuestas/reinscripcion-anticipada`). Exportación CSV/XLSX desde `/api/alumnos/encuestas/reinscripcion-anticipada/export?format=csv|xlsx&status=all|early|later|no|unsure|unanswered`. Requiere rol admin/viewer y acceso al módulo Alumnos. Sin códigos familiares, sin cron, sin consulta del catálogo. El formulario público `/reinscripcion` no cambia.

## Open House diciembre 2026 — intake público (2026-12-04)

Rutas públicas exactas /open-house/diciembre, /open-house/diciembre/aviso-de-privacidad, POST /api/open-house/diciembre; proxy protege /open-house/diciembre/registros y página exige admin real. HTML legacy con CSP, fragmento de teléfono sin enviarlo en URL HTTP, no consulta PII desde navegador, consentimiento obligatorio server-side, honeypot, origin y rate limit HMAC/SQL. Esquema privado openhouse_dec2026 con RLS y sin permisos anon/authenticated; DATABASE_URL server-only. Una fila por teléfono para el evento, primera solicitud prevalece, fecha/version de consentimiento. after() toma claim pending -> processing, GHL lookup único por WhatsApp, busca solo pipeline b1LWvtSjLQslRdEN2ZUl, nota de datos del formulario, alta/avance a Agendado 679475e5-ee7d-4c64-ae99-ab8b24d838bd solo desde New Lead/No contesta; no muta contacto global, otros pipelines, citas ni configuraciones. Resultados ambiguos y etapas avanzadas quedan review, sin reenvío automático. Recepción local no asegura sincronización o WhatsApp enviado. Vista admin permite revisión manual. Sin cron/n8n, rollback frontend por revert conservando recibos. La ruta anterior y los workflows de Sofía no se modifican.

## Diciembre 2026 — registro, etiqueta y cohorte de anuncios (05/12/2026)
- `lib/open-house-dec2026.ts`: POST público validado y persistido en `openhouse_dec2026.registrations`; `after()` verifica contacto por teléfono exacto con token server-only. La conciliación solo lee/escribe el pipeline `b1LWvtSjLQslRdEN2ZUl`, nunca regresa etapas avanzadas ni reabre oportunidades cerradas. Tras guardar el consentimiento, POST aditivo `/contacts/{id}/tags` con `openhouse2_registrado`; una respuesta incierta se comprueba con GET del contacto. `tag_confirmed_at` registra evidencia de etiqueta, incluso si nota o etapa quedan en review. Duplicados existentes no se borran; selección determinista para etapas compatibles. Sin reenvío automático de WhatsApp desde Vercel. Workflow GHL 1 sale por tag; workflow GHL 2 entra por tag. Los workflows los administra el operador.
- SQL aplicado: migraciones `openhouse_dec2026_ad_attribution` (tabla opportunity_id PK, contact_id, ad_id, captured_at, RLS y revocación public/anon/authenticated) y `openhouse_dec2026_registration_tag_evidence` (tag_confirmed_at nullable). Registro de campaña en `milhano_campaign_registry_v1`, event_key `2026-12-11`; carga inicial 15 oportunidades y 15 atribuciones de GHL, 12 contactos únicos; 0 formularios a la hora de captura. No modificar registros de noviembre.
- `getDecCampaignReport()` recupera oportunidades por pipeline con paginación y validación de total/identidades, almacena membresía histórica y atribución inequívoca (allowlist de IDs de Meta, conserva ID anterior de Abigail para histórico; no sobrescribe). Reporte autenticado por `requireAdmissionsAppUser`, 50 filas por página, no expone datos de consentimiento ni correo/teléfono en listado de campañas. Usa vistas existentes de citas y eventos con vínculos explícitos; Closed significa etapa, no inscripción verificada; Asistido en GHL no sustituye check-in. Sin polling ni n8n ni gasto Meta. No se infieren ceros si falla una fuente. Revisión administrativa de formularios no vinculados o errores; los datos históricos no se borran por salidas de pipeline.
- Rollback de aplicación: revert del PR; tablas aditivas pueden conservarse. Si se retira diciembre del selector, no borrar cohorte ni datos de consentimiento; revisar dependencias antes de remover registro de campaña.

## 2026-12-09 — Open House DIC 2026: altas desde miniform sin contacto previo

- El registro válido comprueba coincidencias exactas por WhatsApp (+52 y +521) y correo mediante API GHL v3 antes de crear un contacto. Si las búsquedas completas no encuentran coincidencias, crea contacto con origen `Open House DIC 2026 - Miniform externo`, oportunidad directa en Agendado y etiqueta `openhouse2_registrado`. Reutiliza contactos inequívocos por WhatsApp, no sobreescribe datos de otros contactos ni crea duplicados ante conflictos o resultados inciertos. Conserva etapas avanzadas y el histórico de atribución; no inventa Ad ID. No n8n adicional. Los cinco registros web sin contacto se conciliaron en GHL (contacto, oportunidad Agendado, etiqueta y nota verificados); entrega de WhatsApp no acreditada. No se alteran workflows, noviembre ni Sofía.


## 2026-12-09 — Agenda operativa Citas

- Menú principal Citas y dropdown ST | Pasadías | Retro. Una ruta privada `/citas`, tabla compacta de 50 filas por página, semana local inicial, filtros fecha programada, status, calendario, orden y búsqueda; panel lateral, contactos y oportunidades con enlaces GHL por ID. La fecha/cita abre el detalle local y el ID se puede copiar. La ruta exacta al modal de cita GHL no se ha acreditado; se usa el acceso a citas del contacto y a Calendarios. No se inventa enlace directo al modal.
- Fuente de lectura: réplica `milhano_ghl_appointments` (sin excluir por falta de opportunity), más GHL directo por calendar_id oficial y rango, dividido en bloques de 31 días; consulta viva hasta 93 días y réplica histórica hasta 366. Identidad por ID QR exacto o candidato único teléfono/fecha/calendario (marcado para revisión), oportunidad canónica V22 y vínculos de hermanos distinguidos; contactos faltantes por búsqueda agrupada GHL. No se cambian vínculos por nombre ni modelos KPI. Google: no hay mapping de ID de evento verificado, por tanto no se infieren títulos/links externos.
- Escritura privada `POST /api/citas/status` same-origin, admin/advisor con sesión individual; viewer solo lectura, student_staff no tiene acceso. Claim durable por appointment_id en schema privado admissions_ops; GET previo valida ubicación, calendario, contacto, horario y status, PUT solo appointmentStatus + toNotify:false (sin solicitar automations), GET posterior verifica identidad, horario, título y status. Actualiza solo evidencia de status del mirror existente si no hay un dato más nuevo; conserva overrides KPI y manual EOD; si cita aún no existe en réplica, indica pendiente de ingesta. Auditoría registra actor, estado anterior/nuevo, outcome y tiempos. No reintentar escrituras ambiguas automáticamente. Cancelled/Invalid en ST requieren confirmación; Pasadía/Retro no permiten cancelación o reactivación desde aquí hasta conciliar cupos QR y replicación Google. No reagenda ni crea citas. No cambia workflows, Sofía ni n8n.
- Verificación de lectura del 7–13 dic: GHL 11 ST, 10 Pasadías, 6 Retro (27); réplica 24, tres estados discrepantes. Caso de Kary: un candidato QR por WhatsApp/fecha única, sin vínculo directo. RLS/audit sin permisos anon/authenticated. No se modificó una cita real para probar; prueba integral autenticada de cambio real, URLs y UI pendiente. 


## 2026-12-10 — Open House diciembre: recepción por evento

- `/open-house` abre el evento 11 dic 11:00; `?event=nov` conserva la asistencia histórica de noviembre en solo lectura y enlaza el seguimiento dinámico de campaña. Dos registros por contacto en fechas distintas, no se mutan oportunidades de noviembre. Lista, filtro de asistencia, Kanban, recorrido y estadísticas por evento; menú QR agrupado, links GHL, conteo real y recurrencia por contacto verificado. PDF/ZIP parametrizados por fecha. Coordinadores José Lugo, Miguel y Aurora; estaciones sin cambios.
- RPC nuevas `milhano_oh_dec_*` SECURITY INVOKER service_role-only, sin modificar RPC de noviembre; revisión privada diciembre 11/12 06:00–16:00, consulta de contador cada 30s y respaldo cada 30min en pestaña visible. Check-in público de prueba 10/12 (no escribe asistencia/WhatsApp), real 11/12 07:00–15:30. Mismo QR /open-house/registro, /open-house/pasadia y /open-house/retroalimentacion. Staff/manual real desde 11/12 07:00. GHL merge verifica paginación completa, contact ID y pipeline; no elimina histórico, no inventa vínculos ambiguos. Miniform confirmado por tag se incorpora al evento; prueba conocida excluida de recepción. Alta manual guardada antes de GHL, claim idempotente, lookup exacto +52/+521/email, reutiliza o crea contacto, solo pipeline diciembre, Asistido directo o transición válida, DND/ambiguos quedan bloqueados o review. No añade tag de recordatorios a walk-ins ni solicita WhatsApp directo.
- Pasadía y Retro mantienen capacidad/calendarios/locks compartidos. Perfil admite ambas cohortes y muestra etiqueta de evento; nueva Pasadía vinculada por ID seleccionado guarda family_id nullable; antiguas no se reasignan, Retro conserva family_id. No cambia calendarios, horarios de visitas, n8n, Sofía ni flujos existentes. La atribución de conversiones posteriores conserva modelos actuales; conciliación de vínculos y deduplicación entre campañas sigue pendiente de KPI postevento.
- Seed verificado: 161 oportunidades, 157 contactos únicos GHL, 157 filas recepción diciembre, 21 registradas, 13 miniforms reales vinculados, 0 presentes. Noviembre permanece 176/92/30. Pruebas SQL: listas y permisos, preview check-in (rollback, no asistencia), alta manual local en rollback, perfil QR ambas cohortes y evidencia de que las 10 reservas anteriores de pasadía no fueron reasignadas. Prueba real GHL de Asistido, entrega WhatsApp, PDFs/QR en dispositivo y UI autenticada pendiente. No se hicieron escrituras GHL durante desarrollo.


## Resiliencia de lecturas (2026-12-14)

Summary usa lib/admissions-summary-guard.ts y lib/dashboard-read-guard.ts: coalescencia por proceso y rango/día, fallback de 5 min solo ante error con hora explícita, máximo 12 snapshots, sin cache de éxito entre peticiones. No se comparte entre instancias ni sustituye el historial. Telemetría dashboard.summary.read: outcome, duration_ms, release. Timeout de RPC 20s; error.tsx ofrece reintento y digest. Closing 11 dic fuera de ventana: refresco manual. Ver AGENTS.md para CI y rollback.
