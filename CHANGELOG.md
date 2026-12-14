# CHANGELOG — Milhano dashboard

## 2026-12-14 — Resiliencia del dashboard

- Hallazgos acumulados pg_stat_statements: refresh_system_health 1,374 llamadas (~1.23 s media); admissions V2 608 (~1.94 s) y otro plan/entrada 73 (~5.15 s). No se establece causalidad del crash sin logs de Vercel.
- Resumen autorizado antes de leer; coalescencia por rango y día Mérida en cada proceso, sin cache de lecturas sanas entre peticiones. Si falla, última lectura válida del mismo rango/día hasta 5 min, marcada explícitamente con hora; sin snapshot se muestra error y reintento, jamás ceros artificiales. RPC originales y métricas intactas; timeout de 20 s para las tres lecturas de Summary. Sin persistencia de datos en Git ni en almacenamiento cliente.
- Navegación sin prefetch; Closing y reservas del 11 dic dejan de hacer polling fuera de la ventana del evento 06–16 h; refresco manual y operaciones permanecen. Logs estructurados de Summary con duración, outcome y SHA (sin PII), error boundary con digest. CI añade pruebas de concurrencia, caducidad, aislamiento y recuperación. No hay migración, escritura en BD, cambio GHL/n8n/Sofía ni pagos. Rollback: revertir commit; verificar CI, Preview y producción autenticada antes de declarar resuelto. Logs Vercel y estado de protección de main requieren acceso separado.

Registro obligatorio y acumulativo. **Cada commit que cambie comportamiento, datos, SQL, seguridad, integraciones o interfaz debe agregar una entrada**. No borrar entradas anteriores. Versiones antiguas en docs/MILHANO_PROJECT_NOTES.md y CAMBIOS_* son antecedentes, no estado actual.










## 2026-12-11 — Búsqueda automática de familia en feedback

- Solo compartir feedback consulta automáticamente por WhatsApp al completar 10 dígitos, con botón de respaldo, autocompletado y selección si hay varias coincidencias de diciembre. Valida familia/WhatsApp/evento en servidor; si no hay registro permite entrada manual. Sin cambios en reservas, cupos ni histórico. Prueba SQL rollback: búsqueda, rechazo de ID incorrecto y guardado con contacto correcto sin crear cita.


## 2026-12-11 — Feedback independiente del booking

- Mismo QR de Pasadía: elegir agendar o solo compartir feedback. Envío independiente con WhatsApp, comentario obligatorio y nombre opcional, sin alumno/grado/fecha. Tabla privada por evento y nota GHL independiente, deduplicación de respuesta idéntica por teléfono, estado y reintento administrativo seguro; contacto no verificable queda pendiente. Sin creación de citas ni cambios de cupos. Closing lista feedback independiente y feedback con booking por separado, con conteo de teléfonos únicos y actualización cada 5s. Conserva el campo opcional de la reserva y las respuestas previas. Prueba SQL rollback verificó guardado, deduplicación, contacto, claim/finish, lectura y número de citas sin cambios; nota real y prueba desde celular pendientes.


## 2026-12-11 — Feedback del tutor al agendar Pasadía

- Pregunta abierta opcional de hasta 1500 caracteres en el QR existente. Respuesta persistida atómicamente con la reserva; no altera cupos, reglas ni reservas previas. La nota del contacto GHL se envía en paralelo con la cita, con referencia de reserva y evento, escape HTML y claim independiente contra duplicados. Sin custom fields. Closing muestra respuesta y estado de nota; admin puede enviar una nota pendiente/fallida sin recrear cita. Resultados ambiguos requieren conciliación manual. Prueba SQL rollback de persistencia, identidad, claim único y finish exitosa; envío real pendiente de primera respuesta.


## 2026-12-11 — Closing Open House diciembre: Pasadías

- Vista `/open-house/pasadias?event=dec` con reservas nuevas del 11 dic vinculadas a OH diciembre, familias asistentes únicas, citas confirmadas GHL y pendientes; otras reservas de hoy accesibles en filtro aparte. Poll cada 5 segundos en pestaña visible. Link Closing · Pasadías en recepción.
- Reserva QR mantiene URLs y cupos compartidos; selección explícita de familia preserva el evento, entrada manual del día puede vincularse por WhatsApp exacto a una sola familia presente de diciembre. No reasigna citas históricas. Selector muestra evento y validaciones explícitas.
- Sincronización automática usa familia de origen en vez de asumir noviembre; reenvío idempotente de pendiente conserva claims y verifica la cita nueva mediante GET posterior. Conserva cupo si falla GHL, no duplica citas ni cambia workflows. Prueba SQL de reserva/claim en rollback exitosa; calendario GHL activo con un responsable; pendiente validar primera cita real del evento.


## 2026-12-11 — Hotfix recepción Open House

- Diciembre: 1 grupo hasta 6 familias presentes, 2 para 7–11, 3 desde 12. Rebalanceo de coordinadores por asistencia con el lock del evento, conserva noviembre. Kanban, recorrido y ZIP/PDF muestran solo grupos activos (offsets 0/3 para dos grupos). Redistribución automática al cambiar asistencia; no hay bloqueo persistente de recorrido todavía. 
- QR de asistencia: botón muestra validación explícita en vez de quedar deshabilitado por datos incompletos, confirmación responde tras guardar en Supabase; dispatch GHL mediante after(), separado del resultado de check-in. No cambia QR, horarios ni otros formularios.
- Pruebas: 10 presentes reales quedaron 5 José Lugo / 5 Miguel; confirmación SQL en rollback devolvió ok, consulta HTTP pública devolvió 200. No se enviaron mensajes de prueba. Causa exacta del fallo de navegador no reproducida.


## 2026-12-10 — Milhano Platform / Space: Running Milhano

- Agrega séptima vista al mockup público: running semanal martes 06:00–07:00 Mérida, 10 MC/km de ejemplo. Registro simulado de un martes no futuro por fecha, distancia con hasta un decimal, acreditación única al saldo y movimiento; resumen en inicio, billetera y familia. Migra estado local anterior sin reiniciarlo. Pruebas unitarias de fecha y distancia; comprobación de despliegue e interacción web pendiente. No modifica proxy, operaciones, BD, GHL, n8n ni pagos. Rollback por revert del commit.

## 2026-12-10 — Milhano Platform / Space: mockup público independiente

