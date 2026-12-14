# Milhano International School — Dashboard y Automatizaciones

**Punto de entrada oficial del proyecto.** Para que cualquier persona o IA pueda realizar cambios con contexto cero, leer en este orden:

1. **README.md** (este documento): alcance, reglas y rutas.
2. **AGENTS.md**: protocolo obligatorio para asistentes, agentes de código y colaboradores.
3. **docs/ARCHITECTURE.md**: mapa de componentes, datos, métricas, seguridad y flujos operativos.
4. **CHANGELOG.md**: registro cronológico de cambios, migraciones, efectos y pruebas.
5. **docs/MILHANO_PROJECT_NOTES.md**: antecedentes históricos; **no** es la referencia de versión actual.

> **Regla permanente:** todo cambio de comportamiento, SQL, UI, seguridad, workflow, configuración o métrica requiere una entrada en CHANGELOG.md en el mismo commit. Si cambia arquitectura, contrato, nomenclatura, ruta, integración o proceso, actualizar también README.md, AGENTS.md y/o docs/ARCHITECTURE.md. Nunca dejar la documentación para después.

## Estado y alcance (verificado el 2026-11-23)

- **Repositorio:** Collect-academy/milhano-admissions-live; rama de producción: main; despliegue en Vercel.
- **Frontend:** Next.js (App Router), React, TypeScript, CSS y Recharts; paquete postgres para el módulo de boletaje.
- **BD:** Supabase milhano-operations, proyecto mhfncmxlpwzyuupxjlxo, PostgreSQL 17; datos CRM, eventos, EOD, agentes, alumnos, After School y Sofía.
- **Origen CRM:** GoHighLevel (GHL). **Integración:** n8n; ElevenLabs para Sofía. El código JSON del repo es referencia/versionado, no prueba de que sea el workflow activo.
- **Zona horaria:** America/Merida. **Regla de cohortes Setter:** corte operativo 14:30; citas y eventos Closer usan fecha real local.
- **Servicios no verificados directamente:** ejecución/configuración viva de n8n y ElevenLabs y navegación autenticada de Vercel; corroborar antes de operaciones sensibles.

## Open House DIC 2026 — miniform público

- Registro independiente: `/open-house/diciembre`; aviso integral `/open-house/diciembre/aviso-de-privacidad`; revisión privada admin `/open-house/diciembre/registros`. WhatsApp precargable mediante fragmento `#wa={{contact.phone}}` (no query string), editable; no búsqueda pública de contactos. Cierre en línea 11 dic 11:00 Mérida.
- Datos: WhatsApp mexicano, tutor, email, grado de interés (P1–P6/S1–S3/Preparatoria), aceptación obligatoria versionada. Recibo local en esquema privado openhouse_dec2026, único por teléfono, rate limit compartido; nunca guarda datos en Git.
- GHL verificado 4 dic: pipeline OPENHOUSE DIC 2026 b1LWvtSjLQslRdEN2ZUl, Agendado 679475e5-ee7d-4c64-ae99-ab8b24d838bd. Solo contacto existente único por WhatsApp (CTWA), nota con datos y consentimiento, oportunidad nueva o avance New Lead/No contesta hacia Agendado. No crea cita, no sobrescribe contacto ni campos de otros eventos, no reabre cerradas ni activa Sofía deliberadamente. Sin n8n. La entrega de mensajes depende de workflows GHL vigentes.
- Registro local antes de sincronización after(); estados pending/processing/confirmed/review. Recepción pública no equivale a confirmación CRM; revisar pendientes desde vista admin y conciliar antes de reintentar manualmente. No reintentos ciegos. No tocar el módulo de noviembre. Verificar razón social y aviso con administración antes de publicar campañas.

## Reinscripciones 2027–2028

Reinscripciones 2027–2028: /reinscripcion (público, código familiar Halloween), /api/reinscripcion/familia (sesión HttpOnly, rate limit, server-only), /alumnos/encuestas/reinscripcion-anticipada (roles admin/viewer y acceso Alumnos). 67 familias, 81 alumnos, una respuesta vigente por familia con historial. Esquema privado reenrollment_family y RPC milhano_reenroll_family_v1 solo service_role. Padrón privado, no datos personales en GitHub. Sin cron, n8n, GHL, Cometa API ni firma electrónica. Menú sin prefetch para esta ruta. El interruptor settings.enabled permite cierre inmediato; rollback frontend por revert. No contar intención como pago. Prueba inicial de interfaz a cargo del usuario; pruebas SQL transaccionales de login, decisiones, reconocimiento y deduplicación aprobadas.

## Milhano Platform / Space — prototipo público

