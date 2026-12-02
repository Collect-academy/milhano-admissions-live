# Reinscripciones 2027–2028 — validaciones

Decisiones del 2 de diciembre de 2026. Unidad: familia, no alumno. 67 códigos de Halloween, 81 activos y 53 alumnos con fidelidad, distribuidos en 43 familias. No datos privados en este archivo.

| ID | Estado | Evidencia |
|---|---|---|
| P01 | Cerrado | Padrón actualizado y 2 bajas excluidas. |
| P02 | Cerrado | Nombres de alumnos y tutores coinciden exactamente con Excel; no depende de GHL. |
| P03 | Cerrado | Clasificación por alumno y texto exacto de reconocimiento definido por Dirección; aplica a familia si algún alumno tiene fidelidad. |
| P04 | Cerrado | Firmar ambos contratos presencialmente antes del 15 dic 2026 y antes del pago; pagar hasta 31 ene 2027. |
| P05 | Cerrado | Descuento 50%, posterior decreciente sin cifras adicionales. |
| P06 | Fuera de alcance | Sin integración administrativa con Cometa. Trámite presencial en Dirección. |
| P07 | Cerrado | Sin firma electrónica ni links de firma. |
| P08 | Técnico implementado | Código familiar, nombre de quien responde, sesión 30 min, cookie HttpOnly, limitación de intentos, RPC service_role. Aviso de finalidad en UI; aviso de privacidad oficial y retención no aportados, no se declara validación legal. |
| P09 | Técnico implementado | Vista aislada admin/viewer, sin prefetch, consultas solo al acceder, RLS y permisos SQL verificados. Build y regresión de navegador a verificar. |
| P10 | Cerrado | Todas las familias activas son elegibles; una decisión por familia. |
| P11 | Cerrado | Encuesta y seguimiento humano por WhatsApp. |
| P12 | Prueba SQL aprobada | Login, las cuatro decisiones, reconocimiento de fidelidad y deduplicación aprobados en transacción revertida. Primer registro real por usuario, sin registro test persistente. |
| P13 | Cerrado | Código Halloween reutilizado; no se cambia Ticketing. |

Interruptor: reenrollment_family.settings.enabled. No activar sin build válido. La ruta administrativa no queda pública. La autorización de prueba real por el usuario no equivale a aprobación legal del aviso de privacidad. No disparar GHL, n8n, Cometa, WhatsApp ni bajas automáticamente.


### Encuestas — 2026-12-02

Alumnos → Encuestas (`/alumnos/encuestas`) → Encuesta de reinscripción anticipada (`/alumnos/encuestas/reinscripcion-anticipada`). Exportación CSV/XLSX desde `/api/alumnos/encuestas/reinscripcion-anticipada/export?format=csv|xlsx&status=all|early|later|no|unsure|unanswered`. Requiere rol admin/viewer y acceso al módulo Alumnos. Sin códigos familiares, sin cron, sin consulta del catálogo. El formulario público `/reinscripcion` no cambia.