- Añade `/plataforma_mockup` como HTML autocontenido, seis vistas interactivas, estado local y valores ficticios, sin BD, APIs, integraciones o pagos. Paleta oficial verde/dorado. Excepción de autenticación limitada a esa ruta exacta; CSP sin conexiones externas, noindex. No cambia el dashboard operativo ni sus estilos, métricas, workflows o datos. Pruebas de interfaz del HTML previo; build, publicación y acceso anónimo de la ruta pendientes de CI/verificación. Rollback: revertir este commit.

## 2026-12-10 — Open House diciembre: recepción por evento

- `/open-house` abre el evento 11 dic 11:00; `?event=nov` conserva la asistencia histórica de noviembre en solo lectura y enlaza el seguimiento dinámico de campaña. Dos registros por contacto en fechas distintas, no se mutan oportunidades de noviembre. Lista, filtro de asistencia, Kanban, recorrido y estadísticas por evento; menú QR agrupado, links GHL, conteo real y recurrencia por contacto verificado. PDF/ZIP parametrizados por fecha. Coordinadores José Lugo, Miguel y Aurora; estaciones sin cambios.
- RPC nuevas `milhano_oh_dec_*` SECURITY INVOKER service_role-only, sin modificar RPC de noviembre; revisión privada diciembre 11/12 06:00–16:00, consulta de contador cada 30s y respaldo cada 30min en pestaña visible. Check-in público de prueba 10/12 (no escribe asistencia/WhatsApp), real 11/12 07:00–15:30. Mismo QR /open-house/registro, /open-house/pasadia y /open-house/retroalimentacion. Staff/manual real desde 11/12 07:00. GHL merge verifica paginación completa, contact ID y pipeline; no elimina histórico, no inventa vínculos ambiguos. Miniform confirmado por tag se incorpora al evento; prueba conocida excluida de recepción. Alta manual guardada antes de GHL, claim idempotente, lookup exacto +52/+521/email, reutiliza o crea contacto, solo pipeline diciembre, Asistido directo o transición válida, DND/ambiguos quedan bloqueados o review. No añade tag de recordatorios a walk-ins ni solicita WhatsApp directo.
- Pasadía y Retro mantienen capacidad/calendarios/locks compartidos. Perfil admite ambas cohortes y muestra etiqueta de evento; nueva Pasadía vinculada por ID seleccionado guarda family_id nullable; antiguas no se reasignan, Retro conserva family_id. No cambia calendarios, horarios de visitas, n8n, Sofía ni flujos existentes. La atribución de conversiones posteriores conserva modelos actuales; conciliación de vínculos y deduplicación entre campañas sigue pendiente de KPI postevento.
- Seed verificado: 161 oportunidades, 157 contactos únicos GHL, 157 filas recepción diciembre, 21 registradas, 13 miniforms reales vinculados, 0 presentes. Noviembre permanece 176/92/30. Pruebas SQL: listas y permisos, preview check-in (rollback, no asistencia), alta manual local en rollback, perfil QR ambas cohortes y evidencia de que las 10 reservas anteriores de pasadía no fueron reasignadas. Prueba real GHL de Asistido, entrega WhatsApp, PDFs/QR en dispositivo y UI autenticada pendiente. No se hicieron escrituras GHL durante desarrollo.


## 2026-12-09 — Fix agenda Citas: carga de datos

- Se corrigió el alias SQL reservado `day` por `visit_day` en la unión de reservas QR de Pasadía/Retro; PostgreSQL reportaba error de sintaxis en producción. Las consultas auxiliares ahora se aíslan con `Promise.allSettled`: si falla un enriquecimiento, las citas principales se conservan y se muestra un aviso. Logs sanitizados por etapa/código, sin datos personales. Validación SQL de semana 7–13 dic: 24 citas en réplica, 24 vínculos canónicos, 21 contactos, 30 oportunidades; 4 reservas Pasadía y 3 Retro. No se modifican citas ni workflows.


## 2026-12-09 — Agenda operativa Citas

- Menú principal Citas y dropdown ST | Pasadías | Retro. Una ruta privada `/citas`, tabla compacta de 50 filas por página, semana local inicial, filtros fecha programada, status, calendario, orden y búsqueda; panel lateral, contactos y oportunidades con enlaces GHL por ID. La fecha/cita abre el detalle local y el ID se puede copiar. La ruta exacta al modal de cita GHL no se ha acreditado; se usa el acceso a citas del contacto y a Calendarios. No se inventa enlace directo al modal.
- Fuente de lectura: réplica `milhano_ghl_appointments` (sin excluir por falta de opportunity), más GHL directo por calendar_id oficial y rango, dividido en bloques de 31 días; consulta viva hasta 93 días y réplica histórica hasta 366. Identidad por ID QR exacto o candidato único teléfono/fecha/calendario (marcado para revisión), oportunidad canónica V22 y vínculos de hermanos distinguidos; contactos faltantes por búsqueda agrupada GHL. No se cambian vínculos por nombre ni modelos KPI. Google: no hay mapping de ID de evento verificado, por tanto no se infieren títulos/links externos.
- Escritura privada `POST /api/citas/status` same-origin, admin/advisor con sesión individual; viewer solo lectura, student_staff no tiene acceso. Claim durable por appointment_id en schema privado admissions_ops; GET previo valida ubicación, calendario, contacto, horario y status, PUT solo appointmentStatus + toNotify:false (sin solicitar automations), GET posterior verifica identidad, horario, título y status. Actualiza solo evidencia de status del mirror existente si no hay un dato más nuevo; conserva overrides KPI y manual EOD; si cita aún no existe en réplica, indica pendiente de ingesta. Auditoría registra actor, estado anterior/nuevo, outcome y tiempos. No reintentar escrituras ambiguas automáticamente. Cancelled/Invalid en ST requieren confirmación; Pasadía/Retro no permiten cancelación o reactivación desde aquí hasta conciliar cupos QR y replicación Google. No reagenda ni crea citas. No cambia workflows, Sofía ni n8n.
- Verificación de lectura del 7–13 dic: GHL 11 ST, 10 Pasadías, 6 Retro (27); réplica 24, tres estados discrepantes. Caso de Kary: un candidato QR por WhatsApp/fecha única, sin vínculo directo. RLS/audit sin permisos anon/authenticated. No se modificó una cita real para probar; prueba integral autenticada de cambio real, URLs y UI pendiente. 

## 2026-12-09 — Open House DIC 2026: altas desde miniform sin contacto previo

