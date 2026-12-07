import { actor, AppError, call } from "@/lib/server";
import { failure } from "@/lib/http";
import type { Evidence } from "@/lib/view-data";
import { z } from "zod";

export const runtime = "nodejs";
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await actor();
    if (!user)
      throw new AppError("Inicia sesión para descargar la evidencia.", 401);
    const id = z.uuid().parse((await context.params).id);
    const evidence = await call<Evidence>(user, "evidence.download", { id });
    if (!evidence.matches || !evidence.content)
      throw new AppError(
        "La huella del archivo cambió. Se registró la diferencia.",
        409,
      );
    const safeName = encodeURIComponent(evidence.filename).replace(
      /[!'()*]/g,
      (char) => "%" + char.charCodeAt(0).toString(16),
    );
    return new Response(
      new Uint8Array(Buffer.from(evidence.content, "base64")),
      {
        headers: {
          "Cache-Control": "private, no-store",
          "Content-Type": "application/octet-stream",
          "Content-Disposition": "attachment; filename*=UTF-8''" + safeName,
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  } catch (error) {
    return failure(error);
  }
}
