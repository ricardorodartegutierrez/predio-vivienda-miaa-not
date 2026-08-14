import {
  Captura,
  EstatusId,
  LogEntry,
  Notificador,
  Predio,
  Registro,
  Sesion,
  uid,
} from "./model";

const CLAVE_BD = "hidroruta_bd_v2";

/* ---------- Plantilla oficial del organismo ---------- */

const PLANTILLA_NOTIFICADORES: Array<[string, string]> = [
  ["751", "CESAR VIVALDO MARTINEZ ORTEGA"],
  ["756", "BRANDON HUMBERTO ORTIZ CRUZ"],
  ["766", "JOSE ISRAEL JAUREGUI RODRIGUEZ"],
  ["770", "ALEJANDRO CORTES ALVAREZ"],
  ["650", "LUIS ANTONIO DIAZ DE LEON CHIQUITO"],
  ["750", "JORGE ANTONIO AMBROSIO LEMUS"],
  ["771", "JONATAN AMILKAR ACUÑA ALVAREZ"],
  ["799", "JOSE GUADALUPE PEREZ DELGADO"],
  ["64", "IAN MARCELO RODRIGUEZ SANCHEZ"],
  ["665", "FRANCISCO JAVIER URZUA BARBA"],
  ["752", "SANDOR JETZAEL CASTORENA DIAZ"],
  ["772", "JULIO CESAR MELENDEZ CHAVEZ"],
  ["801", "CARLOS ALBERTO BERLANGA LLAMAS"],
  ["1042", "EDER HABACUK SANTANA VILLALOBOS"],
  ["178", "JOSE ADAN LARA BARRON"],
  ["755", "JONATHAN MANUEL JUAREZ DOMINGUEZ"],
  ["758", "MARCO ANOTNIO RUBALCAVA LOPEZ"],
  ["800", "JUAN CARLOS MORALES MORENO"],
  ["754", "JORGE IVAN DELGADO DOMINGUEZ"],
  ["757", "ABNER AZAEL SOLIS DIAZ"],
  ["767", "VICTOR DAMIAN GONZALEZ ALONSO"],
  ["773", "ALFONSO MICHAUS MELENDEZ"],
  ["753", "HÉCTOR DANIEL NIETO RODRIGUEZ"],
];

export const ADMINISTRADORES: Array<{ num: string; nombre: string }> = [
  { num: "768", nombre: "CARLOS JOSE SANTANA AVILA" },
  { num: "1041", nombre: "RICARDO RODARTE GUTIERREZ" },
  { num: "748", nombre: "HÉCTOR FRANCO JIMENEZ" },
];

/** Carga la plantilla oficial una sola vez (idempotente). */
export function asegurarPlantilla(): void {
  const r = cargarBD();
  let cambios = false;
  for (const [num, nombre] of PLANTILLA_NOTIFICADORES) {
    const existe = r.notificadores.some(
      (n) => n.empleado === num || n.nombre.toLowerCase() === nombre.toLowerCase()
    );
    if (!existe) {
      r.notificadores.push({ id: uid(), nombre, empleado: num, creado: Date.now() });
      cambios = true;
    }
  }
  if (cambios) {
    guardarBD(r);
    registrarLog(
      "sistema",
      `Plantilla oficial cargada: ${PLANTILLA_NOTIFICADORES.length} notificadores · ${ADMINISTRADORES.length} administradores`
    );
  }
}
const CLAVE_LOG = "hidroruta_log_v2";
const CLAVE_SESION = "hidroruta_sesion_v2";

const registroVacio = (): Registro => ({
  seq: 0,
  notificadores: [],
  capturas: [],
  predios: [],
});

export function cargarBD(): Registro {
  try {
    const crudo = localStorage.getItem(CLAVE_BD);
    if (!crudo) return registroVacio();
    const r = JSON.parse(crudo) as Registro;
    if (!Array.isArray(r.capturas) || !Array.isArray(r.notificadores) || !Array.isArray(r.predios)) {
      return registroVacio();
    }
    return { ...r, seq: typeof r.seq === "number" ? r.seq : r.capturas.length };
  } catch {
    return registroVacio();
  }
}

