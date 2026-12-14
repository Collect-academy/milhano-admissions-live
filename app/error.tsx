"use client";

import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="error-page">
      <div className="error-card">
        <p className="eyebrow">Milhano Dashboard</p>
        <h1>No se pudo cargar esta sección</h1>
        <p>La lectura falló. No se han sustituido los datos por ceros. Intenta de nuevo o abre otra sección.</p>
        {error.digest && <p>Referencia de diagnóstico: <code>{error.digest}</code></p>}
        <button type="button" onClick={reset}>Reintentar</button>
        <p><Link href="/" prefetch={false}>Resumen</Link> · <Link href="/sistema" prefetch={false}>Salud del sistema</Link></p>
      </div>
    </main>
  );
}
