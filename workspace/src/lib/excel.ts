import * as XLSX from "xlsx";

export interface ResultadoExcel {
  nombre: string;
  hojas: number;
  celdas: number;
  claves: string[];
}

/**
 * Convierte el valor de una celda en una clave de predio-vivienda
 * con formato 564523-0 cuando es posible.
 * Acepta "564523-0", "564523 0", "564523.0" o el número corrido 5645230.
 */
export function normalizarClave(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  const s = String(valor).trim().toUpperCase().replace(/[\s'"´`]/g, "");
  if (!s) return null;
  let m = s.match(/^(\d{6})[-–_/.](\d+)$/);
  if (m) return `${m[1]}-${m[2]}`;
  m = s.match(/^(\d{7,10})$/);
  if (m) return `${s.slice(0, 6)}-${s.slice(6)}`;
  return null;
}

/** Lee un archivo Excel/CSV y extrae todas las claves de predio-vivienda. */
export async function procesarArchivoExcel(archivo: File): Promise<ResultadoExcel> {
  const buffer = await archivo.arrayBuffer();
  const libro = XLSX.read(buffer, { type: "array" });
  const claves = new Set<string>();
  let celdas = 0;

  for (const nombreHoja of libro.SheetNames) {
    const hoja = libro.Sheets[nombreHoja];
    const filas = XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1, defval: "" });
    for (const fila of filas) {
      for (const celda of fila) {
        if (celda === "" || celda === null || celda === undefined) continue;
        celdas++;
        const clave = normalizarClave(celda);
        if (clave) claves.add(clave);
      }
    }
  }

  return { nombre: archivo.name, hojas: libro.SheetNames.length, celdas, claves: [...claves] };
}
