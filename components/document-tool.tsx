"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  decryptDocument,
  encryptDocument,
  maxDocumentBytes,
  maxEnvelopeBytes,
} from "@/lib/document-crypto.mjs";
import { Accordion, Intro, Panel } from "./ui";

export function DocumentTool() {
  const [mode, setMode] = useState<"encrypt" | "decrypt">("encrypt");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [download, setDownload] = useState<{
    url: string;
    filename: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (download) URL.revokeObjectURL(download.url);
    };
  }, [download]);

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const input = fields.get("document");
    const password = String(fields.get("password") ?? "");
    setError("");
    setDownload(null);
    setBusy(true);
    try {
      if (!globalThis.crypto?.subtle)
        throw new Error("Abre el sistema por HTTPS o desde 127.0.0.1.");
      if (!(input instanceof File) || !input.size)
        throw new Error("Selecciona un archivo.");
      const limit = mode === "encrypt" ? maxDocumentBytes : maxEnvelopeBytes;
      if (input.size > limit)
        throw new Error("El archivo excede el límite de 20 MB.");
      if (mode === "encrypt" && fields.get("confirmation") !== password)
        throw new Error("Las frases deben coincidir.");
      const bytes = await input.arrayBuffer();
      const result =
        mode === "encrypt"
          ? {
              filename: "documento-protegido.custodia",
              bytes: await encryptDocument(bytes, input.name, password),
            }
          : await decryptDocument(bytes, password);
      setDownload({
        filename: result.filename,
        url: URL.createObjectURL(
          new Blob([result.bytes], { type: "application/octet-stream" }),
        ),
      });
      form.reset();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "No se pudo procesar el documento.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <Intro
        title="Cifrado de documentos"
        description="Protege un archivo con una frase y descifra la copia cuando la necesites."
      />
      <Panel className="stack document-tool">
        <div className="segmented" role="group" aria-label="Operación">
          {(
            [
              ["encrypt", "Cifrar archivo"],
              ["decrypt", "Descifrar archivo"],
            ] as const
          ).map(([id, label]) => (
            <button
              type="button"
              key={id}
              aria-pressed={mode === id}
              disabled={busy}
              onClick={() => {
                setMode(id);
                setDownload(null);
                setError("");
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <form key={mode} className="form-grid" onSubmit={run}>
          <label className="wide">
            {mode === "encrypt" ? "Archivo original" : "Archivo .custodia"}
            <input
              name="document"
              type="file"
              required
              accept={mode === "decrypt" ? ".custodia" : undefined}
            />
          </label>
          <label>
            Frase de cifrado
            <input
              name="password"
              type="password"
              required
              maxLength={256}
              minLength={mode === "encrypt" ? 12 : undefined}
              autoComplete="off"
            />
          </label>
          {mode === "encrypt" && (
            <label>
              Repetir frase
              <input
                name="confirmation"
                type="password"
                required
                minLength={12}
                maxLength={256}
                autoComplete="off"
              />
            </label>
          )}
          <div className="form-action">
            <button className="button primary" type="submit" disabled={busy}>
              {busy
                ? "Procesando…"
                : mode === "encrypt"
                  ? "Cifrar y preparar descarga"
                  : "Descifrar y preparar descarga"}
            </button>
          </div>
        </form>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {download && (
          <div className="notice success row-actions" role="status">
            <span>
              {mode === "encrypt"
                ? "Archivo protegido listo."
                : "Documento recuperado."}
            </span>
            <a
              className="button secondary"
              href={download.url}
              download={download.filename}
            >
              Descargar archivo
            </a>
          </div>
        )}
      </Panel>
      <Accordion title="Cómo se protege el archivo">
        <p>
          El navegador cifra el contenido y el nombre con AES-256-GCM. El
          archivo y la frase se procesan en este dispositivo. Conserva la frase
          en un lugar seguro para poder recuperar el documento.
        </p>
        <p>
          Admite archivos de hasta 20 MB. Las evidencias de auditoría se
          adjuntan desde el checklist y conservan su prueba de integridad
          SHA-256.
        </p>
      </Accordion>
      <p>
        <Link href="/panel/laboratorio#prueba-C14">
          Practicar el envío con la llave pública de un destinatario
        </Link>
      </p>
    </div>
  );
}
