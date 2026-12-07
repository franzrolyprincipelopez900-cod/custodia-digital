import Link from "next/link";

export default function NotAccessible() {
  return (
    <section className="panel stack">
      <h1>Esta sección no está disponible</h1>
      <p className="muted">
        Abre un registro de tu área desde el menú o revisa con Administración el
        alcance de tu cuenta.
      </p>
      <div>
        <Link href="/panel" className="button primary">
          Volver al inicio
        </Link>
      </div>
    </section>
  );
}