- `/plataforma_mockup`: demostración independiente para stakeholders, sin login de aplicación; HTML/CSS/JS autocontenido en `app/plataforma_mockup/route.ts`. Usa la paleta del dashboard sin compartir su layout ni componentes. Siete vistas navegables, monedas ficticias, retos, ahorro, metas educativas, conversión ilustrativa y perfiles de demostración. Estado local por navegador, sin cuentas reales, datos de alumnos, API, BD, GHL, n8n ni pagos. No indexar; CSP sin conexiones externas. El nombre y los valores no están aprobados como producto final.

- Running Milhano: martes de 06:00 a 07:00 (Mérida), 10 MC por km como hipótesis de demostración. Registro local por martes no futuro, distancia positiva con un decimal, acreditación en billetera e historial, duplicados rechazados; datos de running visibles en inicio, billetera y familia. Verificación real de distancia/asistencia pendiente de definir; sin GPS, pagos, cuentas o BD.

- `proxy.ts` exceptúa exclusivamente la ruta exacta; el resto de la autenticación y las rutas operativas permanecen intactas. Despliegue por integración GitHub/Vercel; comprobar acceso anónimo y regresión de login tras publicación. Rollback: revertir el commit.

## Navegación del producto

| Ruta | Función | Lógica principal |
|---|---|---|
| / | V2 Summary; Auto (GHL) o Manual (EOD) | app/page.tsx, lib/admissions-v2.ts, RPC milhano_get_admissions_v2_payload |
| /v2/leads | Drilldown de scorecards por evento/opportunity | lib/admissions-v2.ts, RPC milhano_get_v2_closer_metric_events y lecturas aisladas |
| /agentes | Productividad y atribución | lib/agent-analytics.ts, RPC de agentes y overrides |
| /analisis-leads | Análisis de Tiempos V3; 50 leads por página | RPC milhano_get_timing_analytics_v3, lib/timing-v3-metrics.ts |
| /pipeline | Inventario y stages operativos | lib/data.ts, stage map |
| /eod | Declaraciones EOD, historial y validación | app/eod/actions.ts, lib/eod-manual.ts |
| /sofia | Indicadores y campañas de Sofía | lib/sofia-analytics.ts, app/api/sofia |
| /alumnos | Expedientes y Formatos 1–5 | lib/student-records.ts, app/alumnos/actions.ts |
| /open-house | Recepción, asistencia y Kanban | Schema privado openhouse, RPC service-only milhano_oh_v1 |
| /open-house/registro | Check-in público por QR | API server-only, solo coincidencia con WhatsApp/correo y verificación adicional |
| /after-school | Talleres y registros (oculto del menú, recuperable) | lib/after-school, tablas as26_* |
| /boletos | Boletaje y pagos | lib/ticketing, esquema ticketing, Stripe |
| /sistema, /reconciliation, /logs | Salud, conciliaciones y auditoría | lib/system-health.ts, lib/reconciliation.ts |

## Reglas de oro (NO romper)

1. **V2 Summary y Agentes son métricas oficiales e híbridas.** Auto/GHL y Manual/EOD deben permanecer separados. No reinterpretar, sumar ni sobrescribir sus datos.
2. **No modificar funciones SQL oficiales para agregar una métrica auxiliar** si se puede añadir un read model separado de solo lectura. Ver la implementación de Pasadía Scheduled.
3. **Unidad de las citas = appointment_id**, no lead único. Los hermanos pueden compartir contacto; vw_milhano_appointment_events_v22 aplica vinculación de cita a opportunity.
4. **Booked ≠ Scheduled ≠ Attended**: fecha de creación de la cita, fecha para la que está programada y esa misma fecha con outcome de asistencia.
5. **No atribuir llamadas WhatsApp humanas no registradas como llamadas comprobadas**. Primer movimiento real de stage o cita creada es evidencia indirecta, no marca exacta de llamada.
6. **Sofía/ElevenLabs es un sistema protegido.** No migrar, sustituir, desconectar ni limitar WhatsApp Calling o agentes al tocar GHL, Meta, n8n, Supabase o dashboard.
7. **No tocar n8n sin necesidad demostrada.** Los cambios de scorecard que reutilizan datos de citas existentes no requieren modificar el workflow.
8. **Pruebas y documentación en el mismo cambio.** Build de Next/TypeScript, pruebas SQL de conteo vs detalle, seguridad/RLS, regresión de V2/Agentes y revisión de Vercel.

## V2 — Contrato de calendarios (2026-11-23)