- El registro válido comprueba coincidencias exactas por WhatsApp (+52 y +521) y correo mediante API GHL v3 antes de crear un contacto. Si las búsquedas completas no encuentran coincidencias, crea contacto con origen `Open House DIC 2026 - Miniform externo`, oportunidad directa en Agendado y etiqueta `openhouse2_registrado`. Reutiliza contactos inequívocos por WhatsApp, no sobreescribe datos de otros contactos ni crea duplicados ante conflictos o resultados inciertos. Conserva etapas avanzadas y el histórico de atribución; no inventa Ad ID. No n8n adicional. Los cinco registros web sin contacto se conciliaron en GHL (contacto, oportunidad Agendado, etiqueta y nota verificados); entrega de WhatsApp no acreditada. No se alteran workflows, noviembre ni Sofía.

## 2026-12-08 — Navidad: reapertura hasta mediodía

- Se reabre la venta el martes 8 dic hasta las 12:00 hora de Mérida; compras previas e inventario intactos.

## 2026-12-05 — Open House DIC 2026: tag y tracking por anuncio

- Miniform añade `openhouse2_registrado` por API aditiva tras validar consentimiento y coincidencia única de WhatsApp. Verifica respuesta o consulta contacto; registra `tag_confirmed_at` por separado de `state`. No bloquea tag por duplicados de oportunidad o nota; conserva oportunidades existentes y marca revisión cuando corresponde. Dos workflows GHL operados externamente, sin n8n adicional.
- Campañas: nueva cohorte diciembre, reporte en vivo por Ad Set/Ad ID, contactos únicos y formularios vinculados, tag verificada, etapas de registro/asistencia, hitos posteriores verificables. Conserva pertenencia y atribución inequívoca; no deduce gasto ni CAPI. Datos iniciales: 15 oportunidades, 12 contactos, 15 atribuciones. Noviembre y sus rutas intactos. Migraciones SQL aditivas aplicadas; rollback por revert de aplicación, conservar datos.

## 2026-12-04 — Open House DIC 2026: corrección del aviso de privacidad

- Se retira el teléfono no confirmado y se conservan exclusivamente el WhatsApp 999 139 8942 y el correo administracion@milhanoschool.com.mx como contactos de administración, con enlaces directos. Redacción neutral sobre herramientas tecnológicas, sin afirmaciones geográficas sobre el procesamiento. Sin cambios en finalidades, consentimiento, backend, SQL o GHL. Corrección previa a producción; rollback mediante revert.

## 2026-12-04 — Open House DIC 2026: miniform externo

- Nuevo registro público branded y aviso de privacidad específico, consentimiento obligatorio en cliente/servidor, nombre tutor, correo, WhatsApp y grado de interés. Ruta independiente, no cambia check-in/agenda noviembre. Fragmento WhatsApp, fallback manual, móvil/iOS legacy, rate limit y registro privado único por teléfono.
- GHL: comprobación GET de pipeline y catálogo de campos (HTTP 200); usa exclusivamente OPENHOUSE DIC 2026 / Agendado, nota de datos y consentimiento y nombre de oportunidad con grado. No cambia datos globales ni otros pipelines, no crea contacto o cita, conserva etapas avanzadas, no reintentos ciegos. No n8n. SQL aditivo en supabase/migrations/20261204_openhouse_dec2026_miniform.sql. Vista admin de reconciliación.
- Validación pendiente: CI TypeScript/build, despliegue Vercel y prueba integral con contacto de prueba autorizado; confirmar identidad jurídica del responsable y aviso con administración. No afirmar mensajes entregados. Rollback: revertir código sin borrar recibos ni alterar oportunidades existentes.

## 2026-12-04 — Navidad: cierre de ventas al mediodía del lunes 7

- Cierre efectivo 7 dic 12:00 (mediodía, hora de Mérida). Apertura 4 dic 12:00 y demás parámetros sin cambios.

## 2026-12-03 — Navidad: cierre de ventas el lunes 7 de diciembre

- Último día de venta: lunes 7 dic, hasta las 23:59; cierre efectivo 8 dic 00:00 hora de Mérida. Apertura 4 dic 12:00, horarios del festival, inventario y máscara sin cambios.

## 2026-12-03 — Navidad: 110 boletos iniciales y apertura al mediodía

- Se bloquea la fila G (111–130) sin eliminar registros. El mapa se deriva del inventario activo y se amplía al habilitar una fila completa en Supabase, sin redeploy. La máscara excluye también los asientos bloqueados.
- Apertura pública 4 dic 12:00 Mérida; cierre 10 dic 23:59 sin cambios. Los horarios del festival permanecen 07:30 y 08:00.

## 2026-12-03 — Festival de Navidad: horario matutino

- Entrada de alumnos 07:30 e inicio 08:00 del 11 de diciembre; corregido en la plataforma, PDF y correo. Ventana de venta sin cambios (4 dic 18:00 a 10 dic 23:59, Mérida).

## 2026-12-03 — Festival de Navidad 2026

- Evento independiente `navidad-2026`, 130 lugares vendibles y 10 reservados (filas A–G). Padrón de 67 familias y 81 alumnos activos; Halloween intacto. Venta 4 dic 18:00 a 10 dic 23:59 Mérida. Acceso anticipado solo administración, máscara del servidor hasta apertura y consulta de disponibilidad cada 3 s.
- Tema navideño, fechas en pantalla/PDF/email, PaymentIntents con slug real, webhook compatible con ambos eventos y ambos ambientes. Pruebas transaccionales DB: autorización, reserva, cálculo de orden, conflicto y cierre, revertidas sin cobro.

## 2026-12-03 — Reinscripción: texto final simplificado

- Se retira la última frase del aviso de la encuesta a solicitud de la escuela. Se conservan la finalidad, el seguimiento por WhatsApp y la aclaración sobre contratos, pagos y bajas. Sin cambios en permisos, autenticación ni datos. Rollback: revertir el cambio de texto.

## 2026-12-03 — Reinscripción: formato del código familiar

- La pantalla pública explica el formato MH-XXXXX-XXXXX, los dos bloques alfanuméricos y la necesidad de incluir ambos guiones. Ejemplo ficticio en el campo. Sin cambios en autenticación, padrón, datos ni dashboard. Rollback: revertir este cambio de texto.

## 2026-12-02 — Encuestas dentro de Alumnos y exportaciones

