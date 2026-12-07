import { redirect } from "next/navigation";
import { ActionForm } from "@/components/forms";
import { Mark } from "@/components/ui";
import {
  actor,
  call,
  remoteMode,
  requiresMfa,
  type Profile,
} from "@/lib/server";

export const dynamic = "force-dynamic";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ auth?: string }>;
}) {
  const user = await actor();
  const profile = user ? await call<Profile | null>(user, "viewer") : null;
  if (profile) redirect(requiresMfa(profile) ? "/mfa" : "/panel");
  const failed = (await searchParams).auth === "failed";
  return (
    <main className="signin">
      <section className="signin-intro">
        <Mark />
        <h1>Custodia Digital</h1>
        <p>
          Protege un expediente municipal, comprueba su firma y entrega la
          evidencia de cada control a Jefatura de Seguridad.
        </p>
      </section>
      <div className="signin-form">
        <section className="panel stack">
          <div>
            <h2>Iniciar sesión</h2>
            <p className="muted">Ingresa con la cuenta asignada para tu rol.</p>
          </div>
          {failed && (
            <p className="notice error" role="alert">
              El enlace de acceso no es válido o venció.
            </p>
          )}
          <ActionForm auth operation="login" button="Entrar">
            <label>
              Correo electrónico
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
                maxLength={254}
              />
            </label>
            <label>
              Contraseña
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={256}
              />
            </label>
          </ActionForm>
          {remoteMode() ? (
            <details>
              <summary>Recuperar acceso</summary>
              <ActionForm auth operation="recover" button="Enviar recuperación">
                <label>
                  Correo electrónico
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    required
                  />
                </label>
              </ActionForm>
            </details>
          ) : (
            <p className="muted">
              Modo de prueba local con expedientes ficticios.
            </p>
          )}
        </section>
      </div>
    </main>
  );
}
