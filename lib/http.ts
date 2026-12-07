import "server-only";
import { z } from "zod";
import { AppError, asAppError } from "./server";

export const noCache = { "Cache-Control": "no-store" };
export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: noCache });
}
export function failure(error: unknown) {
  if (error instanceof z.ZodError) {
    const field = error.issues[0]?.path[0];
    return json(
      {
        error: field
          ? "Revisa el campo " + String(field) + "."
          : "Revisa los datos ingresados.",
      },
      422,
    );
  }
  const result = asAppError(error);
  return json({ error: result.message }, result.status);
}
export async function limitedBody(request: Request, max: number) {
  const length = request.headers.get("content-length");
  if (length && Number(length) > max)
    throw new AppError("La solicitud excede el tamaño permitido.", 413);
  if (request.body === null) throw new AppError("Solicitud vacía.", 400);
  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw new AppError("La solicitud excede el tamaño permitido.", 413);
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  const response = new Response(new Uint8Array(Buffer.concat(chunks)), {
    headers: {
      "Content-Type": request.headers.get("content-type") || "application/json",
    },
  });
  try {
    if (
      response.headers.get("content-type")?.startsWith("multipart/form-data")
    ) {
      return Object.fromEntries(await response.formData());
    }
    if (response.headers.get("content-type")?.startsWith("application/json")) {
      const data: unknown = await response.json();
      if (data && typeof data === "object" && !Array.isArray(data))
        return data as Record<string, unknown>;
    }
  } catch {
    throw new AppError("No se pudo leer la solicitud.", 400);
  }
  throw new AppError("Formato de solicitud inválido.", 400);
}