export function guardarBD(r: Registro): boolean {
  try {
    localStorage.setItem(CLAVE_BD, JSON.stringify(r));
    return true;
  } catch {
    return false; // cuota de almacenamiento llena
  }
}

/* ---------- Notificadores ---------- */

export function registrarNotificador(nombre: string, empleado?: string): Notificador {
  const r = cargarBD();
  const normalizado = nombre.trim().replace(/\s+/g, " ");
  const existente = r.notificadores.find(
    (n) => n.nombre.toLowerCase() === normalizado.toLowerCase()
  );
  if (existente) return existente;

  const num = String(Math.floor(100 + Math.random() * 900));
  const nuevo: Notificador = {
    id: uid(),
    nombre: normalizado,
    empleado: empleado?.trim() ? empleado.trim() : `EMP-${num}`,
    creado: Date.now(),
  };
  r.notificadores.push(nuevo);
  guardarBD(r);
  return nuevo;
}

/* ---------- Asignación de predios (administrador) ---------- */

export type ResultadoPredio = { ok: true; predio: Predio } | { ok: false; error: string };

export function asignarPredio(clave: string, notificadorId: string): ResultadoPredio {
  const r = cargarBD();
  const duplicado = r.predios.find((p) => p.clave === clave);
  if (duplicado) {
    const n = r.notificadores.find((x) => x.id === duplicado.notificadorId);
    return { ok: false, error: `La clave ${clave} ya está asignada a ${n?.nombre ?? "otro notificador"}.` };
  }
  const predio: Predio = {
    id: uid(),
    clave,
    notificadorId,
    estatus: null,
    creado: new Date().toISOString(),
  };
  r.predios.push(predio);
  if (!guardarBD(r)) return { ok: false, error: "Almacenamiento lleno: no se pudo guardar la asignación." };
  return { ok: true, predio };
}

export function actualizarPredio(
  id: string,
  cambios: { clave?: string; notificadorId?: string }
): ResultadoPredio {
  const r = cargarBD();
  const predio = r.predios.find((p) => p.id === id);
  if (!predio) return { ok: false, error: "El predio ya no existe en la base de datos." };

  if (cambios.clave && cambios.clave !== predio.clave) {
    const duplicado = r.predios.find((p) => p.clave === cambios.clave && p.id !== id);
    if (duplicado) return { ok: false, error: `La clave ${cambios.clave} ya está registrada.` };
    predio.clave = cambios.clave;
  }
  if (cambios.notificadorId && cambios.notificadorId !== predio.notificadorId) {
    predio.notificadorId = cambios.notificadorId;
    // al reasignar, el nuevo notificador parte de pendiente
    predio.estatus = null;
    predio.folioUltima = undefined;
    predio.actualizado = undefined;
  }
  if (!guardarBD(r)) return { ok: false, error: "Almacenamiento lleno: no se pudieron guardar los cambios." };
  return { ok: true, predio };
}

export function eliminarPredio(id: string): void {
  const r = cargarBD();
  r.predios = r.predios.filter((p) => p.id !== id);
  guardarBD(r);
}

/** Quita el archivo completo asignado a un notificador (todos sus predios). */
export function eliminarRutaCompleta(notificadorId: string): number {
  const r = cargarBD();
  const antes = r.predios.length;
  r.predios = r.predios.filter((p) => p.notificadorId !== notificadorId);
  const quitados = antes - r.predios.length;
  if (quitados > 0) guardarBD(r);
  return quitados;
}

/** Asigna un lote de claves (proveniente de Excel) a un notificador. */
export function asignarLote(
  claves: string[],
  notificadorId: string
): { asignados: number; duplicados: number } {
  const r = cargarBD();
  const nuevas: Predio[] = [];
  let duplicados = 0;
  for (const clave of claves) {
    if (r.predios.some((p) => p.clave === clave)) {
      duplicados++;
      continue;
    }
    nuevas.push({ id: uid(), clave, notificadorId, estatus: null, creado: new Date().toISOString() });
  }
  if (nuevas.length > 0) {
    r.predios.push(...nuevas);
    guardarBD(r);
  }
  return { asignados: nuevas.length, duplicados };
}

