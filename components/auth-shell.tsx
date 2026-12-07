import type { ReactNode } from "react";
import Link from "next/link";
import { Mark } from "./ui";

export function LoginShell({ children }: { children: ReactNode }) {
  return (
    <main className="signin">
      <section className="signin-intro">
        <Mark />
        <h1>Custodia Digital</h1>
        <p>
          Revisa controles, verifica evidencias y documenta la corrección de
          hallazgos en un entorno académico.
        </p>
      </section>
      <div className="signin-form">
        <div className="panel stack">
          {children}
          <Link href="/" className="muted">
            Ir al inicio
          </Link>
        </div>
      </div>
    </main>
  );
}
