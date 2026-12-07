"use client";

import { useState } from "react";
import {
  fetchCasePdf,
  maxPracticePdf,
  requirePdf,
} from "@/lib/lab-documents.mjs";
import { practicePdf } from "@/lib/lab-pdf";
import type { LabContext } from "@/lib/technical-checklist";

type CasePdf = LabContext["casePdf"];
export type PdfSource = { filename: string; origin: string; fromCase: boolean };
export const sampleName = "acta-ficticia-mesa-de-partes.pdf";

export function samplePdf() {
  return practicePdf("Acta ficticia de revisión", [
    "Mesa de Partes · Expediente académico CD-001.",
    "Se revisó la entrega de una constancia ficticia para el control de custodia documental.",
    "Usa este PDF para practicar el intercambio cifrado y la firma.",
  ]);
}

export function PdfSourceField({
  casePdf,
  disabled,
}: {
  casePdf?: CasePdf;
  disabled: boolean;
}) {
  const [choice, setChoice] = useState(casePdf ? "case" : "sample");
  return (
    <div className="wide stack-narrow">
      <label>
        Documento para la prueba
        <select
          name="pdfSource"
          value={choice}
          disabled={disabled}
          onChange={(event) => setChoice(event.target.value)}
        >
          {casePdf && (
            <option value="case">Expediente C05 · {casePdf.filename}</option>
          )}
          <option value="sample">Acta ficticia de muestra</option>
          <option value="file">Subir mi propio PDF</option>
        </select>
      </label>
      {choice === "file" && (
        <label>
          PDF, hasta 3 MB
          <input
            name="pdf"
            type="file"
            accept=".pdf,application/pdf"
            required
            disabled={disabled}
          />
        </label>
      )}
    </div>
  );
}

export async function readPdfSource(
  data: FormData,
  casePdf?: CasePdf,
): Promise<{ pdf: Uint8Array<ArrayBuffer>; source: PdfSource }> {
  const choice = data.get("pdfSource");
  if (choice === "case" && casePdf) {
    return {
      pdf: await fetchCasePdf(casePdf),
      source: {
        filename: casePdf.filename,
        origin: "Adjunto del expediente C05",
        fromCase: true,
      },
    };
  }
  if (choice === "sample") {
    return {
      pdf: new Uint8Array(await samplePdf()),
      source: {
        filename: sampleName,
        origin: "Muestra de laboratorio",
        fromCase: false,
      },
    };
  }
  const file = data.get("pdf");
  if (
    choice !== "file" ||
    !(file instanceof File) ||
    !file.size ||
    file.size > maxPracticePdf
  )
    throw new Error("Selecciona un PDF de hasta 3 MB.");
  const pdf = new Uint8Array(await file.arrayBuffer());
  requirePdf(pdf);
  return {
    pdf,
    source: { filename: file.name, origin: "Archivo propio", fromCase: false },
  };
}
