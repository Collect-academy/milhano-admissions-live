# AGENTS.md — protocolo obligatorio para IAs y colaboradores

**Leer README.md, docs/ARCHITECTURE.md y CHANGELOG.md antes de editar.** Este archivo define el contrato de mantenimiento del dashboard Milhano.

## Inicio sin contexto

1. Confirmar repositorio Collect-academy/milhano-admissions-live, HEAD actual de main y estado de despliegue. GitHub main es la referencia, NO ZIPs locales ni documentación histórica.
2. Identificar la ruta Next.js, utilidades lib, componentes, RPC, vistas y tablas afectadas. Trazar dependencias compartidas.
3. Releer definiciones SQL vigentes desde Supabase; no reconstruirlas de recuerdos ni de migraciones antiguas.
4. Identificar dueño del dato (GHL, EOD humano, Sofía, alumno o pago), unidad (appointment, opportunity, contacto, evento) y semántica temporal.
5. Clasificar cambio de solo lectura, escritura o integración externa. Priorizar implementaciones aditivas y aisladas.
6. Planear pruebas de regresión antes del primer cambio.

## Invariantes

- V2 Auto/GHL y Manual/EOD son fuentes diferentes, seleccionables en UI. No mezclar. Setter usa corte 14:30 Mérida; Closer citas reales.
- Agentes usa funciones de atribución y overrides propios. No recalcular productividad desde owner actual del contacto; primero Audit Logs reales.
- Citas: usar vw_milhano_appointment_events_v22, preservar filtros, exclusions, date_added overrides, appointment_status overrides y asignación de hermanos a metric_opportunity_id.
- Los KPIs de citas pueden incluir reservas sin opportunity vinculada. El drilldown no debe ocultarlas por un INNER JOIN: mostrar appointment_id y contact_id sin inventar nombre o fecha de ingreso, y nunca eliminar una cita solo por estar unmatched.
- **Regla de UI de los desgloses V2:** en cualquier fila sin `ghl_opportunity_id`, mostrar en Pipeline **«No tiene oportunidad»**, y en Contacto nombre existente o identificador GHL, incluso si no existe nombre. No inventar datos de contacto y no generar enlaces a oportunidades inexistentes.
- School Tour Scheduled usa su calendario oficial. **Pasadía y Retroalimentación tienen indicadores Booked/Scheduled/Attended separados por calendar_id**; aunque GHL etiquete Retroalimentación como trial_day, nunca agregarla a Pasadía en V2/Agentes. No cambiar las citas originales ni la lógica de n8n para clasificar reportes.
- No confundir «Booked» (fecha creada) con «Scheduled» (fecha de la visita), ni «Attended» (outcome positivo por fecha programada).
- **Closed no admite entradas iniciales de stage**: exigir `stage_change` real, válido, no inferido, con `from_stage` diferente de `to_stage`. Usar `milhano_get_verified_closed_events_v1` para el KPI automático y su drilldown. Un cambio a Closed/Enrolled no equivale necesariamente a `status=won` ni inscripción escolar comprobada.
- No inventar llamadas WhatsApp humanas. Stage_change real o booking son evidencia de gestión como límite superior.
- GHL/n8n/ElevenLabs/WhatsApp Calling de Sofía NO deben romperse ni migrarse por un cambio de dashboard. Evaluar cualquier operación que pueda tener efectos indirectos.
- Evitar SQL DROP/ALTER destructivo, GRANT público, cambios a policy/RLS o cron sin prueba de dependencias y aprobación.

## Patrón de implementación

- Extensiones de métricas: RPC separado SECURITY INVOKER, STABLE, permisos solo service_role. **Clasificar Pasadía/Retroalimentación por calendar_id** y reutilizar la vista canónica para que conteo, agenda de hoy y drilldown compartan citas. Nunca deducir calendario solo de appointment_type.
- Frontend: lectura server-only desde createSupabaseAdmin; tipado en lib/admissions-v2.ts; la UI no debe recibir claves. Preferir llamadas en paralelo cuando no dependan entre sí.
- Un commit/PR autocontenido por cambio; .github/workflows/dashboard-ci.yml ejecuta instalación compatible con el lockfile heredado, TypeScript y build para cambios del dashboard. También verificar fixtures SQL, conteos por scope, fechas límite y casos de hermanos/estado cancelled.
- Verificar permisos con has_function_privilege('anon'...) / authenticated / service_role, nunca asumir.
- No ejecutar pruebas de llamada real ni disparar workflows con efectos secundarios sin autorización.
- El package-lock.json actual está desincronizado con package.json: npm ci falla. El CI usa temporalmente npm install --package-lock=false, como el workflow histórico; reconciliar lockfile en PR separado.
- No actualizar ramas desprotegidas directamente si existe un flujo de PR seguro.
- Entrega al usuario: explicar exacto qué cambió, qué NO cambió, estado de build, migración, necesidad de n8n y rollback.

## Documentación obligatoria en CADA cambio

1. Añadir entrada a CHANGELOG.md con fecha, motivo, archivos, SQL, métricas, pruebas, riesgos, despliegue y rollback.
2. Si cambia la arquitectura o contratos, actualizar docs/ARCHITECTURE.md y el resumen aplicable de README.md.
3. Si cambia el protocolo o una invariante, actualizar AGENTS.md.
4. Revisar documentación y código juntos antes de fusionar; no afirmar despliegue sin comprobarlo.

## Alertas de referencia (auditadas 2026-11-23)

- El repositorio main no está protegido; revisar permisos y habilitar protección cuando se apruebe.
- RLS desactivado para public.milhano_ai_setter_dispatches, con permisos anon/auth: potencial exposición; revisar consumidores n8n y Sofía antes de modificar.
- Vistas SECURITY DEFINER como vw_milhano_student_directory y RPC antiguas ejecutables por anon: revisar y remediar controladamente; datos de alumnos son sensibles.
- El monitor de calidad puede reportar «unknown stage» muy por encima del número de stages no mapeados al cruzar IDs; investigar la definición del chequeo antes de reparar datos.
- No asumir que JSON de n8n con active:false implica que en producción está inactivo.
- La BD y repo son verificables, pero n8n activo, ElevenLabs y UI autenticada requieren verificación aparte.

- Open House: reservas QR y sincronización GHL solo backend server-only. Respetar cupos de grado, referencias únicas, conciliación explícita, acceso admin y ausencia de reenvíos ambiguos. `toNotify:true` en altas nuevas para automations; no disparar reminders al vincular citas existentes. No cancelar localmente una pasadía vinculada/ambigua.

## Seguro operativo — 2026-12-14

- Mantener el guard de Summary, fecha de lectura visible y fallback acotado por rango/día; nunca inventar ceros, no cachear usuarios o secretos. No añadir polling indefinido ni prefetch de páginas pesadas sin medir. Medir duración y errores por release en Vercel y pg_stat_statements, sin PII. Trabajar en PR con CI verde y Preview autenticada, conservar SHA de base para rollback. No fusionar con CI pendiente/fallido ni afirmar producción sin comprobar. Si main no tiene protección obligatoria, solicitar configurarla (required CI + PR); este documento no sustituye el control de GitHub.