**Cambio vigente:** Pasadía y Retroalimentación se separan completamente en scorecards Auto/GHL de V2 General y Closer, y en la zona Closer de Agentes. Ya no se clasifican por `appointment_type=trial_day` solamente; se utiliza el **calendar_id de GHL**.

| Calendario | calendar_id | Scorecards |
|---|---|---|
| Pasadía | `a0bvCaXgCdVwSrgPELza` | `trial_days_booked`, `trial_days_scheduled`, `trial_days_showed` |
| Retroalimentación | `Vkw8NTh2ag1QyEzu962b` | `feedback_booked`, `feedback_scheduled`, `feedback_attended` |

- **Booked:** fecha local Mérida en que se creó la cita (`date_added`); se preserva incluso si luego cambia el outcome.
- **Scheduled:** fecha local para cuando está programada la cita (`scheduled_date`); se excluyen `cancelled` y `canceled`.
- **Attended:** fecha programada en el periodo + estado `showed/completed/show/attended`.
- **Unidad:** `appointment_id`, con la atribución a alumno/opportunity de `vw_milhano_appointment_events_v22`, overrides y exclusiones vigentes.
- **Drilldowns:** `/v2/leads` muestra `Agendada el (Mérida)` y `Programada para (Mérida)` y el calendario correcto. Conteo = citas del mismo modelo de datos.
- **EOD Manual:** conserva los totales históricos reportados; NO existe clasificación retroactiva fiable por calendario a partir de números agregados. Tampoco se altera el SQL de Agentes usado para productividad.
- **Agenda de hoy:** `Pasadías Hoy` solo considera el calendario Pasadía; se agrega `Retroalimentación Hoy`, ambos sin canceladas.
- **Modelo auxiliar:** RPC `milhano_get_calendar_appointment_rows_v1(date,date,text)`, `SECURITY INVOKER`, `service_role` únicamente, alimenta V2/Agentes y los seis drilldowns. Fuente SQL en `supabase/migrations/20261123_milhano_calendar_split_pasadia_retro_v1.sql`.
- **Persistencia histórica:** la vista GHL todavía puede etiquetar Retroalimentación como `trial_day`; **no** se mutan citas de origen ni se alteran workflows n8n para resolverlo, pues la separación usa `calendar_id`.

## Closed / Enrolled — regla de medición (2026-11-30)

- En V2 **Auto/GHL**, la scorecard **Closed** requiere un `stage_change` real, válido y no inferido **desde otra etapa** hacia `Closed / Enrolled` dentro del periodo (America/Merida). Un `stage_entry` inicial al crear/importar una opportunity **nunca** representa un cierre.
- **KPI y desglose comparten** la función read-only `milhano_get_verified_closed_events_v1(date,date,text)`, con `EXECUTE` solo para `service_role`. La función original V2/Agentes no se modificó; el frontend superpone el conteo verificado.
- Un cambio real de etapa es evidencia de movimiento comercial, **no** prueba independiente de inscripción o `status=won`. Para inscripciones confirmadas se requerirá reconciliación adicional con la fuente oficial escolar.
- Caso verificado: 23–27 nov 2026 pasa de **1 falso Closed a 0**; el caso era una entrada inicial de stage en una oportunidad Open House, sin transición previa. `Manual EOD` no se toca.

## Registros sin oportunidad en el desglose

Cuando cualquier fila de `/v2/leads` no tenga `ghl_opportunity_id`, Pipeline indica **«No tiene oportunidad»** (en lugar de guion/una etiqueta de pipeline inventada). Contacto muestra el nombre si existe y, en todo caso, el ID de contacto GHL disponible, facilitando su auditoría. Si no hay identidad recuperable, se muestra **«Contacto no identificado»**. La ausencia de opportunity no es prueba de test y no autoriza borrar registros.

Este aviso opera **sobre las filas presentes** en el desglose; no cambia la definición ni el conteo de scorecards. Algunos modelos heredados excluyen citas sin oportunidad antes de construir la tabla; corregir esa diferencia exige revisar métricas y denominadores como tarea separada.

## Desarrollo y despliegue

1. Trabajar desde HEAD de main y comparar con cambios externos. Nunca aplicar un ZIP viejo encima de main.
2. Modificar sólo las rutas y RPC necesarias; conservar IDs de pipeline/calendario y overrides.
3. Preparar migraciones aditivas e idempotencia/rollback explícitos; primero validar lecturas y permisos.
4. Ejecutar npm install --no-audit --no-fund --package-lock=false, npx tsc --noEmit --incremental false y npm run build. El lockfile actual está desincronizado; no usar npm ci hasta reconciliarlo como cambio separado. Probar conteos sobre fechas conocidas (incluido límite de rango y citas de hermanos).
5. Abrir rama/PR; la comprobación automática .github/workflows/dashboard-ci.yml ejecuta TypeScript y build para cambios app/components/lib. No fusionar si falla. Tras aprobar, desplegar en Vercel y verificar UI con usuario autorizado.
6. **Actualizar CHANGELOG.md siempre.** Actualizar el mapa técnico si hay nuevas rutas, funciones o dependencias; dejar las pruebas y el resultado del despliegue.

