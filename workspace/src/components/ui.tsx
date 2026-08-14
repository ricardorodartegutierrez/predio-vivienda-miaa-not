import { useEffect, useState } from "react";
import { EstatusDef, iniciales } from "../lib/model";

/* ================= Iconos (SVG inline) ================= */

const TRAZOS: Record<string, React.ReactNode> = {
  gota: <path d="M12 2.7 6.5 9.6a7 7 0 1 0 11 0Z" />,
  pin: (
    <>
      <path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
  casa: (
    <>
      <path d="m3 11 9-8 9 8" />
      <path d="M5 10v10h14V10" />
      <path d="M10 20v-6h4v6" />
    </>
  ),
  torre: (
    <>
      <circle cx="12" cy="8" r="2" />
      <path d="M12 10v11M8 21h8" />
      <path d="M7.5 12.5a6.5 6.5 0 0 1 0-9M16.5 3.5a6.5 6.5 0 0 1 0 9" />
    </>
  ),
  terminal: (
    <>
      <path d="m5 7 5 5-5 5M12 19h7" />
      <rect x="2" y="3" width="20" height="18" rx="2" />
    </>
  ),
  copiar: (
    <>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </>
  ),
  check: <path d="m4 12.5 5 5L20 6.5" />,
  salir: (
    <>
      <path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" />
      <path d="m16 17 5-5-5-5M21 12H9" />
    </>
  ),
  basura: (
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
  ),
  buscar: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </>
  ),
  usuario: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
    </>
  ),
  escudo: (
    <>
      <path d="M12 2 4.5 5v6c0 5 3.2 8.7 7.5 11 4.3-2.3 7.5-6 7.5-11V5Z" />
      <path d="m9 11.5 2 2 4-4.5" />
    </>
  ),
  descargar: (
    <>
      <path d="M12 3v12m0 0 4.5-4.5M12 15 7.5 10.5" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </>
  ),
  rayo: <path d="M13 2 4 14h6l-1 8 9-12h-6Z" />,
  ruta: (
    <>
      <circle cx="6" cy="19" r="2.5" />
      <circle cx="18" cy="5" r="2.5" />
      <path d="M8.5 19H15a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h6.5" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  codigo: <path d="m8 6-6 6 6 6M16 6l6 6-6 6" />,
  lapiz: (
    <>
      <path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
    </>
  ),
  asignar: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M19 8v6M22 11h-6" />
    </>
  ),
  reloj: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </>
  ),
  camara: (
    <>
      <path d="M4 8h2.6l1.6-2.6a1 1 0 0 1 .9-.4h5.8a1 1 0 0 1 .9.4L17.4 8H20a1.5 1.5 0 0 1 1.5 1.5V19a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 19V9.5A1.5 1.5 0 0 1 4 8Z" />
      <circle cx="12" cy="14" r="3.6" />
    </>
  ),
  foto: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2" />
      <circle cx="9" cy="10" r="1.7" />
      <path d="m5.5 18.5 4.5-4.5 2.8 2.8 3.2-3.2 3.5 3.5" />
    </>
  ),
  trofeo: (
    <>
      <path d="M8 4h8v5.5a4 4 0 0 1-8 0Z" />
      <path d="M8 5.5H5A1.5 1.5 0 0 0 3.5 7a3.75 3.75 0 0 0 3.8 3.7M16 5.5h3A1.5 1.5 0 0 1 20.5 7a3.75 3.75 0 0 1-3.8 3.7" />
      <path d="M12 13.5V17M8.5 21h7M9.5 21v-1.5a2.5 2.5 0 0 1 5 0V21" />
    </>
  ),
  candado: (
    <>
      <rect x="5" y="11" width="14" height="9.5" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3M12 15v2.5" />
    </>
  ),
  subir: (
    <>
      <path d="M12 15.5V4m0 0 4.2 4.2M12 4 7.8 8.2" />
      <path d="M4 15.5V19a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-3.5" />
    </>
  ),
  hoja: (
    <>
      <path d="M14 2.5H6.5A1.5 1.5 0 0 0 5 4v16a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 20V7.5Z" />
      <path d="M14 2.5V7.5H19M9 12.5h6M9 16h4" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  grafica: <path d="M4 20V10M10 20V4M16 20v-8M21 20H3" />,
};

