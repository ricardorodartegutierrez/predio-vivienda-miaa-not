import * as XLSX from "xlsx";
import { Captura, Notificador, Predio, estatusDe } from "./model";

/**
 * Genera el archivo Excel de la ruta de un notificador:
 * los mismos predios asignados, ahora con los campos
 * NOTIFICADOR y RESULTADO (los 6 tipos de brigada).
 */
export function exportarRutaExcel(params: {
  notificador: Notificador;
  predios: Predio[];
  capturas: Captura[];
}): string {
  const { notificador, predios, capturas } = params;

  const filas = predios.map((p) => {
    const cap = capturas
      .filter((c) => c.predioId === p.id)
      .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())[0];
    return {
      "Predio-Vivienda": p.clave,
      Notificador: notificador.nombre,
      "No. Empleado": notificador.empleado,
      Resultado: p.estatus === null ? "PENDIENTE" : estatusDe(p.estatus).label,
      "No. Resultado": p.estatus ?? "",
      Folio: cap ? `#${String(cap.folio).padStart(4, "0")}` : "",
      "Fecha y hora": cap ? cap.fecha.replace("T", " ").slice(0, 19) : "",
      Observaciones: cap?.observaciones ?? "",
    };
  });

  const hoja = XLSX.utils.json_to_sheet(filas);
  hoja["!cols"] = [
    { wch: 14 },
    { wch: 30 },
    { wch: 12 },
    { wch: 30 },
    { wch: 11 },
    { wch: 9 },
    { wch: 20 },
    { wch: 40 },
  ];

  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, hoja, "Ruta");

  const limpio = notificador.nombre
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const nombreArchivo = `ruta-${notificador.empleado}-${limpio}.xlsx`;
  XLSX.writeFile(libro, nombreArchivo);
  return nombreArchivo;
}
