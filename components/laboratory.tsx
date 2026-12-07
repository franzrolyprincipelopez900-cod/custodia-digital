"use client";

import Link from "next/link";
import { useState } from "react";
import { Accordion, Badge, Intro, Panel } from "./ui";
import { ExchangeLab, SignatureLab } from "./lab-documents";
import { CertifiedPdfLab } from "./lab-certified-pdf";
import { LabReport } from "./lab-report";
import type { checkPracticeCertificates } from "@/lib/lab-certificates.mjs";
import type { TransportResult } from "@/lib/lab-transport";
import { demonstrateCaesarExchange } from "@/lib/lab-documents.mjs";
import {
  evaluationControlHref,
  technicalChecks,
  type LabContext,
} from "@/lib/technical-checklist";

type CertificateResult = Awaited<ReturnType<typeof checkPracticeCertificates>>;

async function queryLab<T>(parameter = ""): Promise<T> {
  const response = await fetch("/api/laboratorio" + parameter, {
    cache: "no-store",
  });
  if (!response.ok)
    throw new Error(
      "No se pudo ejecutar la prueba. Verifica tu sesión e inténtalo de nuevo.",
    );
  return response.json();
}

function Certificates({ context }: { context?: LabContext }) {
  const [result, setResult] = useState<CertificateResult>();
  const [stage, setStage] = useState<"before" | "after">("before");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    setResult(undefined);
    setStage("before");
    try {
      setResult(await queryLab<CertificateResult>());
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Falló la verificación.",
      );
    } finally {
      setBusy(false);
    }
  }

  const shown =
    stage === "before"
      ? result?.certificates.slice(0, 1)
      : result?.certificates.slice(1);
  return (
    <section id="prueba-C13" className="stack">
      <CertifiedPdfLab context={context} />
      <Panel
        className="stack"
        title="Comparar certificados vigentes, revocados y vencidos"
      >
        <p>
          La autoridad certificadora de práctica publica dos listas de
          revocación firmadas. El verificador comprueba la firma de cada lista y
          aplica el estado válido para cada fecha del caso.
        </p>
        {!result && (
          <div>
            <button
              type="button"
              className="button primary"
              onClick={run}
              disabled={busy}
            >
              {busy
                ? "Verificando…"
                : "Verificar certificado antes de la revocación"}
            </button>
          </div>
        )}
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {result && (
          <div className="stack-narrow">
            <div className="segmented" role="group" aria-label="Etapa del caso">
              <button
                type="button"
                aria-pressed={stage === "before"}
                onClick={() => setStage("before")}
              >
                Antes de revocar
              </button>
              <button
                type="button"
                aria-pressed={stage === "after"}
                onClick={() => setStage("after")}
              >
                Aplicar lista de revocación
              </button>
            </div>
            <div className="table-wrap" aria-live="polite">
              <table>
                <caption>
                  Fecha del caso {result[stage].slice(0, 10)} · Lista firmada
                  validada
                </caption>
                <thead>
                  <tr>
                    <th>Certificado</th>
                    <th>Cadena y nombre</th>
                    <th>Vigencia</th>
                    <th>Revocación</th>
                    <th>Decisión</th>
                  </tr>
                </thead>
                <tbody>
                  {shown?.map((item) => (
                    <tr key={item.serial}>
                      <td>
                        {item.label}
                        <div className="dense-note">Serie {item.serial}</div>
                        <details>
                          <summary>Huella SHA-256 del certificado</summary>
                          <code className="hash">{item.certificateSha256}</code>
                        </details>
                      </td>
                      <td>
                        {item.chainValid && item.hostnameValid
                          ? "Verificados"
                          : "Identidad rechazada"}
                      </td>
                      <td>
                        {item.dateValid ? "En vigor" : "Fuera de vigencia"}
                        <div className="dense-note">
                          Hasta {item.validTo.slice(0, 10)}
                        </div>
                      </td>
                      <td>
                        {item.revoked === null
                          ? "Sin confianza"
                          : item.revoked
                            ? "Revocado"
                            : "Sin revocación registrada"}
                      </td>
                      <td>
                        <Badge value={item.accepted ? "pass" : "fail"} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {stage === "after" && result.revocationDate && (
              <p className="notice warning">
                La CA de práctica revocó la serie{" "}
                {result.certificates[1].serial} por compromiso de llave el{" "}
                {result.revocationDate.slice(0, 10)}. El certificado de
                reemplazo usa un par de llaves nuevo.
              </p>
            )}
            <Accordion title="Resultado de la firma de la muestra">
              <p className="preline">{result.signedDocument}</p>
              <ul>
                <li>
                  Original antes de revocar el certificado{" "}
                  <Badge value={result.verifies ? "pass" : "fail"} />
                </li>
                <li>
                  Rechazo del texto alterado{" "}
                  <Badge value={!result.alteredVerifies ? "pass" : "fail"} />
                </li>
                <li>
                  Rechazo en la verificación tras revocarlo{" "}
                  <Badge
                    value={!result.revokedSignatureAccepted ? "pass" : "fail"}
                  />
                </li>
              </ul>
            </Accordion>
            {stage === "after" && (
              <LabReport
                context={context}
                control="C13"
                title="Prueba de certificados y firma"
                results={[
                  {
                    label: "Huella DER del certificado y su reemplazo",
                    passed:
                      result.certificates[0].certificateSha256 ===
                        result.certificates[1].certificateSha256 &&
                      result.certificates[0].certificateSha256 !==
                        result.certificates[2].certificateSha256,
                  },
                  {
                    label: "Certificado vigente aceptado antes de revocar",
                    passed: result.certificates[0].accepted,
                  },
                  {
                    label: "Rechazo tras revocación",
                    passed:
                      result.certificates[1].revoked === true &&
                      !result.certificates[1].accepted,
                  },
                  {
                    label:
                      "Reemplazo aceptado y certificados vencido y ajeno rechazados",
                    passed:
                      result.certificates[2].accepted &&
                      !result.certificates[3].accepted &&
                      !result.certificates[4].accepted,
                  },
                  {
                    label: "Firma original válida y copia alterada rechazada",
                    passed: result.verifies && !result.alteredVerifies,
                  },
                ]}
                lines={[
                  "Fecha de ejecución UTC " + result.checkedAt,
                  "Caso simulado. Antes " +
                    result.before.slice(0, 10) +
                    " y después " +
                    result.after.slice(0, 10) +
                    ".",
                  "Listas de revocación firmadas por la autoridad de práctica y válidas para ambas fechas del caso.",
                  ...result.certificates.map(
                    (item) =>
                      item.label +
                      " (" +
                      item.serial +
                      ") " +
                      (item.accepted ? "aceptado" : "rechazado") +
                      ". SHA-256 del certificado " +
                      item.certificateSha256,
                  ),
                  "Firma original " +
                    (result.verifies ? "aceptada" : "rechazada"),
                  "Firma con el texto alterado " +
                    (result.alteredVerifies ? "aceptada" : "rechazada"),
                  "Verificación tras revocarlo " +
                    (result.revokedSignatureAccepted
                      ? "aceptada"
                      : "rechazada"),
                ]}
              />
            )}
          </div>
        )}
      </Panel>
      <SignatureLab context={context} />
    </section>
  );
}

function Transport({ context }: { context?: LabContext }) {
  const [result, setResult] = useState<TransportResult>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true);
    setResult(undefined);
    setError("");
    try {
      setResult(await queryLab<TransportResult>("?prueba=tls"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Falló la prueba.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section id="prueba-C12">
      <Panel className="stack" title="Transporte HTTPS">
        <p>
          El servidor abre una conexión TLS al dominio HTTPS configurado para
          Custodia Digital y valida su certificado.
        </p>
        <div>
          <button
            className="button primary"
            type="button"
            onClick={run}
            disabled={busy}
          >
            {busy ? "Conectando…" : "Comprobar TLS del sitio"}
          </button>
        </div>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {result?.status === "local" && (
          <p className="notice warning" role="status">
            Origen local HTTP. Ejecuta esta prueba en la versión web publicada
            para verificar TLS.
          </p>
        )}
        {result?.status === "failed" && (
          <div className="stack-narrow">
            <p className="notice error" role="status">
              No se pudo confirmar una conexión TLS de confianza a {result.host}
              .
            </p>
            <LabReport
              key={result.checkedAt}
              context={context}
              control="C12"
              title="Verificación TLS fallida"
              results={[
                {
                  label: "Conexión TLS de confianza al dominio",
                  passed: false,
                },
              ]}
              lines={[
                "Fecha UTC " + result.checkedAt,
                "Dominio " + result.host,
                "No se pudo establecer una sesión TLS de confianza.",
              ]}
            />
          </div>
        )}
        {result?.status === "verified" && (
          <div className="stack-narrow" role="status">
            <p className="notice success">
              {result.host} · {result.protocol} · {result.cipher}
            </p>
            <p>
              Emisor {result.issuer} · Válido hasta {result.validTo}
            </p>
            <LabReport
              key={result.checkedAt}
              context={context}
              control="C12"
              title="Prueba de transporte HTTPS"
              results={[
                {
                  label: "Protocolo y suite TLS negociados",
                  passed: !!result.protocol && !!result.cipher,
                },
                {
                  label: "Identidad, cadena y vigencia del certificado TLS",
                  passed: true,
                },
              ]}
              lines={[
                "Fecha UTC " + result.checkedAt,
                "Dominio " + result.host,
                "Protocolo " + result.protocol,
                "Suite " + result.cipher,
                "Emisor " + result.issuer,
                "Válido hasta " + result.validTo,
                "Identidad del sitio, cadena y vigencia aceptadas por el cliente TLS.",
              ]}
            />
          </div>
        )}
      </Panel>
    </section>
  );
}

function CourseProtocols() {
  const [input, setInput] = useState("Expediente ficticio");
  const [outcome, setOutcome] =
    useState<Awaited<ReturnType<typeof demonstrateCaesarExchange>>>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    setError("");
    setOutcome(undefined);
    try {
      setOutcome(await demonstrateCaesarExchange(input));
    } catch {
      setError("No se pudo procesar el texto de práctica.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Accordion title="Temas complementarios del curso">
      <div className="stack-narrow">
        <p>
          Ejercicio de clase con texto. César transforma el mensaje, AES-GCM lo
          cifra y RSA-OAEP protege la clave AES.
        </p>
        <label>
          Mensaje de práctica
          <input
            value={input}
            maxLength={300}
            onChange={(event) => {
              setInput(event.target.value);
              setOutcome(undefined);
            }}
            disabled={busy}
          />
        </label>
        <div>
          <button
            className="button secondary"
            type="button"
            disabled={busy || !input.trim()}
            onClick={run}
          >
            Reproducir ejercicio de clase
          </button>
        </div>
        {error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {outcome && (
          <div className="stack-narrow" role="status">
            <p>
              César <code>{outcome.transformed}</code>
            </p>
            <p>
              Texto recuperado <code>{outcome.recovered}</code>
            </p>
            <p>
              SHA-256 <code className="hash">{outcome.digest}</code>
            </p>
          </div>
        )}
        <p>
          DES y 3DES se revisan como antecedentes. ElGamal y ECC se comparan
          como familias de clave pública.
        </p>
        <p>
          HTTPS usa TLS para la web. SSH protege la administración remota. IPsec
          protege tráfico a nivel de red.
        </p>
      </div>
    </Accordion>
  );
}

export function Laboratory({ context }: { context?: LabContext }) {
  return (
    <div className="stack">
      {context && (
        <Link
          href={evaluationControlHref(context.evaluationId, context.control)}
        >
          Volver a {context.control} en la evaluación
        </Link>
      )}
      <Intro
        title={
          context
            ? technicalChecks[context.control].name
            : "Laboratorio de seguridad"
        }
        description={
          context
            ? context.title + " · Control " + context.control
            : "Reproduce las pruebas técnicas que respaldan los controles de la evaluación."
        }
      />
      {(!context || context.control === "C14") && (
        <ExchangeLab context={context} />
      )}
      {(!context || context.control === "C13") && (
        <Certificates context={context} />
      )}
      {(!context || context.control === "C12") && (
        <Transport context={context} />
      )}
      {!context && <CourseProtocols />}
    </div>
  );
}