export function Icono({
  nombre,
  className = "w-5 h-5",
  strokeWidth = 1.9,
}: {
  nombre: keyof typeof TRAZOS | string;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {TRAZOS[nombre] ?? TRAZOS.info}
    </svg>
  );
}

/* ================= Marca ================= */

export function Marca({ claro = false, compacto = false }: { claro?: boolean; compacto?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div
        className={`grid place-items-center rounded-md ${compacto ? "w-9 h-9" : "w-11 h-11"} bg-azul-500 text-white shadow-[0_6px_18px_rgba(27,93,224,0.4)]`}
      >
        <Icono nombre="gota" className={compacto ? "w-5 h-5" : "w-6 h-6"} strokeWidth={2.2} />
      </div>
      <div className="leading-none">
        <p
          className={`font-display uppercase tracking-tight ${compacto ? "text-xl" : "text-2xl"} font-extrabold ${
            claro ? "text-white" : "text-tinta"
          }`}
        >
          Hidro<span className="text-azul-400">ruta</span>
        </p>
        {!compacto && (
          <p className={`text-[10px] font-mono uppercase tracking-[0.22em] mt-1 ${claro ? "text-azul-300" : "text-marino-600"}`}>
            Notificación en campo
          </p>
        )}
      </div>
    </div>
  );
}

/* ================= Reloj vivo ================= */

export function RelojVivo({ claro = false }: { claro?: boolean }) {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAhora(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className={`text-right leading-tight ${claro ? "text-gris-100" : "text-tinta"}`}>
      <p className="font-mono font-semibold text-sm tabular-nums">
        {ahora.toLocaleTimeString("es-MX", { hour12: false })}
      </p>
      <p className={`text-[10px] uppercase tracking-wider ${claro ? "text-gris-400" : "text-marino-600"}`}>
        {ahora.toLocaleDateString("es-MX", { day: "2-digit", month: "short", weekday: "short" })}
      </p>
    </div>
  );
}

/* ================= Indicador en línea ================= */

