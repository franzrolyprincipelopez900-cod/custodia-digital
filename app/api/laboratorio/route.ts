import fixture from "@/lib/lab-fixture.json";
import { checkPracticeCertificates } from "@/lib/lab-certificates.mjs";
import { checkTransport } from "@/lib/lab-transport";
import { actor, AppError, call, requiresMfa, type Profile } from "@/lib/server";
import { failure, json } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const user = await actor();
    if (!user) throw new AppError("Inicia sesión para continuar.", 401);
    const profile = await call<Profile | null>(user, "viewer");
    if (!profile || profile.role === "reader" || requiresMfa(profile)) {
      throw new AppError("Tu sesión no permite abrir el laboratorio.", 403);
    }
    if (new URL(request.url).searchParams.get("prueba") === "tls")
      return json(await checkTransport());
    return json(await checkPracticeCertificates(fixture));
  } catch (error) {
    return failure(error);
  }
}
