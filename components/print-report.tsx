"use client";

export function PrintReport() {
  return (
    <button
      type="button"
      className="button primary"
      onClick={() => window.print()}
    >
      Imprimir / PDF
    </button>
  );
}