export function SelloEnVivo({ claro = false }: { claro?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-[0.18em] ${
        claro ? "bg-[#401512] text-[#ff9a8a]" : "bg-[#fdeae8] text-[#d92d20]"
      }`}
    >
      <span className="relative flex w-2 h-2">
        <span className="absolute inline-flex w-full h-full rounded-full bg-[#d92d20] opacity-60 animate-ping" />
        <span className="relative inline-flex w-2 h-2 rounded-full bg-[#d92d20]" />
      </span>
      En vivo
    </span>
  );
}

export function PuntoEnLinea({ etiqueta = "En línea" }: { etiqueta?: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-[#1c4634] bg-[#0c2e20] px-3 py-1 text-[11px] font-mono uppercase tracking-wider text-[#5fd69a]">
      <span className="w-2 h-2 rounded-full bg-[#34c77b] anim-pulso-vivo" />
      {etiqueta}
    </span>
  );
}

/* ================= Avatar ================= */

export function Avatar({ nombre, tamano = "md" }: { nombre: string; tamano?: "sm" | "md" }) {
  return (
    <div
      className={`grid place-items-center rounded-md font-display font-bold text-white shrink-0 bg-gradient-to-br from-marino-600 to-marino-800 ring-1 ring-white/20 ${
        tamano === "sm" ? "w-8 h-8 text-sm" : "w-10 h-10 text-lg"
      }`}
    >
      {iniciales(nombre)}
    </div>
  );
}

/* ================= Insignia de estatus ================= */

export function InsigniaEstatus({ e, corto = false }: { e: EstatusDef; corto?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[10.5px] font-mono font-semibold uppercase tracking-wide whitespace-nowrap"
      style={{ backgroundColor: e.tinte, color: e.hex, boxShadow: `inset 0 0 0 1px ${e.hex}33` }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: e.hex }} />
      {corto ? e.corto : e.label}
    </span>
  );
}

export function InsigniaPendiente() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[10.5px] font-mono font-semibold uppercase tracking-wide whitespace-nowrap bg-gris-200 text-marino-600 shadow-[inset_0_0_0_1px_rgba(18,32,58,0.15)]">
      <span className="w-1.5 h-1.5 rounded-full bg-gris-400 anim-parpadeo" />
      Pendiente
    </span>
  );
}

/* ================= Toasts ================= */

export interface Toast {
  id: number;
  mensaje: string;
  tono: "ok" | "error" | "info";
}

let contadorToast = 0;
const oyentesToast = new Set<(t: Toast) => void>();

export function avisar(mensaje: string, tono: Toast["tono"] = "ok"): void {
  const t: Toast = { id: ++contadorToast, mensaje, tono };
  oyentesToast.forEach((fn) => fn(t));
}

export function ToastHost() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const fn = (t: Toast) => {
      setToasts((prev) => [...prev.slice(-3), t]);
      setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== t.id)), 3400);
    };
    oyentesToast.add(fn);
    return () => {
      oyentesToast.delete(fn);
    };
  }, []);

  const borde = { ok: "border-[#12915a]", error: "border-[#d92d20]", info: "border-azul-400" };
  const colorIcono = { ok: "text-[#5fd69a]", error: "text-[#ff8a80]", info: "text-azul-300" };
  const icono = { ok: "check", error: "info", info: "rayo" } as const;

  return (
    <div className="fixed top-4 right-4 z-[80] flex flex-col gap-2 items-end pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`anim-toast pointer-events-auto flex items-center gap-2.5 bg-marino-900 text-gris-50 pl-3 pr-4 py-2.5 rounded-md shadow-2xl border-l-4 ${borde[t.tono]}`}
        >
          <span className={colorIcono[t.tono]}>
            <Icono nombre={icono[t.tono]} className="w-[18px] h-[18px] shrink-0" />
          </span>
          <p className="text-sm font-medium text-gris-100">{t.mensaje}</p>
        </div>
      ))}
    </div>
  );
}

/* ================= Visor de evidencia fotográfica ================= */

export interface FotoVisor {
  src: string;
  titulo: string;
  sub?: string;
}

export function LightboxFoto({ foto, onCerrar }: { foto: FotoVisor; onCerrar: () => void }) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [onCerrar]);

  return (
    <div
      className="fixed inset-0 z-[75] grid place-items-center bg-marino-950/85 backdrop-blur-sm px-4 py-8 anim-aparecer"
      onClick={onCerrar}
      role="dialog"
      aria-label={foto.titulo}
    >
      <figure className="anim-modal max-w-3xl w-full" onClick={(e) => e.stopPropagation()}>
        <img
          src={foto.src}
          alt={foto.titulo}
          className="w-full max-h-[74vh] object-contain rounded-lg border border-white/15 shadow-2xl bg-marino-900"
        />
        <figcaption className="mt-3 flex items-center justify-between gap-3">
          <div>
            <p className="font-mono font-semibold text-gris-100">{foto.titulo}</p>
            {foto.sub && <p className="text-[12px] font-mono text-gris-400 mt-0.5">{foto.sub}</p>}
          </div>
          <button
            onClick={onCerrar}
            className="rounded-md bg-white/10 hover:bg-white/20 px-3.5 py-1.5 text-[11px] font-mono uppercase tracking-wider text-gris-100 transition-all active:scale-95"
          >
            Cerrar
          </button>
        </figcaption>
      </figure>
    </div>
  );
}
