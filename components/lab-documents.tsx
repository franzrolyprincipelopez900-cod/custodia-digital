"use client";

import { useState, type FormEvent } from "react";
import { Accordion, Badge, Panel } from "./ui";
import { LabReport } from "./lab-report";
import { downloadPracticeFile, practicePdf } from "@/lib/lab-pdf";
import { createRecipient, demonstrateExchange, maxPracticeEnvelope, maxPracticePdf, protectPdf, publicFingerprint,
  recoverPdf, sha256, signPracticePdf, verifyPracticePdf } from "@/lib/lab-documents.mjs";
import type { LabContext } from "@/lib/technical-checklist";

const pdfType = "application/pdf";
const binaryType = "application/octet-stream";
const sampleName = "acta-ficticia-mesa-de-partes.pdf";
function samplePdf() {
  return practicePdf("Acta ficticia de revisión",[
    "Mesa de Partes · Expediente académico CD-001.",
    "Se revisó la entrega de una constancia ficticia para el control de custodia documental.",
    "Usa este PDF para practicar el intercambio cifrado y la firma.",
  ]);
}

function fileInput(form:HTMLFormElement,name:string,max:number) {
  const file = new FormData(form).get(name);
  if (!(file instanceof File) || !file.size || file.size>max) throw new Error("Selecciona un archivo válido dentro del límite indicado.");
  return file;
}

export function ExchangeLab({context}: {context?:LabContext}) {
  const [recipient,setRecipient] = useState<Awaited<ReturnType<typeof createRecipient>>>();
  const [run,setRun] = useState<(Awaited<ReturnType<typeof demonstrateExchange>> & {at:string})>();
  const [notice,setNotice] = useState("");
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);

  async function perform(task:()=>Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try { await task(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "No se pudo ejecutar la práctica."); }
    finally { setBusy(false); }
  }

  function demo(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    return perform(async()=>{
      setRun(undefined);
      const file = new FormData(form).get("pdf");
      const pdf = file instanceof File && file.size
        ? new Uint8Array(await fileInput(form,"pdf",maxPracticePdf).arrayBuffer())
        : new Uint8Array(await samplePdf());
      const result = await demonstrateExchange(pdf);
      setRun({...result,at:new Date().toISOString()});
    });
  }

  function send(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    return perform(async()=>{
      const data = new FormData(form);
      const publicKey = String(data.get("publicKey") ?? "");
      const expected = String(data.get("fingerprint") ?? "").trim().toLowerCase();
      const fingerprint = await publicFingerprint(publicKey);
      if (expected!==fingerprint) throw new Error("La huella no coincide con la llave pública recibida.");
      const pdf = new Uint8Array(await fileInput(form,"pdf",maxPracticePdf).arrayBuffer());
      const envelope = await protectPdf(pdf,publicKey);
      downloadPracticeFile(envelope,"expediente.custodia-hibrido",binaryType);
      setNotice("Sobre cifrado descargado. Entrégalo al destinatario para que lo abra en su pestaña.");
    });
  }

  function receive(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!recipient) return;
    return perform(async()=>{
      const envelope = new Uint8Array(await fileInput(form,"envelope",maxPracticeEnvelope).arrayBuffer());
      const pdf = await recoverPdf(envelope,recipient.privateKey);
      downloadPracticeFile(pdf,"expediente-recuperado.pdf",pdfType);
      setNotice("PDF recuperado. Huella SHA-256 " + await sha256(pdf));
    });
  }

  return <section id="prueba-C14" className="stack">
    <Panel title="Intercambio cifrado de un PDF" className="stack">
      <p>AES-256-GCM cifra el PDF. RSA-OAEP protege la clave AES para el destinatario. Los dos pares de llaves se generan en el navegador.</p>
      <form className="form-grid" onSubmit={demo}>
        <label className="wide">PDF de práctica, hasta 3 MB <input type="file" name="pdf" accept=".pdf,application/pdf"/></label>
        <div className="row-actions wide">
          <button type="submit" className="button primary" disabled={busy}>Probar intercambio</button>
          <span className="dense-note">Sin selección se usa un acta ficticia.</span>
        </div>
      </form>
      {run && <div className="stack-narrow" role="status">
        <div className="table-wrap"><table>
          <thead><tr><th>Prueba</th><th>Resultado</th></tr></thead>
          <tbody>
            <tr><td>Misma huella SHA-256 tras recuperar el PDF</td><td><Badge value={run.digest===run.recovered?"pass":"fail"}/></td></tr>
            <tr><td>Llave privada ajena rechazada</td><td><Badge value={run.wrongKeyBlocked?"pass":"fail"}/></td></tr>
            <tr><td>Sobre alterado rechazado</td><td><Badge value={run.tamperBlocked?"pass":"fail"}/></td></tr>
            <tr><td>Llave privada de destino no exportable</td><td><Badge value={run.privateExportBlocked?"pass":"fail"}/></td></tr>
          </tbody>
        </table></div>
        <div className="dense-note">Huella del PDF <code className="hash">{run.digest}</code></div>
        <LabReport key={run.at} context={context} control="C14" title="Prueba de intercambio cifrado"
          lines={["Fecha UTC " + run.at,"RSA-OAEP 2048 / SHA-256 y AES-256-GCM.",
            "SHA-256 del original " + run.digest,"SHA-256 recuperado " + run.recovered,
            "Llave ajena " + (run.wrongKeyBlocked?"rechazada":"aceptada"),
            "Sobre alterado " + (run.tamperBlocked?"rechazado":"aceptado"),
            "Llave privada " + (run.privateExportBlocked?"no exportable":"exportable"),
            "Huella de la llave de destino " + run.recipient,"Huella de la otra llave " + run.other]}/>
      </div>}
      <Accordion title="Hacer el intercambio entre dos personas">
        <div className="stack">
          <div className="grid">
            <div className="stack-narrow">
              <h3>1. Destinatario</h3>
              <p>Genera tus llaves y comparte la pública y su huella por un canal confiable. Mantén abierta esta pestaña para recuperar el expediente.</p>
              {!recipient && <button className="button secondary" type="button" disabled={busy}
                onClick={()=>perform(async()=>setRecipient(await createRecipient()))}>Generar mis llaves de práctica</button>}
              {recipient && <>
                <label>Llave pública<textarea readOnly value={recipient.publicKey}/></label>
                <p>Huella <code className="hash">{recipient.fingerprint}</code></p>
                <form className="stack-narrow" onSubmit={receive}>
                  <label>Sobre recibido<input type="file" name="envelope" accept=".custodia-hibrido" required/></label>
                  <button className="button secondary" disabled={busy}>Abrir sobre y descargar PDF</button>
                </form>
              </>}
            </div>
            <form className="stack-narrow" onSubmit={send}>
              <h3>2. Remitente</h3>
              <label>Llave pública del destinatario<textarea name="publicKey" required maxLength={460}/></label>
              <label>Huella recibida por canal confiable<input name="fingerprint" required maxLength={64} pattern="[0-9a-fA-F]{64}"/></label>
              <label>PDF a proteger, hasta 3 MB<input type="file" name="pdf" accept=".pdf,application/pdf" required/></label>
              <button className="button secondary" disabled={busy}>Descargar sobre cifrado</button>
            </form>
          </div>
        </div>
      </Accordion>
      {busy && <p className="dense-note" role="status">Procesando la prueba…</p>}
      {notice && <p className="notice success" role="status">{notice}</p>}
      {error && <p className="notice error" role="alert">{error}</p>}
    </Panel>
  </section>;
}

