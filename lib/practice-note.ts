export type PracticeResult = { label: string; passed: boolean };

export function practiceNote(control: string, results: PracticeResult[] = []) {
  const intro =
    control === "C09"
      ? "El analista documental registró el análisis. Jefatura de Seguridad revisa las valoraciones y el plan."
      : "Registro de práctica " +
        control +
        ". Reproduce la prueba antes de emitir el veredicto.";
  const lines = results.map(
    (result) =>
      (result.passed ? "[OK] " : "[FALLO] ") +
      result.label.replace(/\s+/g, " ").trim(),
  );
  const note = [intro, ...lines].join("\n");
  if (note.length > 1200)
    throw new Error("El resumen de las pruebas supera el tamaño permitido.");
  return note;
}

export function readPracticeNote(note: string) {
  const [intro, ...lines] = note.split(/\r?\n/);
  if (!intro.startsWith("Registro de práctica ") || !lines.length) return null;
  const results: PracticeResult[] = [];
  for (const line of lines) {
    const match = /^\[(OK|FALLO)\] (.+)$/.exec(line);
    if (!match) return null;
    results.push({ label: match[2], passed: match[1] === "OK" });
  }
  return results;
}