- Navegación: Alumnos → Encuestas → Encuesta de reinscripción anticipada. La ruta anterior /reinscripciones redirige conservando el filtro. Sin consulta en el catálogo ni prefetch. Exportación CSV UTF-8 con BOM y XLSX OpenXML real, una fila por familia del filtro vigente; no incluye códigos de acceso. Descargas server-only con rol admin/viewer y permiso Alumnos; CSV protege contra fórmulas y XLSX utiliza texto explícito. Sin nuevas dependencias, cambios SQL ni alteración de las respuestas. Rollback: revertir frontend.

## 2026-12-02 — Encuesta familiar de reinscripción

- Reinscripciones 2027–2028: /reinscripcion (público, código familiar Halloween), /api/reinscripcion/familia (sesión HttpOnly, rate limit, server-only), /alumnos/encuestas/reinscripcion-anticipada (roles admin/viewer y acceso Alumnos). 67 familias, 81 alumnos, una respuesta vigente por familia con historial. Esquema privado reenrollment_family y RPC milhano_reenroll_family_v1 solo service_role. Padrón privado, no datos personales en GitHub. Sin cron, n8n, GHL, Cometa API ni firma electrónica. Menú sin prefetch para esta ruta. El interruptor settings.enabled permite cierre inmediato; rollback frontend por revert. No contar intención como pago. Prueba inicial de interfaz a cargo del usuario; pruebas SQL transaccionales de login, decisiones, reconocimiento y deduplicación aprobadas.
- Verificado: 67 familias, 53 alumnos con fidelidad, 43 familias con al menos un alumno en fidelidad; coincidencia exacta de nombres/tutores con Excel. No se modifican datos de ticketing ni scorecards. Falta comprobación HTTP de interfaz y aviso de privacidad oficial.

## 2026-12-02 — Navegación agrupada, Billing Center y campañas (propuesta en PR)

- AppNav: Resumen, Campañas, Operación (WhatsApp, Llamadas, Agentes, Sofía), Administración (Reconciliación, Logs, Sistema), Alumnos, Open House y Billing Center (solo admin con autenticación individual). EOD, Dirección y Legacy se ocultan sin eliminar rutas; Legacy conserva el switcher de Resumen. No cambia autorización de rutas existentes.
- Billing Center: catálogo por empresa, mes y acceso a portal/búsqueda de correo; solo lectura, no confirma facturas ni altera cashflow. Los conceptos financieros y enlaces de cuenta se cargan privadamente en Supabase, nunca en el repo público. Milhano se deja sin catálogo. Los enlaces iniciales necesitan validar cuenta. Sin credenciales.
- Campañas: registro explícito por pipeline ID, cohortes conservadas por opportunity ID, historial real y citas canónicas después de primera evidencia conocida. Los duplicados por contacto son candidatos, no atribuciones. Open House distingue familias registradas y walk-ins. Cobertura de campañas histórica incompleta; no confundir un cero de evidencia con cero conversiones. No se modifica GHL, Sofía, n8n ni métricas oficiales.
- Ruta /pipeline conservada y lectura paginada determinista en vez de tope fijo antes del filtro; export comparte el mismo ajuste. Diagnóstico: 2,419 filas en vista vigente; el tope anterior podía excluir fechas recientes, no es prueba única de la causa de 0.
- SQL aditivo: 20261202100000_milhano_billing_campaign_registry.sql, RLS habilitado, acceso service_role y función SECURITY INVOKER. No cambios a objetos existentes. Seed privado separado. Registro persistente y enlaces explícitos requieren sincronización futura para otros eventos.
- Pruebas obligatorias: TypeScript/build de PR, permisos anon/auth, conteos Open House, UI admin y no-admin, móvil, acceso Legacy, rutas ocultas y no regresión de Resumen/Agentes/Open House. No desplegar a producción si no están verificadas las comprobaciones. Rollback: revertir commit de frontend y mantener tablas privadas sin consumidores; no borrar registros ni tocar CRM.

## 2026-12-01 — Pasadía: regla definitiva 06:45 y visitas simultáneas

- Administración confirma que el reminder usa la hora de cita: todas las nuevas Pasadías GHL deben ser 06:45–07:15; Google Calendar conserva 07:00–14:00 FREE. La visita escolar admite empalmes. Se vuelve al horario del claim SQL, se conserva el host explícito y se activa ignoreFreeSlotValidation/ignoreDateRange solo en Pasadía (cupo y fechas autorizadas siguen en SQL). Retro no cambia.
- Conciliación admite citas 07:00–07:30 ya existentes para no duplicarlas; no modifica sus horarios automáticamente. Verificar GHL en revisión sin cita propia ni ambigua habilita nuevo intento individual, nunca crea durante verificación. Revisión ambigua permanece bloqueada. No altas ni reminders durante deploy. Pendiente prueba real de dos hermanos simultáneos; CI en PR.

## 2026-12-01 — Pasadía: horario CRM 07:00–07:30

- Administración aclara que el calendario GHL comienza a las 07:00. Las 06:45 son la hora de llegada al campus, no el inicio de una nueva cita GHL. Backend traduce fecha local de la reserva al slot 07:00–07:30; validación de respuesta exige ese horario. Las citas históricas de 06:45–07:15 se reconocen solo al verificar/conciliar con identidad exacta o vínculo explícito; no se modifican ni se crean copias. Sin cambios de SQL, QR, retro, n8n ni calendario de GHL. La disponibilidad real del host puede variar; se conserva política de cupos SQL para pasadías simultáneas ya aprobada. Prueba real pendiente.

## 2026-12-01 — Pasadía: responsable explícito y diagnóstico HTTP 422

- Incidencia: primer envío de Nicolás rechazado con HTTP 422; reserva local intacta y GET de GHL confirma que no hay cita para su contacto. El cuerpo anterior del error no se conservó, por lo que no se puede afirmar la causa exacta. GET del calendario oficial confirmó round_robin con un único host seleccionado y 06:45 fuera de free-slots; el alta manual existente usa ese host y 06:45–07:15.
- Ajuste: leer configuración real antes del POST Pasadía, validar único responsable seleccionado, enviar assignedUserId y offset explícito de Mérida. Preservar cupos locales, ignoreFreeSlotValidation solo para Pasadía, toNotify y deduplicación; no cambiar calendarios, retroalimentaciones, SQL, n8n ni Sofía. Errores HTTP incluyen operación, campos/categorías reconocidos y trace ID validado; no se registra cuerpo completo ni datos de contacto.
- Pruebas: GET de calendario/cupos/citas y revisión de payload; CI y prueba real individual pendientes. Rollback: revertir commit. No altas durante el despliegue.