export function SignatureLab({context}: {context?:LabContext}) {
  const [busy,setBusy] = useState(false);
  const [fingerprint,setFingerprint] = useState("");
  const [result,setResult] = useState<{message:string;ok:boolean;record?:{at:string;digest:string;fingerprint:string}}>();
  async function submit(event:FormEvent<HTMLFormElement>,sign:boolean) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setResult(undefined);
    if (sign) setFingerprint("");
    try {
      const pdf = new Uint8Array(await fileInput(form,"pdf",maxPracticePdf).arrayBuffer());
      if (sign) {
        const output = await signPracticePdf(pdf);
        downloadPracticeFile(output.detached,"evidencia.custodia-firma",binaryType);
        setFingerprint(output.fingerprint);
      } else {
        const signature = await fileInput(form,"signature",2048).text();
        const expected = String(new FormData(form).get("fingerprint") ?? "");
        const audit = await verifyPracticePdf(pdf,signature,expected);
        setResult({
          ok:audit.status==="valid",
          message:audit.status==="valid" ? "Firma válida. La huella del firmante coincide."
            : audit.status==="different-key" ? "La llave de la firma difiere de la huella del firmante."
              : "La firma no corresponde a esta copia del PDF.",
          record:{at:new Date().toISOString(),digest:await sha256(pdf),fingerprint:audit.fingerprint},
        });
      }
    } catch (caught) {
      setResult({ok:false,message:caught instanceof Error ? caught.message : "La práctica de firma no se pudo completar."});
    } finally { setBusy(false); }
  }

  return <Accordion title="Firmar y verificar tu propio PDF">
    <div className="stack">
      <p>Firma separada RSA-PSS para práctica. Comparte el PDF, el archivo de firma y, por un canal confiable, la huella de la llave pública.</p>
      <div className="row-actions">
        <button className="button secondary" type="button" onClick={async()=>{
          try { downloadPracticeFile(new Uint8Array(await samplePdf()),sampleName,pdfType); }
          catch { setResult({ok:false,message:"No se pudo preparar el PDF de práctica."}); }
        }}>Descargar PDF de práctica</button>
      </div>
      <div className="grid">
        <form className="stack-narrow" onSubmit={(event)=>submit(event,true)}>
          <label>PDF que quieres firmar, hasta 3 MB<input type="file" name="pdf" accept=".pdf,application/pdf" required/></label>
          <button className="button secondary" disabled={busy}>Firmar y descargar firma</button>
        </form>
        <form className="stack-narrow" onSubmit={(event)=>submit(event,false)}>
          <label>PDF recibido<input type="file" name="pdf" accept=".pdf,application/pdf" required/></label>
          <label>Archivo de firma<input type="file" name="signature" accept=".custodia-firma" required/></label>
          <label>Huella de la llave del firmante<input name="fingerprint" required maxLength={64} pattern="[0-9a-fA-F]{64}"/></label>
          <button className="button secondary" disabled={busy}>Verificar firma</button>
        </form>
      </div>
      {fingerprint && <div className="notice success" role="status">Firma lista. Huella pública para el verificador <code className="hash">{fingerprint}</code></div>}
      {result && <p className={"notice "+(result.ok?"success":"warning")} role="status">{result.message}</p>}
      {result?.record && <LabReport key={result.record.at} context={context} control="C13" title="Verificación de firma PDF"
        lines={["Fecha UTC " + result.record.at,"Firma RSA-PSS de práctica, separada del PDF.",result.message,
          "SHA-256 del PDF " + result.record.digest,"Huella de la llave de firma " + result.record.fingerprint]}/>}
    </div>
  </Accordion>;
}
