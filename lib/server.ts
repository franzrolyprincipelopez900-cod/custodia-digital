import "server-only";
import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { openDatabase, userRpc } from "./database.mjs";
import { appOrigin } from "./app-origin";

export type Role = "admin" | "analyst" | "auditor" | "reader";
export type Profile = {
  id: string;
  display_name: string;
  role: Role;
  aal: "aal1" | "aal2";
  active: boolean;
  needs_mfa?: boolean;
};
export type LocalSession = { sub: string; aal: "aal1" | "aal2"; token: string };
export type ClientActor =
  | { local: LocalSession }
  | { remote: Awaited<ReturnType<typeof remoteClient>> };

export const remoteMode = () => process.env.CD_MODE === "supabase";
export const origin = appOrigin;
export const secureCookie = () => origin().startsWith("https://");
export const sessionName = () =>
  secureCookie() ? "__Host-custodia" : "custodia_local";
export const requiresMfa = (profile: Profile) =>
  profile.needs_mfa ??
  (["admin", "auditor"].includes(profile.role) && profile.aal !== "aal2");

export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const runtime = globalThis as typeof globalThis & {
  custodiaDb?: ReturnType<typeof openDatabase>;
};
export function localDb() {
  if (remoteMode())
    throw new Error("La base de prueba no está habilitada en modo Supabase.");
  if (!process.env.CD_LOCAL_ENCRYPTION_KEY)
    throw new AppError(
      "Ejecuta npm run setup para preparar la base local.",
      503,
    );
  return (runtime.custodiaDb ??= openDatabase({
    connectionString: process.env.CD_DATABASE_URL,
  }));
}

export function supabaseConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || !url.startsWith("https://"))
    throw new AppError(
      "Falta configurar la URL y clave publicable de Supabase.",
      503,
    );
  return { url, key };
}

export async function remoteClient() {
  const { url, key } = supabaseConfig();
  const jar = await cookies();
  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: secureCookie(),
      path: "/",
    },
    cookies: {
      getAll: () => jar.getAll(),
      setAll(
        entries: { name: string; value: string; options: CookieOptions }[],
      ) {
        try {
          for (const { name, value, options } of entries)
            jar.set(name, value, options);
        } catch {}
      },
    },
  });
}

export async function actor(): Promise<ClientActor | null> {
  if (remoteMode()) {
    const remote = await remoteClient();
    const { data } = await remote.auth.getClaims();
    return data?.claims?.sub ? { remote } : null;
  }
  const token = (await cookies()).get(sessionName())?.value;
  if (!token || !/^[\w-]{43}$/.test(token)) return null;
  const { sessionFromToken } = await import("./local-auth");
  const local = await sessionFromToken(token);
  return local ? { local } : null;
}

const errors: Record<string, [number, string?]> = {
  "42501": [403],
  "40001": [409],
  P0001: [422],
  "22023": [422],
  "23505": [
    409,
    "Ya existe un registro con esos datos. Si era un archivo, sube una versión con contenido distinto.",
  ],
  "23502": [422, "Completa los campos requeridos."],
  "23503": [422, "El recurso seleccionado ya no está disponible."],
  "23514": [422, "Revisa los valores y el formato de la solicitud."],
  "22P02": [422, "Hay un valor con formato incorrecto."],
  "22007": [422, "La fecha indicada tiene un formato incorrecto."],
  "22008": [422, "La fecha indicada está fuera del rango."],
};

export function asAppError(error: unknown) {
  if (error instanceof AppError) return error;
  const { code, message } = (error ?? {}) as {
    code?: string;
    message?: string;
  };
  if (code && errors[code]) {
    const [status, label] = errors[code];
    return new AppError(
      label || message || "La operación no se pudo completar.",
      status,
    );
  }
  console.error(
    "Custodia Digital: operación inesperada",
    code ?? (error instanceof Error ? error.name : "unknown"),
  );
  return new AppError(
    "No se pudo completar la operación. Revisa la conexión y vuelve a intentar.",
    500,
  );
}

export async function call<T>(
  user: ClientActor,
  operation: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  try {
    if ("local" in user) {
      return (await userRpc(
        await localDb(),
        { sub: user.local.sub, aal: user.local.aal, role: "authenticated" },
        operation,
        args,
      )) as T;
    }
    const { data, error } = await user.remote.rpc("custodia", {
      operation,
      args,
    });
    if (error) throw error;
    return data as T;
  } catch (error) {
    throw asAppError(error);
  }
}

export function ensureOrigin(request: Request) {
  if (request.headers.get("origin") !== origin())
    throw new AppError("Origen de la solicitud no autorizado.", 403);
}