## 2026-12-01 — Open House: agendas QR con sincronización GHL manual/automática

- Añade RPC claim/finish, estados/ID de GHL, verificación, vínculo manual y alta automática Pasadía; Retro conserva disponibilidad real y activa notificaciones/workflows en nuevas altas. Agendas privadas con acciones admin por fila y enlaces cruzados. Mantiene QR, horario, cupos y dedupe, sin cambios de métricas/Sofía/n8n. Las citas existentes se concilian, no se recrean. No backfill. Prueba estática y CI pendientes; migración aditiva antes del despliegue. Rollback: revertir app; conservar columnas e IDs y revisar citas ya creadas, no borrarlas.

## 2026-11-30 — V2: visibilidad explícita de contactos sin opportunity

- **Necesidad:** evitar que los registros sin oportunidad parezcan leads normales o que una columna Pipeline vacía obligue a investigar por qué faltan datos.
- **UI:** en `/v2/leads`, cualquier fila que llegue sin `ghl_opportunity_id` muestra en **Pipeline** el texto exacto **«No tiene oportunidad»**. En **Contacto** muestra el nombre si existe y siempre el **ID de contacto GHL** cuando está disponible; si no hay nombre pero sí ID, se etiqueta «Contacto GHL»; si no existe ninguno, «Contacto no identificado».
- **Contexto:** el aviso sobre citas sin oportunidad se muestra para cualquier scorecard cuyo desglose las incluya, no solo School Tour Scheduled. La oportunidad no se inventa ni se enlaza a una ruta inexistente; se mantiene appointment_id y toda la información histórica recibida.
- **Cambio acotado:** solo `app/v2/leads/page.tsx`, documentación README/AGENTS/CHANGELOG. No cambios a SQL, KPIs, Closed, GHL, n8n, Sofía, EOD o Agentes.
- **Observación de calidad a 30 nov:** `vw_milhano_appointment_events_v22` contiene 4 School Tours y 1 Pasadía sin `metric_opportunity_id`; algunos siguen fuera de los desgloses heredados porque el SQL del KPI exige oportunidad. Esa discrepancia es **de alcance distinto** y no se recontabiliza aquí.
- **Pruebas:** CI TypeScript + build y Vercel Preview/producción por confirmar al momento del PR; inspección de row orphan y fila con opportunity; rollback por revert de frontend.

## 2026-11-30 — V2: Closed excluye stage_entry inicial y muestra solo movimientos reales

- **Incidencia:** para el 23–27 de noviembre Closed mostraba 1 aun sin un cierre real de etapa.
- **Causa:** entrada inicial a Closed/Enrolled (`stage_entry`) de la opportunity Open House de Saraí Guerra (`WhiYX0qIEnIPAQvfyzSe`, 27 nov, `status=open`) se contaba como cierre. No hubo `stage_change` de origen a destino. No se tocó ni borró esa oportunidad.
- **Cambio:** función `milhano_get_verified_closed_events_v1` de solo lectura en Supabase, migración `supabase/migrations/20261130_milhano_verified_closed_events_v1.sql`; permisos service_role-only. `lib/admissions-v2.ts` calcula **Closed de V2 General y Closer Auto y su drilldown** desde la misma RPC. `app/page.tsx` y `app/v2/leads/page.tsx` explican el criterio en las ayudas.
- **Muestra SQL:** 23–27 nov antes 1 → ahora 0; noviembre 5 → 2; septiembre 6 → 4; octubre 1 → 1; 18.7 ms de consulta noviembre. Se excluyen `stage_entry` y movimientos inferidos; se mantiene 1 fila por oportunidad y periodo.
- **Límite semántico:** una transición real a Closed/Enrolled no equivale a inscripción oficialmente verificada; los 2 movimientos del 9 nov aún aparecen `status=open` en GHL.
- **Fuera de alcance:** no alterar SQL base de V2/Agentes, Manual EOD, otras KPIs, stage records, oportunidades, n8n o Sofía.
- **Verificaciones:** SQL confirmado (23–27 nov=0, nov completo=2, septiembre=4, octubre=1), permisos verificados, TypeScript y build Next.js del PR aprobados, Vercel Preview y despliegue de producción exitosos. Merge: PR #13, commit `1183405c8faa8e6460fe9689d41fa9bf5fceef89`. UI autenticada pendiente de smoke test. Rollback: revertir frontend; RPC nueva es aditiva y puede quedar sin uso.

## 2026-11-30 — V2: School Tour Scheduled muestra citas sin opportunity vinculada

- **Incidencia:** del 23 al 27 de noviembre V2 mostraba 8 School Tours Scheduled, pero el drilldown solo 7.
- **Causa comprobada:** la scorecard SQL cuenta `appointment_id` del calendario oficial según `scheduled_date` y excluye canceladas; el drilldown `milhano_get_v2_closer_metric_events` hace INNER JOIN a oportunidades y omite citas `attribution_mode=unmatched`.
- **Cita afectada:** `AzU3jwuOaMVQBs34Jb5n` (24 nov 2026 07:30 Mérida, `noshow`), contacto GHL `7hxADm4mX0zx2Acu8Rqo`, sin oportunidad ni nombre sincronizado. Creada por `booking_widget`; **no hay prueba de que sea test**, por lo que NO se eliminó.
- **Solución mínima:** `lib/admissions-v2.ts` complementa solamente el desglose `school_tours_scheduled` con citas sin `metric_opportunity_id` desde la vista canónica `vw_milhano_appointment_events_v22` usando idéntico calendario, intervalo y exclusión de canceladas. `app/v2/leads/page.tsx` muestra la fila como «Cita sin opportunity vinculada» con GHL contact ID y sin enlaces inválidos.
- **Sin tocar:** KPI y RPC oficiales, pasadías, retroalimentación, Agentes, manual EOD, Sofía, n8n, citas originales y estados GHL.
- **Baseline SQL:** KPI=8, RPC antiguo=7, citas sin opportunity=1; después de la corrección, el desglose debe tener 8 filas, 8 appointment_id distintos.
- **Pruebas:** verificación de SQL; TypeScript/Next build y Vercel Preview en PR; smoke test autenticado pendiente. Rollback: revertir parche frontend, no hay migración SQL ni datos a restaurar.

## 2026-11-27 — Open House: confirmación de asistencia sin enlace anticipado de pasadía

