"use client";

import { useState } from "react";
import { ActionForm } from "./forms";
import { Options } from "./ui";
import { personName, type Process, type Workspace } from "@/lib/view-data";

export function EvaluationForm({
  processes,
  auditors,
  period,
}: {
  processes: Process[];
  auditors: NonNullable<Workspace["auditors"]>;
  period: string;
}) {
  const [process, setProcess] = useState(processes[0]?.id ?? "");
  const area = processes.find(({ id }) => id === process)?.area_id;
  const reviewers = auditors.filter(
    (auditor) => area && auditor.area_ids.includes(area),
  );
  return (
    <ActionForm
      operation="evaluation.create"
      button="Crear evaluación"
      next="/panel/evaluaciones"
      detail
      disabled={!reviewers.length}
    >
      <label className="wide">
        Título
        <input name="title" minLength={3} maxLength={120} required />
      </label>
      <label>
        Proceso
        <select
          name="process_id"
          required
          value={process}
          onChange={(event) => setProcess(event.target.value)}
        >
          <Options items={processes} />
        </select>
      </label>
      <label>
        Período
        <input type="month" name="period" defaultValue={period} required />
      </label>
      <label className="wide">
        Jefatura de Seguridad del área
        <select
          key={area}
          name="auditor_id"
          required
          disabled={!reviewers.length}
          defaultValue=""
        >
          <option value="">
            {reviewers.length
              ? "Selecciona a la persona responsable"
              : "Sin jefatura asignada a esta área"}
          </option>
          <Options
            items={reviewers.map(({ id, name }) => ({
              id,
              name: personName(name),
            }))}
          />
        </select>
      </label>
      {!reviewers.length && (
        <p className="notice warning">
          Administración del sistema debe asignar una cuenta de Jefatura de
          Seguridad al área de este proceso.
        </p>
      )}
    </ActionForm>
  );
}
