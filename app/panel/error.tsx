"use client";

import Link from "next/link";

export default function PanelError({ retry }: { retry: () => void }) {
  return (
    <section className="panel stack" role="alert">
      <h1>No se pudo cargar esta sección</h1>
      <p className="muted">Revisa la conexión y vuelve a intentarlo.</p>
      <div className="row-actions">
        <button type="button" className="button primary" onClick={retry}>
          Reintentar
        </button>
        <Link href="/panel" className="button secondary">
          Volver al inicio
        </Link>
      </div>
    </section>
  );
}
