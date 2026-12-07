"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import type { Mutation } from "@/lib/contracts";

type Result = {
  id?: string;
  matches?: boolean;
  stored_valid?: boolean;
  computed_sha256?: string;
  sha256?: string;
  activation?: string;
  needsMfa?: boolean;
};
type Props = {
  operation: Mutation | string;
  button: string;
  children?: ReactNode;
  auth?: boolean;
  next?: string;
  detail?: boolean;
  compact?: boolean;
  disabled?: boolean;
  tone?: "primary" | "secondary" | "danger";
};

export async function post(path: string, data: FormData): Promise<Result> {
  const response = await fetch(path, { method: "POST", body: data });
  const result = (await response.json()) as { data?: Result; error?: string };
  if (!response.ok)
    throw new Error(result.error || "La operación no se pudo completar.");
  return result.data || {};
}

export function ActionForm({
  operation,
  button,
  children,
  auth = false,
  next,
  detail = false,
  compact = false,
  disabled = false,
  tone = "primary",
}: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || disabled) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    data.set("operation", operation);
    for (const input of form.querySelectorAll<HTMLInputElement>(
      "input[data-lima]",
    )) {
      if (input.value)
        data.set(
          input.name,
          input.value + (input.value.length === 16 ? ":00" : "") + "-05:00",
        );
    }
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const output = await post(auth ? "/api/sesion" : "/api/accion", data);
      if (auth && operation === "login") {
        window.location.assign(output.needsMfa ? "/mfa" : "/panel");
        return;
      }
      if (auth && next) {
        window.location.assign(next);
        return;
      }
      if (next && detail && output.id) {
        router.push(next + "/" + output.id);
      } else if (next) {
        router.push(next);
      }
      setResult(output);
      if (
        operation.endsWith(".create") ||
        operation === "evidence.add" ||
        operation === "admin.invite"
      )
        form.reset();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Error inesperado.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className={compact ? "compact-form" : "form-grid"} onSubmit={submit}>
      {children}
      <div className="form-action">
        <button
          type="submit"
          className={"button " + tone}
          disabled={busy || disabled}
        >
          {busy ? "Guardando…" : button}
        </button>
      </div>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {result && typeof result.matches === "boolean" && (
        <div
          className={"notice " + (result.matches ? "success" : "warning")}
          role="status"
        >
          <strong>
            {result.matches ? "La huella coincide" : "La huella difiere"}
          </strong>
          {result.computed_sha256 && <code>{result.computed_sha256}</code>}
        </div>
      )}
      {result?.activation && (
        <div className="notice success" role="status">
          <strong>Invitación local lista</strong>
          <p>
            Comparte el enlace solo con la persona invitada. Es válido por 24
            horas.
          </p>
          <Link href={result.activation}>{result.activation}</Link>
        </div>
      )}
      {result && typeof result.matches !== "boolean" && !result.activation && (
        <p className="notice success" role="status">
          {result.sha256
            ? "Evidencia guardada. Huella " + result.sha256
            : "Operación completada."}
        </p>
      )}
    </form>
  );
}

type MfaSetup = {
  configured: boolean;
  factorId?: string;
  secret?: string;
  qrCode?: string;
};

export function MfaForm() {
  const [setup, setSetup] = useState<MfaSetup | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function start() {
    setBusy(true);
    setError("");
    try {
      const data = new FormData();
      data.set("operation", "mfa.enroll");
      setSetup((await post("/api/sesion", data)) as MfaSetup);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo iniciar.");
    } finally {
      setBusy(false);
    }
  }
  if (!setup)
    return (
      <div className="stack">
        <button
          type="button"
          className="button primary"
          disabled={busy}
          onClick={start}
        >
          {busy ? "Cargando…" : "Continuar con autenticador"}
        </button>
        {error && (
          <p role="alert" className="notice error">
            {error}
          </p>
        )}
      </div>
    );
  return (
    <div className="stack">
      {!setup.configured && (
        <div className="notice warning stack-narrow">
          {setup.qrCode && (
            <>
              <strong>Escanea el código QR con tu autenticador</strong>
              <p>
                En la app de tu celular, elige Agregar cuenta y luego Escanear
                código QR.
              </p>
              <Image
                src={setup.qrCode}
                alt="Código QR para vincular Custodia Digital"
                width={240}
                height={240}
                unoptimized
                className="mfa-qr"
              />
            </>
          )}
          <details open={!setup.qrCode || undefined}>
            <summary>Clave de configuración manual</summary>
            <p>
              Agrega una cuenta en tu autenticador y selecciona una clave basada
              en tiempo.
            </p>
            <code>{setup.secret}</code>
          </details>
        </div>
      )}
      <ActionForm
        auth
        operation="mfa.verify"
        button="Verificar código"
        next="/panel"
      >
        {setup.factorId && (
          <input type="hidden" name="factorId" value={setup.factorId} />
        )}
        <label>
          Código de seis dígitos
          <input
            name="code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            autoComplete="one-time-code"
            required
            maxLength={6}
          />
        </label>
      </ActionForm>
    </div>
  );
}
