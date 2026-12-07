import { redirect } from "next/navigation";
import { ActionForm, MfaForm } from "@/components/forms";
import { LoginShell } from "@/components/auth-shell";
import { actor, call, requiresMfa, type Profile } from "@/lib/server";

export const dynamic = "force-dynamic";
export default async function Mfa() {
  const user = await actor();
  const profile = user ? await call<Profile | null>(user, "viewer") : null;
  if (!profile) redirect("/");
  if (!requiresMfa(profile)) redirect("/panel");
  return (
    <LoginShell>
      <div>
        <h2>Confirma tu acceso</h2>
        <p>
          Usa la aplicación autenticadora de tu celular. Si ya vinculaste esta
          cuenta, ingresa el código de seis dígitos de Custodia Digital. La
          primera vez podrás escanear un QR.
        </p>
      </div>
      <MfaForm />
      <ActionForm
        auth
        operation="logout"
        button="Cerrar sesión"
        next="/"
        compact
        tone="secondary"
      />
    </LoginShell>
  );
}
