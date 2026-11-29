export const technicalChecks = {
  C05: {
    name:"Integridad de adjuntos",
    tests:[
      ["SHA-256 del archivo guardado","La huella calculada coincide con la registrada."],
      ["Comparación de una copia modificada","La huella de la copia difiere de la original."],
    ],
  },
  C12: {
    name:"Transporte HTTPS",
    tests:[
      ["Conexión TLS al dominio público","Se negocia un protocolo TLS y se identifica su suite."],
      ["Identidad del sitio","Se aceptan el nombre del dominio, la cadena y la vigencia del certificado."],
    ],
  },
  C13: {
    name:"Certificados y firma",
    tests:[
      ["X.509 y lista de revocación firmada","Se acepta el original antes de revocarlo y se rechaza el mismo certificado después."],
      ["Reemplazo, vencimiento y confianza","Se acepta el reemplazo con una nueva llave y se rechazan el vencido y el emisor ajeno."],
      ["Firma RSA-PSS","Se acepta el original. Se rechazan el documento modificado y el firmante revocado en la verificación actual."],
    ],
  },
  C14: {
    name:"Intercambio cifrado de un PDF",
    tests:[
      ["RSA-OAEP y AES-256-GCM","El destinatario recupera el PDF con la misma huella SHA-256."],
      ["Llave ajena y sobre alterado","Otra llave privada no puede abrir el sobre. El destinatario rechaza el sobre modificado."],
    ],
  },
} as const;

export type LabControl = "C12" | "C13" | "C14";
export type LabContext = {evaluationId:string; title:string; control:LabControl; checkId:string; canAttach:boolean};

export function isLabControl(value:unknown): value is LabControl {
  return value==="C12" || value==="C13" || value==="C14";
}

export function evaluationControlHref(id:string,control:string) {
  return `/panel/evaluaciones/${id}?control=${control}#control-${control}`;
}