- Solo se retira el enlace Agendar pasadía de la vista de agradecimiento en `app/open-house/registro/route.ts`; el QR de cierre sigue siendo la vía de agendado. Prueba estática: una eliminación exacta, script idéntico. Sin cambios en SQL, APIs, métricas, datos, QR, calendarios, GHL, n8n o Sofía. CI/preview pendientes al crear PR. Rollback: revertir este commit.

## 2026-11-27 — Retroalimentación: horario real GHL

- Selector de día y hora, lectura directa de calendario oficial y creación por acción explícita de usuario; no n8n. RPC claim/finish con idempotencia, bloqueo de intervalos, estados de sincronización y GHL ID. Rechazo libera, incertidumbre requiere revisión. Contactos existentes solamente, sin cambios de owner/pipeline, notificaciones automáticas desactivadas. Migración aplicada; lectura API verificada, escritura real pendiente. Rollback: revertir interfaz/API sin borrar citas o estados; revisar reservas inciertas manualmente.

## 2026-11-27 — Open House: nombre alternativo, asistentes reales y descarga de recorrido

- Búsqueda exacta por nombre alternativo a teléfono, total real de asistentes 1–100 en QR y edición staff; conteo independiente del desglose y sin doble conteo. SQL aplicado, fixtures de nombre correcto/incorrecto, total 10, rechazo 0, duplicado no sobrescribe y corrección staff revertidos. QR existente y ventana intactos.
- Descarga ZIP de cuatro PDF nombrados por turno, con horarios y familias por coordinación; pdf-lib existente, ZIP sin dependencias, sin consultas nuevas. Rotación intacta. CI y prueba visual pendientes. Rollback: revertir frontend y restaurar RPC anterior si necesario, conservar columna y asistencias. Sin GHL/n8n adicionales.

## 2026-11-27 — Open House: confirmación por WhatsApp y retroalimentación

- Simplifica QR a teléfono exacto, nombre completo visible, correo oculto. Una coincidencia seleccionada automáticamente. Pasadía misma presentación, correo real server-only; revoca RPC anterior de datos completos. Mantiene timeframe, dedupe, rate limits y GHL Asistido existentes. Migración aplicada y prueba rollback teléfono correcto/incorrecto, nombre completo, sin correo crudo.
- Nueva agenda retroalimentación separada: ES5, mismas restricciones de fecha/grado, pasadía previa declarada o futura verificada en reservas locales, fecha estrictamente posterior, revalidación/lock/idempotencia, agenda privada y QR. SQL aplicado, pruebas de fechas, misma fecha rechazada incluso modo previa, vínculo a pasadía, retry y autorización aprobadas. Sin horarios ni cupos retro especificados; fecha registrada y hora por confirmar. GHL/n8n sin cambios. Riesgo: teléfono conocido permite check-in/nombre; usuario autorizó simplificación. Rollback: revertir frontend y restaurar RPC previa si necesario, preservar reservas/asistencias. CI y prueba física pendientes.

## 2026-11-26 — Pasadía: selección por WhatsApp y validación final de cupos

- Coincidencias por 10 dígitos sin nombre adicional; única autoselección, múltiples radio, datos enmascarados sin sesión, uso real server-side al reservar; edición manual. RPC service-only nueva y pruebas SQL de match, no divulgación, teléfono incorrecto, guardado, idempotencia y cupo lleno revertidas. Se elimina botón Actualizar cupos; recarga al rechazo de cupo/fecha y aviso, reintento visible solo si consulta inicial falla. Sin cambios a cupos, GHL, Sofía, n8n. Operador confirmó calendario iOS 12.5.7 previo; retest UI pendiente. Rollback frontend; conservar reservas y RPC.

## 2026-11-26 — Pasadía: WhatsApp inmediatamente después del calendario

- Reordena campos y añade selección visible de familia verificada, botón Buscar familia y autollenado de tutor/correo. Conserva privacidad y captura manual. Sin SQL adicional ni n8n. PR anterior estaba en preview; fusionar a producción tras CI. iOS 12.5.7 requiere validación física.

## 2026-11-26 — Open House: autofill verificado y formularios compatibles con Safari antiguo

- Prueba de scripts reales con DOM/XHR simulados aprobada: autollenado, calendario diciembre/enero, cupo lleno, UUID de servidor, confirmación de reserva y QR preview. Ajuste para no duplicar consulta al perder foco del teléfono.
- HTML autónomo y JS ES5/XHR en las dos rutas públicas, calendario HTML table, tamaño de inputs móvil 16px, UUID server-side, sin dependencia de React, AbortController, Intl ni crypto.randomUUID cliente. Mantiene endpoints y QR. Recuperación por WhatsApp tras ingreso verificado mediante cookie firmada; fallback nombre exacto+teléfono de familia presente; manual siempre posible. Pruebas SQL aprobadas y revertidas: teléfono solo denegado, sesión correcta, teléfono incorrecto, nombre correcto/incorrecto. Migración aplicada. CI y prueba de dispositivos físicos pendientes. No n8n/GHL adicionales. Rollback: revertir frontend; conservar datos y RPC privada.

## 2026-11-26 — Open House: detector ligero validado en lugar de Broadcast

- Prueba DB Broadcast falló porque realtime.messages no tenía partición para la fecha (23514). Sin cambiar configuración global: retirado acceso/policy exclusiva OH y sustituido trigger por contador privado por transacción. Pruebas del contador con 4 cambios (incremento 1), autorización maestros y rechazo desconocido aprobadas, rollback fixtures. RPC service-only. GET staff?revision=1 cada 30 s visible solo en ventana del evento, lista completa por cambio/guardado y respaldo cada 30 min. Sin execs n8n ni cambios en GHL/Sofía. CI y prueba UI pendientes.

## 2026-11-26 — Open House: cambios reactivos e impresión por coordinación

- Botón Actualizar separado a la derecha, indicador de conexión. Realtime privado solo el viernes 06:00–16:00; cambios de familias/outbox agrupados por transacción, sin PII; debounce y pausa en pestañas ocultas/edición, respaldo de 30 min y manual fuera de ventana. Permisos restringidos a admin/staff activo, sin exponer schema openhouse. Migración aplicada; pruebas SQL de permisos para maestros, usuario desconocido y anónimo. Prueba de entrega WebSocket real pendiente en ventana del evento; CI pendiente.
- Recorrido conserva rondas y separación; vista general permanente e impresión individual por José Lugo, Miguel y Aurora con roster propio. No cambia fechas, pasadías, GHL, Sofía ni n8n. Rollback: revertir frontend y retirar exclusivamente triggers/policy/helper de señal OH; conservar datos.

