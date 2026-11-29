"use client";

import { useState } from "react";
import { Intro, Panel } from "./ui";

function caesar(text:string, shift:number) {
  return text.replace(/[a-z]/gi, (letter)=>{
    const start = letter<="Z"?65:97;
    return String.fromCharCode(start+(letter.charCodeAt(0)-start+shift+26)%26);
  });
}

const hex = (buffer:ArrayBuffer) => Array.from(new Uint8Array(buffer), (x)=>x.toString(16).padStart(2,"0")).join("");
const sample = "Expediente ficticio CD-001. Solo el destinatario de prueba debe leerlo.";
type Hybrid = { transformed:string; ciphertext:string; digest:string; recovered:string; tamperBlocked:boolean };
type Certificate = { name:string; official:boolean; dateValid:boolean; hostnameValid:boolean; chainValid:boolean; validFrom:string; validTo:string };
type LabResult = { certificates:Certificate[]; signedDocument:string; verifies:boolean; alteredVerifies:boolean; sessionProtocol:string };

export function Laboratory() {
  const [text,setText] = useState(sample);
  const [hybrid,setHybrid] = useState<Hybrid|null>(null);
  const [cert,setCert] = useState<LabResult|null>(null);
  const [cipherError,setCipherError] = useState("");
  const [sampleError,setSampleError] = useState("");
  const [cipherBusy,setCipherBusy] = useState(false);
  const [sampleBusy,setSampleBusy] = useState(false);

  async function encrypt() {
    setCipherBusy(true);setCipherError("");setHybrid(null);
    try {
      if (!crypto.subtle) throw new Error("Web Crypto requiere HTTPS o un origen local.");
      const asText = new TextEncoder();
      const decoded = new TextDecoder();
      const transformed = caesar(text,3);
      const senderKey = await crypto.subtle.generateKey({name:"AES-GCM",length:256},true,["encrypt","decrypt"]);
      const recipient = await crypto.subtle.generateKey({name:"RSA-OAEP",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},false,["wrapKey","unwrapKey"]);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const algorithm = {name:"AES-GCM",iv};
      const wrapped = await crypto.subtle.wrapKey("raw",senderKey,recipient.publicKey,"RSA-OAEP");
      const ciphertext = await crypto.subtle.encrypt(algorithm,senderKey,asText.encode(transformed));
      const unwrapped = await crypto.subtle.unwrapKey("raw",wrapped,recipient.privateKey,"RSA-OAEP","AES-GCM",false,["decrypt"]);
      const recovered = caesar(decoded.decode(await crypto.subtle.decrypt(algorithm,unwrapped,ciphertext)),-3);
      const edited = new Uint8Array(ciphertext.slice(0));
      edited[edited.length-1] ^= 1;
      let tamperBlocked = false;
      try { await crypto.subtle.decrypt(algorithm,unwrapped,edited); } catch { tamperBlocked = true; }
      const digest = hex(await crypto.subtle.digest("SHA-256",asText.encode(text)));
      setHybrid({transformed,ciphertext:hex(ciphertext),digest,recovered,tamperBlocked});
    } catch (error) {
      setCipherError(error instanceof Error ? error.message : "Falló el ejercicio.");
    } finally { setCipherBusy(false); }
  }

  async function checkCertificates() {
    setSampleBusy(true); setSampleError(""); setCert(null);
    try {
      const response = await fetch("/api/laboratorio");
      if (!response.ok) throw new Error("No se pudieron verificar los certificados de práctica.");
      setCert({...await response.json(),sessionProtocol:location.protocol});
    } catch (error) { setSampleError(error instanceof Error ? error.message : "Falló la verificación."); }
    finally { setSampleBusy(false); }
  }

  return <div className="stack">
    <Intro title="Laboratorio de criptografía" description="Comprueba cifrado, huella, certificados X.509 y firma con muestras de práctica."/>
    <Panel title="Cifrado híbrido"><div className="stack">
      <p>César transforma el texto de práctica. AES-GCM cifra y autentica el mensaje. RSA-OAEP protege la clave AES para el destinatario. Las claves se generan en memoria en tu navegador.</p>
      <label>Mensaje ficticio<textarea maxLength={300} value={text} onChange={(event)=>setText(event.target.value)}/></label>
      <div><button className="button primary" type="button" onClick={encrypt} disabled={cipherBusy || !text.trim()}>{cipherBusy?"Ejecutando…":"Cifrar y verificar"}</button></div>
      {cipherError && <p className="notice error" role="alert">{cipherError}</p>}
      {hybrid && <div className="stack-narrow" role="status">
        <p><strong>Transformación César.</strong> {hybrid.transformed}</p>
        <p><strong>Cifrado autenticado.</strong> <code className="hash">{hybrid.ciphertext}</code></p>
        <p><strong>Huella del original.</strong> <code className="hash">{hybrid.digest}</code></p>
        <p><strong>Mensaje recuperado.</strong> {hybrid.recovered}</p>
        <p className={"notice "+(hybrid.tamperBlocked?"success":"error")}>{hybrid.tamperBlocked?"AES-GCM rechazó la copia modificada.":"La manipulación no pudo verificarse."}</p>
      </div>}
    </div></Panel>
    <Panel title="Certificados X.509 y firma"><div className="stack">
      <p>Evalúa una cadena emitida por la CA de práctica, el nombre del servicio y la vigencia de dos certificados. Comprueba después la firma del documento original y de una copia modificada.</p>
      <div><button className="button primary" type="button" onClick={checkCertificates} disabled={sampleBusy}>{sampleBusy?"Verificando…":"Verificar cadena y firma"}</button></div>
      {sampleError && <p className="notice error" role="alert">{sampleError}</p>}
      {cert && <div className="stack-narrow" role="status">
        <div className="table-wrap"><table>
          <thead><tr><th>Certificado de práctica</th><th>Cadena</th><th>Nombre</th><th>Vigencia</th></tr></thead>
          <tbody>{cert.certificates.map((item)=><tr key={item.name}>
            <td>{item.name}</td><td>{item.chainValid?"Verificada":"Inválida"}</td><td>{item.hostnameValid?"Coincide":"Difiere"}</td>
            <td>{item.dateValid?"En vigor":"Fuera de vigencia"}<div className="dense-note">{item.validFrom.slice(0,10)} al {item.validTo.slice(0,10)}</div></td>
          </tr>)}</tbody>
        </table></div>
        <p className="preline">{cert.signedDocument}</p>
        <p>{cert.verifies?"Firma original válida.":"Firma original inválida."} {cert.alteredVerifies?"La prueba alterada produjo un resultado inesperado.":"Firma de la copia modificada rechazada."}</p>
        <p className="dense-note">Origen de esta aplicación en el navegador: {cert.sessionProtocol.toUpperCase().slice(0,-1)}. Los certificados anteriores pertenecen al laboratorio.</p>
      </div>}
    </div></Panel>
    <Panel title="Protocolos y usos"><p>HTTPS usa TLS para la comunicación web. SSH protege la administración remota. IPsec opera a nivel de red. ElGamal y ECC se comparan como criptografía de clave pública. DES y 3DES quedan como antecedentes históricos.</p></Panel>
  </div>;
}

