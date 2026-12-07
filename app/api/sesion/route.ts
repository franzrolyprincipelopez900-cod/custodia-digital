import { z } from "zod";
import {
  AppError,
  actor,
  call,
  ensureOrigin,
  origin,
  remoteClient,
  remoteMode,
  requiresMfa,
  type Profile,
} from "@/lib/server";
import { credentials, code, email, factorId, password } from "@/lib/contracts";
import { failure, json, limitedBody } from "@/lib/http";
import {
  localActivate,
  localEnroll,
  localLogin,
  localLogout,
  localVerify,
} from "@/lib/local-auth";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    ensureOrigin(request);
    const { operation, ...raw } = await limitedBody(request, 16384);
    if (operation === "login") {
      const input = credentials.parse(raw);
      if (!remoteMode())
        return json({ data: await localLogin(input.email, input.password) });
      const client = await remoteClient();
      const { error } = await client.auth.signInWithPassword(input);
      if (error)
        throw new AppError(
          "Correo o contraseña incorrectos, o cuenta no disponible.",
          401,
        );
      const profile = await call<Profile | null>({ remote: client }, "viewer");
      if (!profile) {
        await client.auth.signOut({ scope: "local" });
        throw new AppError(
          "La cuenta carece de acceso a Custodia Digital.",
          403,
        );
      }
      return json({ data: { needsMfa: requiresMfa(profile) } });
    }
    if (operation === "recover" && remoteMode()) {
      const address = email.parse(raw.email);
      await (
        await remoteClient()
      ).auth.resetPasswordForEmail(address, {
        redirectTo: origin() + "/activar",
      });
      return json({ data: true });
    }
    if (operation === "logout") {
      if (remoteMode())
        await (await remoteClient()).auth.signOut({ scope: "local" });
      else await localLogout();
      return json({ data: true });
    }
    if (operation === "activate" && !remoteMode()) {
      const input = z
        .object({ token: z.string().regex(/^[\w-]{43}$/), password })
        .parse(raw);
      await localActivate(input.token, input.password);
      return json({ data: true });
    }

    const user = await actor();
    if (!user) throw new AppError("Inicia sesión para continuar.", 401);
    const profile = await call<Profile | null>(user, "viewer");
    if (!profile?.active) throw new AppError("Cuenta inactiva.", 403);
    if (operation === "activate" && "remote" in user) {
      const { error } = await user.remote.auth.updateUser({
        password: password.parse(raw.password),
      });
      if (error)
        throw new AppError(
          "No se pudo guardar la contraseña. Abre nuevamente el enlace de activación.",
          422,
        );
      return json({ data: true });
    }

    if (!requiresMfa(profile)) {
      throw new AppError(
        "La cuenta no tiene un segundo factor pendiente.",
        409,
      );
    }
    if (operation === "mfa.enroll") {
      if ("local" in user) return json({ data: await localEnroll(user.local) });
      const listed = await user.remote.auth.mfa.listFactors();
      if (listed.error)
        throw new AppError(
          "Supabase no pudo consultar los autenticadores.",
          422,
        );
      const existing = listed.data.totp[0];
      if (existing)
        return json({ data: { configured: true, factorId: existing.id } });
      for (const old of listed.data.all.filter(
        (factor) =>
          factor.factor_type === "totp" && factor.status === "unverified",
      )) {
        const removed = await user.remote.auth.mfa.unenroll({
          factorId: old.id,
        });
        if (removed.error)
          throw new AppError(
            "No se pudo renovar el autenticador pendiente.",
            422,
          );
      }
      const enrolled = await user.remote.auth.mfa.enroll({
        factorType: "totp",
        issuer: "Custodia Digital",
      });
      if (enrolled.error)
        throw new AppError("Supabase no pudo registrar el autenticador.", 422);
      const { qr_code, secret } = enrolled.data.totp;
      const svgPrefix = "data:image/svg+xml;utf-8,";
      const qrCode = qr_code?.startsWith(svgPrefix)
        ? "data:image/svg+xml;base64," +
          Buffer.from(qr_code.slice(svgPrefix.length), "utf8").toString(
            "base64",
          )
        : undefined;
      return json({
        data: { configured: false, factorId: enrolled.data.id, secret, qrCode },
      });
    }
    if (operation === "mfa.verify") {
      const token = code.parse(raw.code);
      if ("local" in user) await localVerify(user.local, token);
      else {
        const verified = await user.remote.auth.mfa.challengeAndVerify({
          factorId: factorId.parse(raw.factorId),
          code: token,
        });
        if (verified.error)
          throw new AppError("El código no pudo verificarse.", 401);
      }
      return json({ data: true });
    }
    throw new AppError("Operación no disponible.");
  } catch (error) {
    return failure(error);
  }
}