## 2026-11-26 — Open House: pasadías, recorrido y stage Asistido

- Agenda pública y staff, 11 grados y cupos 2/1, reglas de fecha, idempotencia, privacidad, cancelación/bloqueo admin, QR independiente. GHL calendar leído 26/11 sin citas de dic/ene; reserva local, no inserción GHL, sin polling. SQL aplicado y fixtures: restricciones primaria/sec/prepa, enero, capacidad 1 y 2, retry idempotente, cancelación libera, bloqueo, acceso no autorizado; revertidos, cero reservas reales iniciales.
- Recorrido: rotación sin cruces, 8–10 minutos, transición ajustable, estación 7 conjunta sin duración fija; lista por coordinador e impresión/PDF. No consultas nuevas.
- Stage Asistido: reemplaza webhook por backend HTTPS PUT y RPC outbox service-only; solo pipeline OH, early stages, verify identity, DND y duplicados, test exacto previo al evento, retry manual admin. No movimiento real durante desarrollo; permiso de escritura y workflow por verificar con TEST. No cambios a Sofía, otros pipelines, n8n ni permisos pg_net.
- CI inicial detectó TS18048 en el guard de oportunidad GHL; corregido con type predicate explícito, sin alterar lógica. Revalidación pendiente.
- Archivos: app/open-house/pasadia y pasadias, app/api/open-house/pasadia y pasadias, lib/open-house-trial*, lib/open-house-rotation.ts, componentes booking/admin/rotation, dashboard, proxy, lib/open-house-ghl.ts, API staff y dos migraciones. CI/preview y UI autenticada pendientes. Rollback: revertir frontend; preservar reservas/outbox, no borrar información.

## 2026-11-26 — Open House: verificación pública previa al evento

- SQL aditivo aplicado en producción: permite lookup y validación QR el 26/11, pero no guarda asistencia ni activa WhatsApp; el 27/11 conserva ventana real 07:00–15:30 Mérida. Verificado con un registro de cada uno de los cinco bloques y transacción revertida. Mantiene RPC service-only y privacidad.
- Actualización puntual GHL → Supabase: 159 oportunidades, 158 contactos únicos, 87 con reserva, 91 citas, sin conflictos manuales; oportunidad TEST en Agendado vinculada por ID exacto (existe otra oportunidad de prueba). No modificar GHL ni n8n. El futuro cambio a Asistido requiere implementación/permiso de escritura y validación de oportunidad única.
- Sin modificación de URL o QR. Rollback: restaurar guard de fecha previo si necesario; la excepción vence automáticamente.

## 2026-11-25 — Open House: reducción de consultas y egress

- Sustituye polling 5 s por actualización manual, con aviso persistente, última actualización y estado de cambios guardados. Guardar no consulta de nuevo la lista completa. Sync GHL sigue siendo manual y recarga por solicitud del operador.
- Solo el 27/11/2026, 06:00–16:00 Mérida (fin exclusivo), ticks de 30 min en pestaña visible, sin superposición, sin recuperar ticks perdidos, y apagado definitivo a las 16:00. Hasta 20 consultas automáticas por dispositivo. Verificados 8 casos de calendario y los 20 ticks; CI/preview de esta revisión pendientes.
- Archivos: components/open-house-dashboard.tsx, lib/open-house-refresh.ts, README.md, docs/ARCHITECTURE.md, CHANGELOG.md. Sin cambios SQL, n8n, GHL ni otros módulos. Rollback: revertir commit de frontend.

## 2026-11-25 — Open House: check-in, lista y Kanban (rama de revisión)

- Validación SQL: 149 contactos, 82 reservas únicas y 86 citas; fixture 6 familias 2/2/2, corrección, cambio de bloque, duplicados, QR con reloj de prueba aislado, merge preservando asistencia y claim de bienvenida. Fixtures revertidos; cero asistencias/auditorías/outbox de prueba. RPCs sin EXECUTE anon/authenticated. CI y prueba UI real todavía pendientes.
- QR PNG descargable desde el dashboard; usar URL de producción definitiva.
- Nuevo módulo /open-house y /open-house/registro; registro público limitado a evento, coincidencias enmascaradas y verificación adicional, staff autorizado, lista, búsqueda, edición, walk-ins, estadísticas, distribución por bloque y polling 5 s.
- Migración aditiva: schema openhouse, RPC service-only, importación desde snapshots privados, lock transaccional, auditoría y outbox. No modificar CRM, V2, Sofía, n8n, After School ni pg_net. After School queda accesible por ruta, oculto del menú.
- Integración: botón admin de sync directo GHL (Vault o env privada), actualización transaccional; bienvenida opcional por webhook GHL dedicado, claim atómico y estado submitted/review, sin envíos reales todavía. Decisiones pendientes: configurar y probar el workflow de bienvenida, revisar cuentas de operadores, prueba autenticada y del QR en preview, CI y prueba integral. Sin envíos reales. No afirmar despliegue hasta verificar.
- Rollback: revertir PR; conservar datos de asistencia/auditoría y desactivar acceso a nuevas rutas, no borrar tablas con datos.

## 2026-11-23 — V2/Agentes: separación completa de calendarios Pasadía y Retroalimentación

**Estado final:** PR #3 fusionado a `main` (squash commit `36a40346dc118e85cffe902c8d2b459abe6de1ce`); migración aditiva SQL aplicada. CI del PR validó TypeScript y build Next.js; Vercel Preview y despliegue de producción del commit fueron satisfactorios. Comprobación manual de interfaz autenticada pendiente.

