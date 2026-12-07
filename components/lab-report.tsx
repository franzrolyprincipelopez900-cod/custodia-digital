"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { post } from "./forms";
import { downloadPracticeFile, practicePdf } from "@/lib/lab-pdf";
import {
  evaluationControlHref,
  type LabContext,
  type LabControl,
} from "@/lib/technical-checklist";
import { practiceNote, type PracticeResult } from "@/lib/practice-note";

type ReportControl = LabControl | "C09";

export function LabReport({
  context,
  control,
  title,
  lines,
  results,
  summary,
}: {
  context?: Omit<LabContext, "control"> & { control: ReportControl };
  control: ReportControl;
  title: string;
  lines: string[];
  results?: PracticeResult[];
  summary?: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "saved">("idle");
  const [error, setError] = useState("");
  const target = context?.control === control ? context : undefined;

  async function prepare(attach: boolean) {
    setState("busy");
    setError("");
    try {
      const bytes = await practicePdf(title, [
        "Control " + control,
        ...lines,
        ...(results ?? []).map(
          (item) => (item.passed ? "Verificado. " : "Falló. ") + item.label,
        ),
        control === "C09"
          ? "El analista documental registró el análisis. Jefatura de Seguridad revisa las valoraciones y el plan."
          : "Resultado de la prueba técnica. Está sujeto a revisión independiente.",
      ]);
      const name =
        "registro-" + control.toLowerCase() + "-" + Date.now() + ".pdf";
      if (attach && target?.canAttach) {
        const data = new FormData();
        data.set("operation", "evidence.add");
        data.set("check_id", target.checkId);
        const note = practiceNote(control, results);
        data.set("note", summary ? note + "\n" + summary : note);
        data.set(
          "file",
          new File([new Uint8Array(bytes)], name, { type: "application/pdf" }),
        );
        await post("/api/accion", data);
        setState("saved");
        router.refresh();
      } else {
        downloadPracticeFile(new Uint8Array(bytes), name, "application/pdf");
        setState("idle");
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "No se pudo generar el registro.",
      );
      setState("idle");
    }
  }

  return (
    <div className="stack-narrow">
      <div className="row-actions">
        {state !== "saved" && (
          <button
            className="button secondary"
            type="button"
            disabled={state === "busy"}
            onClick={() => prepare(false)}
          >
            Descargar registro PDF
          </button>
        )}
        {target?.canAttach && state !== "saved" && (
          <button
            className="button primary"
            type="button"
            disabled={state === "busy"}
            onClick={() => prepare(true)}
          >
            {state === "busy"
              ? "Preparando…"
              : "Adjuntar registro a " + control}
          </button>
        )}
        {state === "saved" && target && (
          <Link
            className="button secondary"
            href={evaluationControlHref(target.evaluationId, control)}
          >
            Ver evidencia en {control}
          </Link>
        )}
      </div>
      {state === "saved" && (
        <p className="notice success" role="status">
          Registro adjuntado para revisión de Jefatura de Seguridad.
        </p>
      )}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
