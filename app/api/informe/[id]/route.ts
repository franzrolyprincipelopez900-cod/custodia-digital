import { actor, AppError, call } from "@/lib/server";
import { failure } from "@/lib/http";
import type { Report } from "@/lib/view-data";
import { regulationResults } from "@/lib/regulations";
import { z } from "zod";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await actor();
    if (!user)
      throw new AppError("Inicia sesión para exportar el informe.", 401);
    const id = z.uuid().parse((await context.params).id);
    const data = await call<Report>(user, "report.read", { id });
    const regulations = regulationResults(data).map((norm) => ({
      id: norm.id,
      name: norm.name,
      reference: norm.reference,
      source: norm.url,
      status: norm.status,
      scope: norm.description,
      articles: norm.articles.map(
        ({ citation, requirement, application, source, controls, status }) => ({
          citation,
          requirement,
          application,
          source,
          controls,
          control_status: status,
        }),
      ),
      controls: norm.checks.map(({ code, check }) => ({
        code,
        verdict: check?.verdict ?? "pending",
      })),
    }));
    return new Response(
      JSON.stringify({ ...data, regulations }, null, 2) + "\n",
      {
        headers: {
          "Cache-Control": "private, no-store",
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="informe-custodia-' + id + '.json"',
        },
      },
    );
  } catch (error) {
    return failure(error);
  }
}
