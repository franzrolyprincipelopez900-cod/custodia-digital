"use client";

import { useRef, useState, type FormEvent } from "react";
import { Accordion, Badge, Panel } from "./ui";
import { LabReport } from "./lab-report";
import {
  PdfSourceField,
  readPdfSource,
  type PdfSource,
} from "./lab-pdf-source";
import { downloadPracticeFile } from "@/lib/lab-pdf";
import { maxPracticePdf } from "@/lib/lab-documents.mjs";
import type {
  signCertifiedPdf,
  verifyCertifiedPdf,
} from "@/lib/lab-certified-pdf.mjs";
import type { LabContext } from "@/lib/technical-checklist";

type Issuance = Awaited<ReturnType<typeof signCertifiedPdf>>;
type Audit = Awaited<ReturnType<typeof verifyCertifiedPdf>> & {
  source: PdfSource;
};
type Session = Issuance & {
  pdf: Uint8Array<ArrayBuffer>;
  source: PdfSource;
  revoked: boolean;
};

function requiredFile(form: FormData, key: string, limit: number) {
  const file = form.get(key);
  if (!(file instanceof File) || !file.size || file.size > limit)
    throw new Error("Selecciona los archivos indicados y comprueba su tamaño.");
  return file;
}

export function CertifiedPdfLab({ context }: { context?: LabContext }) {
  const [session, setSession] = useState<Session>();
  const [audit, setAudit] = useState<Audit>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const knownLists = useRef(new Map<string, number>());

  async function inspect(
    pdf: Uint8Array<ArrayBuffer>,
    signature: string,
    trust: string,
    fingerprint: string,
    source: PdfSource,
  ) {
    const { verifyCertifiedPdf } = await import("@/lib/lab-certified-pdf.mjs");
    const audit = await verifyCertifiedPdf(
      pdf,
      signature,
      trust,
      fingerprint,
      new Date(),
      knownLists.current.get(fingerprint),
    );
    if (audit.rootPinned && audit.chain && audit.crlValid)
      knownLists.current.set(fingerprint, audit.crlNumber);
    setAudit({ ...audit, source });
  }

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setAudit(undefined);
    try {
      await work();
    } catch (e) {
      setError(
        e instanceof Error &&
          /^(Selecciona|Ingresa|La huella|No se pudo acceder)/.test(e.message)
          ? e.message
          : "No se pudo procesar la prueba. Comprueba el PDF y los archivos de firma y autoridad.",
      );
    } finally {
      setBusy(false);
    }
  }

  function sign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    return run(async () => {
      const { pdf, source } = await readPdfSource(data, context?.casePdf);
      const { signCertifiedPdf } = await import("@/lib/lab-certified-pdf.mjs");
      const signed = await signCertifiedPdf(pdf);
      setSession({ ...signed, pdf, source, revoked: false });
      await inspect(
        pdf,
        signed.detached,
        signed.trust,
        signed.fingerprint,
        source,
      );
    });
  }

  function revoke() {
    if (!session) return;
    return run(async () => {
      const trust = await session.revoke();
      setSession({ ...session, trust, revoked: true });
      await inspect(
        session.pdf,
        session.detached,
        trust,
        session.fingerprint,
        session.source,
      );
    });
  }

  function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    return run(async () => {
      const file = requiredFile(data, "pdf", maxPracticePdf);
      const pdf = new Uint8Array(await file.arrayBuffer());
      const signature = await requiredFile(data, "signature", 16384).text();
      const trust = await requiredFile(data, "trust", 16384).text();
      const fingerprint = String(data.get("fingerprint") ?? "")
        .trim()
        .toLowerCase();
      await inspect(pdf, signature, trust, fingerprint, {
        filename: file.name,
        origin: "Archivo recibido",
        fromCase: false,
      });
    });
  }

  const checks = audit
    ? ([
        ...(audit.source.fromCase
          ? [
              [
                "Huella del PDF coincide con la registrada en C05",
                true,
              ] as const,
            ]
          : []),
        ["Firma RSA-PSS del PDF", audit.signatureValid],
        ["Huella de la CA coincide", audit.rootPinned],
        ["Cadena X.509 y uso de las llaves", audit.chain],
        ["Vigencia de los certificados", audit.current],
        ["Lista de revocación firmada y vigente", audit.crlValid],
        [
          "Certificado libre de revocación",
          audit.revoked === null ? null : !audit.revoked,
        ],
      ] as const)
    : [];
  return (
    <Panel className="stack" title="Firmar un PDF con certificado X.509">
      <p>
        Genera una firma separada para tu PDF y comprueba qué ocurre al revocar
        el certificado. La autoridad académica y las llaves privadas se crean en
        esta pestaña.
      </p>
      <form className="stack-narrow" onSubmit={sign}>
        <PdfSourceField casePdf={context?.casePdf} disabled={busy} />
        <div className="row-actions">
          <button className="button primary" disabled={busy}>
            Firmar PDF con certificado de práctica
          </button>
          <span className="dense-note">
            Cada firma inicia una práctica nueva.
          </span>
        </div>
      </form>
      {session && (
        <div className="stack-narrow">
          <div className="row-actions">
            <button
              className="button secondary"
              type="button"
              onClick={() =>
                downloadPracticeFile(
                  session.pdf,
                  session.source.filename,
                  "application/pdf",
                )
              }
            >
              Descargar PDF original
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={() =>
                downloadPracticeFile(
                  session.detached,
                  "firma.custodia-x509",
                  "application/json",
                )
              }
            >
              Descargar firma y certificado
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={() =>
                downloadPracticeFile(
                  session.trust,
                  "autoridad.custodia-ca",
                  "application/json",
                )
              }
            >
              Descargar CA y lista vigente
            </button>
          </div>
          <details>
            <summary>Huella pública de la CA para compartir</summary>
            <code className="hash">{session.fingerprint}</code>
          </details>
          <div>
            <button
              className="button secondary"
              type="button"
              disabled={busy || session.revoked}
              onClick={revoke}
            >
              {session.revoked
                ? "Certificado revocado"
                : "Revocar certificado y verificar de nuevo"}
            </button>
          </div>
        </div>
      )}
      <Accordion title="Verificar archivos recibidos de otra persona">
        <p>
          Solicita a la CA su lista más reciente. La comprobación refleja las
          revocaciones publicadas en esa lista, válida durante una hora.
        </p>
        <form className="form-grid" onSubmit={verify}>
          <label>
            PDF recibido
            <input
              type="file"
              name="pdf"
              accept=".pdf,application/pdf"
              required
            />
          </label>
          <label>
            Firma y certificado del firmante
            <input
              type="file"
              name="signature"
              accept=".custodia-x509"
              required
            />
          </label>
          <label>
            CA y última lista publicada
            <input type="file" name="trust" accept=".custodia-ca" required />
          </label>
          <label>
            Huella de la CA por canal confiable
            <input
              name="fingerprint"
              required
              pattern="[a-fA-F0-9]{64}"
              maxLength={64}
            />
          </label>
          <div className="wide">
            <button className="button secondary" disabled={busy}>
              Verificar PDF y certificado
            </button>
          </div>
        </form>
      </Accordion>
      {busy && (
        <p className="dense-note" role="status">
          Procesando la práctica…
        </p>
      )}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {audit && (
        <div className="stack-narrow" role="status">
          <p>
            <strong>{audit.source.filename}</strong> · {audit.source.origin}
          </p>
          <p className={"notice " + (audit.accepted ? "success" : "warning")}>
            {audit.accepted
              ? "PDF y certificado verificados en esta práctica."
              : audit.revoked
                ? "Certificado revocado. La verificación del documento queda rechazada."
                : "La verificación del documento queda rechazada."}
          </p>
          <div className="table-wrap">
            <table>
              <caption>Controles sobre esta copia del PDF</caption>
              <thead>
                <tr>
                  <th>Comprobación</th>
                  <th>Resultado</th>
                </tr>
              </thead>
              <tbody>
                {checks.map(([label, pass]) => (
                  <tr key={label}>
                    <td>{label}</td>
                    <td>
                      {pass === null ? (
                        "Sin lista confiable"
                      ) : (
                        <Badge value={pass ? "pass" : "fail"} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details>
            <summary>Huellas SHA-256 y vigencia de la lista</summary>
            <dl>
              <dt>Documento</dt>
              <dd>
                <code className="hash">{audit.pdfSha256}</code>
              </dd>
              <dt>Certificado del firmante (DER)</dt>
              <dd>
                <code className="hash">{audit.certificateSha256}</code>
              </dd>
              <dt>Número de lista suministrada</dt>
              <dd>{audit.crlNumber}</dd>
              <dt>Próxima actualización de la CRL</dt>
              <dd>{audit.nextUpdate ?? "Sin fecha"}</dd>
            </dl>
          </details>
          <LabReport
            key={audit.checkedAt}
            context={context}
            control="C13"
            title="Verificación de PDF firmado con certificado"
            results={checks
              .filter(([, passed]) => passed !== null)
              .map(([label, passed]) => ({ label, passed: passed === true }))}
            lines={[
              "Fecha UTC " + audit.checkedAt,
              audit.source.origin + " · " + audit.source.filename,
              "Autoridad académica local. Verificación sobre la CRL suministrada.",
              ...checks.map(
                ([label, pass]) =>
                  label +
                  " - " +
                  (pass === null
                    ? "indeterminado"
                    : pass
                      ? "cumple"
                      : "no cumple"),
              ),
              "Documento " + (audit.accepted ? "aceptado" : "rechazado"),
              "SHA-256 de PDF " + audit.pdfSha256,
              "SHA-256 del certificado " + audit.certificateSha256,
              "SHA-256 de la CA " + audit.rootFingerprint,
            ]}
          />
        </div>
      )}
    </Panel>
  );
}