**Seguridad:** Nunca guardar API keys, contraseñas, datos personales de alumnos, JWT o audio/transcripciones en README, cambios, logs, archivos de ejemplo o commits. Ver riesgos conocidos y controles de revisión en docs/ARCHITECTURE.md.

### Open House: integración directa

- Botón de sincronización exclusivo de administradores: Vercel consulta GHL por HTTPS con el token de lectura en Vault vía DATABASE_URL (alternativamente OPEN_HOUSE_GHL_READ_TOKEN server-only), verifica paginación y cruces, y actualiza el modelo sin tocar asistencia, correcciones ni otros pipelines. Sin cron automático y sin n8n.
- Bienvenida: configurar OPEN_HOUSE_GHL_WELCOME_WEBHOOK_URL (trigger Inbound Webhook de GHL dedicado al evento), encontrar contacto existente por teléfono/email, validar DND y deduplicar por attendance_id; no crear contacto automáticamente ni modificar otros pipelines. Desactivado si falta URL. submitted = webhook aceptado, no WhatsApp entregado. review/dispatching requieren revisión manual, nunca reintento ciego.

- Actualización del listado Open House: manual por defecto; solo el 27/11/2026, cada 30 minutos entre 06:00 y 16:00 Mérida (apagado a las 16:00), en pestaña visible. El aviso y botón Actualizar permiten ver cambios de otros dispositivos y los registros recién guardados sin polling continuo.

- 26/11/2026: búsqueda QR abierta en modo prueba hasta medianoche Mérida. Verificación correcta devuelve aviso preview_verified (sin guardar ni enviar). El 27/11 de 07:00 a 15:30 vuelve al registro real automáticamente; URL permanente sin cambios.

### Open House · Pasadías y recorrido (26/11/2026)
- /open-house/pasadia público: reserva local en Supabase, 11 grados, 21 cupos máximos diarios; 2° secundaria 1, otros 2. Diciembre 2–17 y enero 7–31, laborables; bloqueos por nivel según fecha. /open-house/pasadias privado: consulta e impresión, cancelaciones/bloqueos administrativos. Entrada 06:45, clase Bienestar 07:00, mat/tapete; salida no definida. No se crean citas en GHL todavía; usar esta agenda como fuente de cupos y bloquear cualquier cita externa antes de agendar por otro canal. Consulta GHL 26/11 mostró cero citas existentes en periodo.
- Recorrido: 6 rondas con desplazamientos 0/2/4, 8–10 min por estación, traslados ajustables, estación 7 conjunta sin duración definida; selección de turno, vista por coordinador, impresión/PDF y aviso de exceso de bloque. No polling adicional.
- Sustituye webhook de bienvenida por PUT de etapa Asistido en GHL; verifica contacto/pipeline/estado y solo stages previos permitidos; sin retrocesos, sin otras oportunidades. Token Vault con opportunities.write o OPEN_HOUSE_GHL_WRITE_TOKEN. El 26 solo TEST exacto desde staff; el 27 asistencia real. Reintentos manuales admin con preflight GET; submitted confirma stage, no entrega WhatsApp. Workflow GHL debe estar configurado por operador.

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

- Pasadía: nuevas citas GHL 07:00–07:30 Mérida; llegada QR 06:45. Conciliación permite la ventana histórica 06:45–07:15 con identidad verificada, sin duplicarla. Backend normaliza fecha de claim SQL; no cambiar retroalimentación.

- **Regla definitiva Pasadía (2026-12-01):** GHL 06:45–07:15, aunque existan visitas simultáneas; Google Calendar 07:00–14:00 FREE; WhatsApp usa el inicio de la cita. El backend envía `ignoreFreeSlotValidation:true`, `ignoreDateRange:true` y el host seleccionado únicamente para Pasadía. SQL mantiene cupo por grado/fecha y fechas autorizadas. Verificación admite la ventana temporal anterior de 07:00–07:30 solo para evitar duplicados; ajustar citas existentes por separado, sin volver a crearlas. Una verificación admin sin coincidencia propia ni ambigua permite sincronizar una reserva en revisión. Retroalimentación no cambia.


## Navegación, campañas y Billing Center (2026-12-02)

