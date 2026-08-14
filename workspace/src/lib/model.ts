export type Rol = "notificador" | "admin";

export interface Sesion {
  rol: Rol;
  nombre: string;
  id?: string; // notificador id
}

export interface Notificador {
  id: string;
  nombre: string;
  empleado: string;
  creado: number;
}

export type EstatusId = 1 | 2 | 3 | 4 | 5 | 6;

export interface EstatusDef {
  id: EstatusId;
  label: string;
  corto: string;
  hex: string;
  tinte: string;
}

export const ESTATUS: EstatusDef[] = [
  { id: 1, label: "Pago total", corto: "Pago", hex: "#12915a", tinte: "#e2f5ec" },
  { id: 2, label: "No pago", corto: "No pago", hex: "#d92d20", tinte: "#fdeae8" },
  { id: 3, label: "Lote baldío con toma", corto: "Baldío", hex: "#0d9488", tinte: "#def3f1" },
  { id: 4, label: "No localizado", corto: "No loc.", hex: "#5b6b7d", tinte: "#eaeef3" },
  { id: 5, label: "Predio abandonado o deshabitado", corto: "Abandonado", hex: "#d97706", tinte: "#faeedd" },
  { id: 6, label: "Se dejó aviso en puerta", corto: "Aviso", hex: "#0284c7", tinte: "#e0f1fb" },
];

export const estatusDe = (id: EstatusId): EstatusDef => ESTATUS.find((e) => e.id === id)!;

export interface Captura {
  id: string;
  folio: number;
  predio: string; // clave 564523-0
  predioId?: string; // si proviene de una asignación
  estatus: EstatusId;
  notificadorId: string;
  notificadorNombre: string;
  observaciones?: string;
  foto?: string; // evidencia fotográfica (data URL comprimida)
  fecha: string; // ISO
}

/** Predio-vivienda asignado por el administrador a un notificador. */
export interface Predio {
  id: string;
  clave: string; // 564523-0
  notificadorId: string;
  estatus: EstatusId | null; // null = pendiente de visita
  folioUltima?: number;
  actualizado?: string; // ISO de la última captura aplicada
  creado: string;
}

export interface Registro {
  seq: number;
  notificadores: Notificador[];
  capturas: Captura[];
  predios: Predio[];
}

export interface LogEntry {
  id: string;
  ts: number;
  tipo: "evento" | "ok" | "error" | "sistema";
  texto: string;
}

/* ---------- Formatos ---------- */

export const fmtHora = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-MX", { hour12: false });

export const fmtHoraCorta = (ts: number) =>
  new Date(ts).toLocaleTimeString("es-MX", { hour12: false });

export const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-MX", { day: "2-digit", month: "short" });

export const fmtRelativo = (iso: string): string => {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "hace unos segundos";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h ${min % 60 > 0 ? (min % 60) + " min" : ""}`.trim();
  return `hace ${Math.floor(h / 24)} d`;
};

/** Formatea dígitos crudos como clave de predio: 6 dígitos + guion + extensión. */
export const formatearPredio = (digitos: string): string => {
  const d = digitos.replace(/\D/g, "").slice(0, 10);
  return d.length >= 6 ? `${d.slice(0, 6)}-${d.slice(6)}` : d;
};

export const soloDigitos = (valor: string): string => valor.replace(/\D/g, "").slice(0, 10);

/** La clave está completa cuando tiene los 6 dígitos, el guion y al menos 1 de extensión. */
export const claveCompleta = (clave: string): boolean => /^\d{6}-\d{1,4}$/.test(clave);

export const iniciales = (nombre: string): string =>
  nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

export const uid = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
