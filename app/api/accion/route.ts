import { createClient } from "@supabase/supabase-js";
import {
  actor,
  AppError,
  call,
  ensureOrigin,
  origin,
  remoteMode,
  requiresMfa,
  supabaseConfig,
  type Profile,
} from "@/lib/server";
import { mutations, maximumFile, type Mutation } from "@/lib/contracts";
import { failure, json, limitedBody } from "@/lib/http";
import { localInvitation } from "@/lib/local-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    ensureOrigin(request);
    const user = await actor();
    if (!user) throw new AppError("Inicia sesión para continuar.", 401);
    const { operation, file, ...raw } = await limitedBody(
      request,
      maximumFile + 65536,
    );
    if (typeof operation !== "string" || !Object.hasOwn(mutations, operation)) {
      throw new AppError("Operación no disponible.");
    }
    if (operation === "admin.invite") {
      const account = await call<Profile | null>(user, "viewer");
      if (account?.role !== "admin" || requiresMfa(account))
        throw new AppError(
          "Se requiere una sesión de administración autorizada.",
          403,
        );
      const invite = mutations["admin.invite"].parse(raw);
      let id: string;
      let activation: string | undefined;
      if (remoteMode()) {
        const key = process.env.SUPABASE_SECRET_KEY;
        if (!key)
          throw new AppError(
            "Crea la identidad en Supabase Auth y luego asígnala en Administración.",
            422,
          );
        const service = createClient(supabaseConfig().url, key, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data, error } = await service.auth.admin.inviteUserByEmail(
          invite.email,
          { redirectTo: origin() + "/activar" },
        );
        if (error || !data.user)
          throw new AppError(
            "Supabase rechazó la invitación. Revisa la cuenta y la configuración de correo.",
            422,
          );
        id = data.user.id;
      } else {
        const identity = await localInvitation(invite.email);
        id = identity.id;
        activation = origin() + "/activar?invite=" + identity.token;
      }
      await call(user, "admin.member", {
        id,
        name: invite.name,
        role: invite.role,
        active: true,
      });
      return json({ data: { id, activation } }, 201);
    }

    const validated: Record<string, unknown> =
      mutations[operation as Mutation].parse(raw);
    if (operation === "evidence.add" || operation === "evidence.verify") {
      if (file instanceof File && file.size > 0) {
        if (file.size > maximumFile)
          throw new AppError("El archivo excede 3 MB.", 413);
        validated.content = Buffer.from(await file.arrayBuffer()).toString(
          "base64",
        );
        if (operation === "evidence.add") {
          validated.filename = file.name;
          validated.mime = file.type;
        }
      } else if (operation === "evidence.add") {
        throw new AppError("Selecciona un archivo PDF, PNG o JPEG.", 422);
      }
    } else if (file !== undefined) {
      throw new AppError("La operación no admite archivos.");
    }
    const data = await call<unknown>(user, operation, validated);
    return json({ data });
  } catch (error) {
    return failure(error);
  }
}