El PR de reorganización conserva todas las rutas anteriores. `/campanas` es analítica de cohortes de eventos, no las campañas de dispatch de Sofía; `/pipeline` conserva detalle y export. `/billing-center` es un directorio privado por empresa (admin con Auth individual), no un libro contable. El catálogo y los vínculos de oportunidades son datos privados en Supabase; no deben publicarse en GitHub. Ver docs/ARCHITECTURE.md y CHANGELOG.md para cobertura, seguridad y rollback.


### Encuestas — 2026-12-02

Alumnos → Encuestas (`/alumnos/encuestas`) → Encuesta de reinscripción anticipada (`/alumnos/encuestas/reinscripcion-anticipada`). Exportación CSV/XLSX desde `/api/alumnos/encuestas/reinscripcion-anticipada/export?format=csv|xlsx&status=all|early|later|no|unsure|unanswered`. Requiere rol admin/viewer y acceso al módulo Alumnos. Sin códigos familiares, sin cron, sin consulta del catálogo. El formulario público `/reinscripcion` no cambia.


### Festival de Navidad 2026 — boletaje

`/boletos` selecciona `navidad-2026` en modo LIVE. Inventario inicial de 110 asientos habilitados en filas A–F más 10 lugares reservados; fila G (111–130) precreada y bloqueada. La API solo publica asientos habilitados y la interfaz deriva las filas del inventario. Para ampliar, habilitar la fila G completa en Supabase sin redeploy; nunca bloquear lugares ya vendidos o reservados, pasillo central y geometría de Halloween intactos. 67 familias activas, 81 alumnos, un código de administración; mismos códigos familiares. Venta pública: 4 dic 12:00 reabierta el martes 8 dic hasta las 12:00 (mediodía, cierre exclusivo, America/Merida). Administración puede comprar antes de la apertura; el servidor oculta disponibilidad real y compras propias a padres hasta la apertura. Consulta cada 3 s mientras la página está activa. Festival 11 dic: alumnos 07:30, inicio 08:00. Precio heredado $40 MXN, 20 boletos por familia, reserva hasta 10 min o cierre de venta. Stripe mantiene claves LIVE y endpoint `/api/boletos/webhooks/stripe-ticketing`; valida el slug de la orden y del PaymentIntent y acepta histórico de Halloween por ambiente. No se borraron pagos históricos. No se creó cargo de prueba. Rollback frontend: revertir el commit y volver a seleccionar Halloween; inventarios permanecen separados.

## Open House DIC 2026 — entrega de registro y atribución (2026-12-05)
- Dos workflows GHL administrados por el operador: intake (invitación/seguimiento; Goal Event tag `openhouse2_registrado`) y confirmación/recordatorios (Contact Tag Added, misma tag). El miniform, tras guardar consentimiento y resolver un contacto por WhatsApp o crearlo si no existe, añade esa tag mediante POST /contacts/:id/tags; nunca reemplaza otras tags. No n8n, CAPI ni cambios de WABA/Sofía. No implica entrega de mensaje. La hora de verificación `tag_confirmed_at` es independiente del estado de conciliación; notas/duplicados no bloquean una tag de registro válida. Si hay duplicados con etapas incompatibles no se cambian; si todos son elegibles se conserva la oportunidad más antigua como canónica, sin borrar las demás. Si no se verifica el contacto se requiere revisión.
- `/campanas?campaign=b1LWvtSjLQslRdEN2ZUl`: cohorte diciembre separada de noviembre. Consulta paginada GHL al abrir/actualizar, sin polling; guarda pertenencia histórica y primer Ad ID inequívoco por oportunidad en `openhouse_dec2026.ad_attribution` (privado, RLS, sin permisos públicos). Agrupa contactos únicos, registra formulario vinculado, tag verificada, etapa Agendado/Asistido y hitos posteriores por oportunidad/vínculo validado. Los formularios no vinculados se muestran aparte; atribuciones ambiguas/desconocidas no se inventan; sin gasto Meta ni conversiones CAPI. No se toca la operación/check-in de noviembre. El reporte refleja la última lectura y no garantiza capturar un lead eliminado antes de ser observado.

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


## Resiliencia y diagnóstico (2026-12-14)

Resumen: lectura en vivo, coalescencia de consultas concurrentes y último snapshot del mismo periodo/día hasta 5 min únicamente si falla, identificado con hora. No se modifican KPIs. Navegación sin prefetch; Closing del 11 dic sin polling fuera del evento. Diagnóstico: logs Vercel dashboard.summary.read por SHA + pg_stat_statements; PR/CI/Preview y rollback según AGENTS.md. Ver CHANGELOG.md.