/* ---------- Capturas (notificador) ---------- */

export interface NuevaCaptura {
  predio: string;
  estatus: EstatusId;
  notificadorId: string;
  notificadorNombre: string;
  observaciones?: string;
  foto?: string; // evidencia fotográfica en base64
}

export function agregarCaptura(datos: NuevaCaptura): Captura | null {
  const r = cargarBD();
  // Un predio-vivienda solo puede capturarse una vez (anti-duplicados).
  if (r.capturas.some((c) => c.predio === datos.predio)) return null;
  r.seq += 1;

  // Si la clave corresponde a un predio asignado, se actualiza su estado.
  const asignado = r.predios.find((p) => p.clave === datos.predio);
  const captura: Captura = {
    id: uid(),
    folio: r.seq,
    predioId: asignado?.id,
    fecha: new Date().toISOString(),
    ...datos,
  };
  if (asignado) {
    asignado.estatus = datos.estatus;
    asignado.folioUltima = r.seq;
    asignado.actualizado = captura.fecha;
  }

  r.capturas.push(captura);
  if (!guardarBD(r)) return null; // cuota llena (fotos muy pesadas)
  return captura;
}

/** Recalcula el estado de un predio asignado según su captura más reciente. */
function recalcularPredio(r: Registro, predioId: string): void {
  const p = r.predios.find((x) => x.id === predioId);
  if (!p) return;
  const caps = r.capturas
    .filter((c) => c.predioId === predioId)
    .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
  if (caps.length > 0) {
    p.estatus = caps[0].estatus;
    p.folioUltima = caps[0].folio;
    p.actualizado = caps[0].fecha;
  } else {
    p.estatus = null;
    p.folioUltima = undefined;
    p.actualizado = undefined;
  }
}

export function eliminarCaptura(id: string): void {
  const r = cargarBD();
  const objetivo = r.capturas.find((c) => c.id === id);
  r.capturas = r.capturas.filter((c) => c.id !== id);
  if (objetivo?.predioId) recalcularPredio(r, objetivo.predioId);
  guardarBD(r);
}

export function actualizarCaptura(
  id: string,
  cambios: { estatus?: EstatusId; observaciones?: string }
): Captura | null {
  const r = cargarBD();
  const c = r.capturas.find((x) => x.id === id);
  if (!c) return null;
  if (cambios.estatus !== undefined) c.estatus = cambios.estatus;
  if (cambios.observaciones !== undefined) c.observaciones = cambios.observaciones || undefined;
  if (c.predioId) recalcularPredio(r, c.predioId);
  guardarBD(r);
  return c;
}

export function exportarJSON(): void {
  const r = cargarBD();
  const blob = new Blob([JSON.stringify(r, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `hidroruta-base-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ---------- Bitácora del servidor ---------- */

export function leerLogs(): LogEntry[] {
  try {
    const crudo = localStorage.getItem(CLAVE_LOG);
    return crudo ? (JSON.parse(crudo) as LogEntry[]) : [];
  } catch {
    return [];
  }
}

export function registrarLog(tipo: LogEntry["tipo"], texto: string): LogEntry {
  const logs = leerLogs();
  const entrada: LogEntry = { id: uid(), ts: Date.now(), tipo, texto };
  logs.push(entrada);
  const recortado = logs.slice(-140);
  localStorage.setItem(CLAVE_LOG, JSON.stringify(recortado));
  return entrada;
}

export function limpiarLogs(): void {
  localStorage.setItem(CLAVE_LOG, JSON.stringify([]));
}

/* ---------- Sesión (por pestaña) ---------- */

export function cargarSesion(): Sesion | null {
  try {
    const crudo = sessionStorage.getItem(CLAVE_SESION);
    return crudo ? (JSON.parse(crudo) as Sesion) : null;
  } catch {
    return null;
  }
}

export function guardarSesion(s: Sesion): void {
  sessionStorage.setItem(CLAVE_SESION, JSON.stringify(s));
}

export function borrarSesion(): void {
  sessionStorage.removeItem(CLAVE_SESION);
}
