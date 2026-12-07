import { LoginShell } from "@/components/auth-shell";
import { ActionForm } from "@/components/forms";
import { actor, remoteMode } from "@/lib/server";

export const dynamic = "force-dynamic";
export default async function Activation({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string }>;
}) {
  const { invite } = await searchParams;
  const valid = remoteMode()
    ? await actor()
    : invite && /^[\w-]{43}$/.test(invite);
  return (
    <LoginShell>
      <h2>Configura tu contraseña</h2>
      {valid ? (
        <ActionForm
          auth
          operation="activate"
          button="Guardar contraseña"
          next="/"
        >
          {invite && <input type="hidden" name="token" value={invite} />}
          <label>
            Contraseña nueva
            <input
              type="password"
              name="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
            />
          </label>
        </ActionForm>
      ) : (
        <p className="notice warning">
          Abre el enlace de activación recibido para continuar.
        </p>
      )}
    </LoginShell>
  );
}