- **Objetivo:** eliminar citas de Retroalimentación de **todas** las scorecards de Pasadía y ofrecer **Retroalimentación Booked, Scheduled y Attended**, con sus desgloses clicables.
- **Calendarios:** Pasadía `a0bvCaXgCdVwSrgPELza`, Retroalimentación `Vkw8NTh2ag1QyEzu962b`, clasificados exclusivamente por `calendar_id`. No modificar ni reclasificar citas históricas en GHL.
- **Modelo:** nueva función `milhano_get_calendar_appointment_rows_v1` SECURITY INVOKER y service_role-only. Reusa `vw_milhano_appointment_events_v22` con overrides y vinculación de hermanos; recupera citas del periodo por `booked_date`, `scheduled_date` o agenda de hoy. Frontend comparte una única normalización para General, Closer, Agentes, drilldowns y agenda de hoy.
- **UI:** V2 General y Closer Auto y sección de citas de Agentes con seis scorecards. `/v2/leads` presenta `Agendada el`, `Programada para` y el criterio temporal explícito para cada calendario. `Pasadías Hoy` deja de mezclar Retroalimentación y aparece `Retroalimentación Hoy`.
- **Sin cambios:** modelo original de oportunidades, stage timings, RPCs SQL de V2/Agentes, Manual EOD, pipelines GHL, n8n, ElevenLabs, Sofía y pagos.
- **Fixture SQL del 1 al 23 de noviembre 2026:** Pasadía `6/6/2`; Retroalimentación `4/4/2` (Booked/Scheduled/Attended). 32 citas totales entre los dos calendarios, 32 appointment_id únicos; lectura SQL noviembre ≈130 ms. Permisos EXECUTE anon=false, authenticated=false, service_role=true.
- **Archivos:** `lib/admissions-calendar-metrics.ts`, `lib/admissions-v2.ts`, `lib/agent-analytics.ts`, `app/page.tsx`, `app/v2/leads/page.tsx`, `components/admissions-v2-cascade.tsx`, `components/agent-conversion-funnel.tsx`, migración SQL, README.md, AGENTS.md, docs/ARCHITECTURE.md y CHANGELOG.md.
- **Verificación automática:** TypeScript y build Next.js aprobados en PR; Vercel Preview y despliegue de `main` exitosos. **Verificación SQL:** conteos por calendario en sep/oct/nov coinciden con el total combinado anterior de Booked; los seis drilldowns filtran los mismos registros que sus scorecards. **Pendiente:** comprobación visual autenticada de los seis enlaces. 
- **Rollback:** revertir frontend y los documentos en GitHub. El RPC nuevo es aditivo sin efectos de escritura y puede permanecer sin usarse hasta eliminación controlada.

## 2026-11-23 — V2: Pasadía Scheduled + documentación de arquitectura

**Estado:** PR #2 fusionado a main el 2026-11-23 (squash commit 3ca6cd74e8ca6304ae410a2093795c61d548eae8); migración SQL aditiva ya aplicada a Supabase. GitHub Actions validó TypeScript y build, y Vercel Preview reportó éxito. La verificación final de la UI autenticada es independiente del build y sigue pendiente.

- **Objetivo:** distinguir Pasadía Booked (fecha de registro) de Pasadía Scheduled (fecha de visita) y mantener Pasadía Attended sin cambios.
- **UI:** añadir scorecard «Pasadía Scheduled» solo a la cascada automática de Closer, inmediatamente después de Booked. Drilldown por appointment_id y fechas Agendada el / Programada para, con explicación del criterio del periodo. V2 General, Manual EOD y Agentes mantienen conteos y contratos.
- **Fuentes:** función nueva public.milhano_get_trial_days_scheduled_v1(date,date,text); cuenta solo calendar_id=a0bvCaXgCdVwSrgPELza, canonical_type=trial_day y scheduled_date local en rango, excluyendo cancelled/canceled. Permisos EXECUTE solo service_role. Modelo basado en vw_milhano_appointment_events_v22.
- **Sin tocar:** milhano_get_admissions_v2_payload (RPC SQL), milhano_get_v2_closer_metric_events, Agentes, EOD, GHL, workflows n8n y ElevenLabs.
- **Advertencia / decisión explícita:** la vista original etiqueta calendario Retroalimentación como trial_day. Booked y Attended históricos incluyen también Retroalimentación; Scheduled se limita al calendario real Pasadía. Pendiente de análisis y eventual reconciliación como cambio separado.
- **Prueba SQL 01–23 nov 2026:** Booked legado=10; Scheduled nuevo=6 citas únicas sin fechas nulas; Attended legado=3. Para Scheduled: septiembre=11, octubre=8, noviembre 01–23=6; Setter scope=0. EXPLAIN ANALYZE nov 01–23 ≈77 ms (solo consulta BD). Roles anon/auth: EXECUTE false, service_role true.
- **CI añadido:** .github/workflows/dashboard-ci.yml ejecutará npm install --package-lock=false, TypeScript y producción Next.js para PRs con cambios app/components/lib y pushes a main. Mantiene controles independientes de workflows de Sofía.
- **Incidencia CI heredada:** npm ci falló porque package-lock.json no contiene dependencias ya declaradas en package.json (pdf-lib/postgres/qrcode, etc.). Se cambió el check al instalador ya usado por Sofía: npm install --no-audit --no-fund --package-lock=false. Conciliar el lockfile después en un PR independiente.
- **Pruebas verificadas:** TypeScript y Next.js build del PR aprobados, Vercel Preview éxito, conteos SQL y permisos confirmados. **Pendiente:** smoke test de UI autenticada y contraste final de métricas tras despliegue.
- **Rollback:** revertir commit/PR frontend. La función nueva es aditiva y puede quedar sin uso; su eliminación debe planearse separadamente, verificando dependencias.

**Archivos:** README.md, AGENTS.md, CHANGELOG.md, docs/ARCHITECTURE.md, lib/admissions-v2.ts, app/page.tsx, app/v2/leads/page.tsx, components/admissions-v2-cascade.tsx, supabase/migrations/20261123_milhano_trial_days_scheduled_v1.sql, .github/workflows/dashboard-ci.yml.

## 2026-11-11 — Checkpoint de código previo (referencia, no reconstrucción exhaustiva)

- HEAD de main verificado antes del cambio: f6b0e12c5a0b379d8416e7af1bfe257db16d092f.
- V2 Summary, Agentes, V3 Análisis, EOD, Sofía, Alumnos, After School y Boletos coexistían en un único proyecto Next.js.
- El código SQL y las migraciones vigentes se deben consultar en Supabase; el historial original puede leerse en docs/MILHANO_PROJECT_NOTES.md. Este checkpoint **no** afirma haber auditado ni documentado todos los commits históricos.

## Plantilla para toda nueva entrada

### YYYY-MM-DD — Nombre del cambio
- Estado: rama/PR, DB aplicada o pendiente, deployment verificado o pendiente.
- Motivo y alcance: qué se solicita, qué se protege.
- Código: rutas y archivos concretos.
- BD/integraciones: RPC/tablas/migración/workflows, permisos y efectos.
- Métricas: fuentes, definiciones, IDs, periodo y casos límite.
- Pruebas: SQL, recuento vs drilldown, TypeScript, build, regresión, despliegue.
- Riesgos, pendientes, rollback y responsable.
