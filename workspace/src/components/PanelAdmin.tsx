import { useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Captura,
  ESTATUS,
  EstatusId,
  LogEntry,
  Notificador,
  Predio,
  Registro,
  Sesion,
  claveCompleta,
  estatusDe,
  fmtHora,
  fmtHoraCorta,
  fmtRelativo,
} from "../lib/model";
import {
  actualizarCaptura,
  actualizarPredio,
  asignarLote,
  borrarSesion,
  cargarBD,
  eliminarCaptura,
  eliminarPredio,
  eliminarRutaCompleta,
  exportarJSON,
  leerLogs,
  limpiarLogs,
  registrarLog,
} from "../lib/db";
import { exportarRutaExcel } from "../lib/rutaExcel";
import { ResultadoExcel, procesarArchivoExcel } from "../lib/excel";
import { socket } from "../lib/socket";
import CampoPredio from "./CampoPredio";
import {
  Avatar,
  FotoVisor,
  Icono,
  InsigniaEstatus,
  InsigniaPendiente,
  LightboxFoto,
  Marca,
  PuntoEnLinea,
  RelojVivo,
  SelloEnVivo,
  avisar,
} from "./ui";

/* ================= Código de integración (servidor real) ================= */

const CODIGO_SERVER = `const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*"
  }
});

io.on("connection", socket => {
  console.log("Cliente conectado");

  socket.on("datos-dispositivo", datos => {
    console.log("Datos recibidos:", datos);

    io.emit("datos-actualizados", datos);
  });
});

server.listen(3000, () => {
  console.log("Servidor en http://localhost:3000");
});`;

const CODIGO_EMISOR = `<script src="/socket.io/socket.io.js"></script>

<script>
const socket = io();

setInterval(() => {
  socket.emit("datos-dispositivo", {
    temperatura: Math.random() * 40,
    fecha: new Date().toISOString()
  });
}, 1000);
</script>`;

const CODIGO_RECEPTOR = `<script src="/socket.io/socket.io.js"></script>

<div id="resultado"></div>

<script>
const socket = io();

socket.on("datos-actualizados", datos => {
  document.getElementById("resultado").textContent =
    \`Temperatura: \${datos.temperatura}\`;
});
</script>`;

const TABS_CODIGO = [
  { id: "server.js", codigo: CODIGO_SERVER },
  { id: "emisor.html", codigo: CODIGO_EMISOR },
  { id: "receptor.html", codigo: CODIGO_RECEPTOR },
] as const;

/* ================= Pestañas ================= */

type TabId = "dashboard" | "asignaciones" | "trabajos" | "ranking" | "vivo";

const TABS: Array<{ id: TabId; label: string; icono: string }> = [
  { id: "dashboard", label: "Dashboard", icono: "grafica" },
  { id: "asignaciones", label: "Asignaciones", icono: "asignar" },
  { id: "trabajos", label: "Trabajos", icono: "usuario" },
  { id: "ranking", label: "Ranking", icono: "trofeo" },
  { id: "vivo", label: "Supervisión en vivo", icono: "torre" },
];

type FiltroRanking = "todos" | "completos" | "pendientes" | "sinruta";

/* ================= Panel ================= */

export default function PanelAdmin({ sesion, onLogout }: { sesion: Sesion; onLogout: () => void }) {
  const [bd, setBd] = useState<Registro>(() => cargarBD());
  const [logs, setLogs] = useState<LogEntry[]>(() => leerLogs());
  const [tab, setTab] = useState<TabId>(
    () => (sessionStorage.getItem("hidroruta_tab") as TabId) || "dashboard"
  );

  // Lote Excel
  const [archivos, setArchivos] = useState<ResultadoExcel[]>([]);
  const [procesando, setProcesando] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [notifLote, setNotifLote] = useState("");
  const [errorLote, setErrorLote] = useState<string | null>(null);
  const inputExcelRef = useRef<HTMLInputElement>(null);

  // Trabajos
  const [fTrabajos, setFTrabajos] = useState("");
  const [expandido, setExpandido] = useState<string | null>(null);

  // Ranking
  const [fRanking, setFRanking] = useState<FiltroRanking>("todos");

  // Predios
  const [fPredios, setFPredios] = useState("todos");
  const [borrarPredioId, setBorrarPredioId] = useState<string | null>(null);

  // Edición
  const [editando, setEditando] = useState<Predio | null>(null);
  const [claveEdit, setClaveEdit] = useState("");
  const [notifEdit, setNotifEdit] = useState("");
  const [errorEdit, setErrorEdit] = useState<string | null>(null);

  // Capturas
  const [fNotif, setFNotif] = useState("todos");
  const [fEstatus, setFEstatus] = useState("todos");
  const [fTexto, setFTexto] = useState("");

  // Búsqueda de predios asignados
  const [buscarPredio, setBuscarPredio] = useState("");

  // Borrar archivo completo (ruta) de un notificador
  const [borrarRutaId, setBorrarRutaId] = useState<string | null>(null);

  // Edición / baja de capturas
  const [editarCap, setEditarCap] = useState<Captura | null>(null);
  const [capEstatus, setCapEstatus] = useState<EstatusId>(1);
  const [capObs, setCapObs] = useState("");
  const [borrarCapId, setBorrarCapId] = useState<string | null>(null);

  // Varios
  const [foto, setFoto] = useState<FotoVisor | null>(null);
  const [tabCodigo, setTabCodigo] = useState<string>("server.js");
  const [copiado, setCopiado] = useState<string | null>(null);
  const consolaRef = useRef<HTMLDivElement>(null);

  const refrescar = () => {
    setBd(cargarBD());
    setLogs(leerLogs());
  };

  useEffect(() => {
    const off = socket.on("datos-actualizados", refrescar);
    const off2 = socket.on("captura-eliminada", refrescar);
    const alVer = () => {
      if (!document.hidden) refrescar();
    };
    window.addEventListener("storage", refrescar);
    window.addEventListener("focus", refrescar);
    document.addEventListener("visibilitychange", alVer);
    const t = setInterval(refrescar, 1500);
    return () => {
      off();
      off2();
      window.removeEventListener("storage", refrescar);
      window.removeEventListener("focus", refrescar);
      document.removeEventListener("visibilitychange", alVer);
      clearInterval(t);
    };
  }, []);

  useEffect(() => {
    const el = consolaRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logs]);

  const cambiarTab = (t: TabId) => {
    setTab(t);
    sessionStorage.setItem("hidroruta_tab", t);
  };

  /* ---------- Métricas y derivados ---------- */

  const hoy = useMemo(() => {
    const inicio = new Date();
    inicio.setHours(0, 0, 0, 0);
    return bd.capturas.filter((c) => new Date(c.fecha).getTime() >= inicio.getTime()).length;
  }, [bd]);

  const pendientesGlobal = bd.predios.filter((p) => p.estatus === null).length;

  const conteoGlobal = useMemo(() => {
    const m = new Map<EstatusId, number>();
    bd.capturas.forEach((c) => m.set(c.estatus, (m.get(c.estatus) ?? 0) + 1));
    return m;
  }, [bd]);

  const porNotificador = useMemo(() => {
    return bd.notificadores.map((n) => {
      const caps = bd.capturas.filter((c) => c.notificadorId === n.id);
      const asignados = bd.predios.filter((p) => p.notificadorId === n.id);
      const conteo = new Map<EstatusId, number>();
      caps.forEach((c) => conteo.set(c.estatus, (conteo.get(c.estatus) ?? 0) + 1));
      const ultima = caps.reduce<string | null>(
        (acc, c) => (acc === null || new Date(c.fecha) > new Date(acc) ? c.fecha : acc),
        null
      );
      const hechos = asignados.filter((p) => p.estatus !== null).length;
      const pct = asignados.length > 0 ? Math.round((hechos / asignados.length) * 100) : 0;
      return { n, total: caps.length, asignados, hechos, pct, conteo, ultima };
    });
  }, [bd]);

  const rankingOrdenado = useMemo(
    () =>
      porNotificador
        .filter((f) => f.asignados.length > 0)
        .sort(
          (a, b) =>
            b.pct - a.pct || b.hechos - a.hechos || a.n.nombre.localeCompare(b.n.nombre, "es")
        ),
    [porNotificador]
  );

  const sinRuta = useMemo(
    () => porNotificador.filter((f) => f.asignados.length === 0).sort((a, b) => a.n.nombre.localeCompare(b.n.nombre, "es")),
    [porNotificador]
  );

  const completos = rankingOrdenado.filter((f) => f.pct === 100).length;
  const enProgreso = rankingOrdenado.filter((f) => f.pct < 100).length;

  const trabajosVisibles = useMemo(() => {
    const q = fTrabajos.trim().toLowerCase();
    return porNotificador
      .filter((f) =>
        q ? f.n.nombre.toLowerCase().includes(q) || f.n.empleado.includes(q) : true
      )
      .sort((a, b) => b.asignados.length - a.asignados.length || a.n.nombre.localeCompare(b.n.nombre, "es"));
  }, [porNotificador, fTrabajos]);

  // Lote Excel
  const existentes = useMemo(() => new Set(bd.predios.map((p) => p.clave)), [bd]);
  const clavesUnicas = useMemo(() => {
    const s = new Set<string>();
    archivos.forEach((a) => a.claves.forEach((c) => s.add(c)));
    return [...s];
  }, [archivos]);
  const clavesNuevas = useMemo(() => clavesUnicas.filter((c) => !existentes.has(c)), [clavesUnicas, existentes]);
  const clavesRepetidas = clavesUnicas.length - clavesNuevas.length;

  const prediosVisibles = useMemo(
    () =>
      bd.predios
        .filter((p) => (fPredios === "todos" ? true : p.notificadorId === fPredios))
        .sort((a, b) => {
          if ((a.estatus === null) !== (b.estatus === null)) return a.estatus === null ? -1 : 1;
          return new Date(b.creado).getTime() - new Date(a.creado).getTime();
        }),
    [bd, fPredios]
  );

  const capturasFiltradas = useMemo(
    () =>
      bd.capturas
        .filter((c) => (fNotif === "todos" ? true : c.notificadorId === fNotif))
        .filter((c) => (fEstatus === "todos" ? true : c.estatus === Number(fEstatus)))
        .filter((c) => (fTexto.trim() ? c.predio.includes(fTexto.trim()) : true))
        .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime()),
    [bd, fNotif, fEstatus, fTexto]
  );

  const ultimaActividad = bd.capturas.reduce<string | null>(
    (acc, c) => (acc === null || new Date(c.fecha) > new Date(acc) ? c.fecha : acc),
    null
  );

  // Feed de transmisión en vivo (celular → tablero), derivado de la bitácora
  const feedVivo = useMemo(
    () => logs.filter((l) => l.tipo !== "sistema").slice(-16).reverse(),
    [logs]
  );

  // Búsqueda de predio asignado (con o sin guion)
  const resultadosPredio = useMemo(() => {
    const q = buscarPredio.trim();
    if (q.length < 3) return [];
    const qDigitos = q.replace(/\D/g, "");
    return bd.predios
      .filter((p) => {
        const claveDigitos = p.clave.replace("-", "");
        return claveDigitos.includes(qDigitos) || p.clave.includes(q);
      })
      .sort((a, b) => a.clave.localeCompare(b.clave))
      .slice(0, 14);
  }, [bd, buscarPredio]);

  /* ---------- Datos para el dashboard ---------- */

  const donutEstatus = useMemo(
    () =>
      ESTATUS.map((e) => ({
        name: e.corto,
        value: conteoGlobal.get(e.id) ?? 0,
        hex: e.hex,
        id: e.id,
      })).filter((d) => d.value > 0),
    [conteoGlobal]
  );

  const barrasNotificador = useMemo(
    () =>
      porNotificador
        .filter((f) => f.total > 0 || f.asignados.length > 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, 10)
        .map((f) => ({
          nombre: `${f.n.nombre.split(" ")[0]} ${f.n.nombre.split(" ")[1]?.[0] ?? ""}.`,
          capturas: f.total,
          asignados: f.asignados.length,
        })),
    [porNotificador]
  );

  const serieHoras = useMemo(() => {
    if (bd.capturas.length === 0) return [];
    const m = new Map<string, number>();
    bd.capturas.forEach((c) => {
      const h = `${String(new Date(c.fecha).getHours()).padStart(2, "0")}:00`;
      m.set(h, (m.get(h) ?? 0) + 1);
    });
    return [...m.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([hora, capturas]) => ({ hora, capturas }));
  }, [bd]);

  const progresoRutas = useMemo(
    () =>
      porNotificador
        .filter((f) => f.asignados.length > 0)
        .sort((a, b) => b.pct - a.pct || b.hechos - a.hechos)
        .slice(0, 8),
    [porNotificador]
  );

  const avanceGlobal = bd.predios.length > 0
    ? Math.round(((bd.predios.length - pendientesGlobal) / bd.predios.length) * 100)
    : 0;

  /* ---------- Acciones ---------- */

  const procesarArchivos = async (lista: FileList | File[]) => {
    const entrada = Array.from(lista).filter(
      (f) => /\.(xlsx|xls|csv)$/i.test(f.name) || f.type.includes("sheet") || f.type.includes("excel")
    );
    if (entrada.length === 0) {
      avisar("Selecciona archivos Excel (.xlsx, .xls) o CSV", "error");
      return;
    }
    setProcesando(true);
    setErrorLote(null);
    const nuevos: ResultadoExcel[] = [];
    for (const f of entrada) {
      try {
        nuevos.push(await procesarArchivoExcel(f));
      } catch (e) {
        avisar(`${f.name}: ${e instanceof Error ? e.message : "no se pudo leer"}`, "error");
      }
    }
    setArchivos((prev) => {
      const nombres = new Set(prev.map((a) => a.nombre));
      return [...prev, ...nuevos.filter((a) => !nombres.has(a.nombre))];
    });
    setProcesando(false);
    if (nuevos.length > 0) avisar(`${nuevos.length} archivo(s) procesado(s)`, "info");
  };

  const asignarAhora = () => {
    setErrorLote(null);
    if (clavesNuevas.length === 0) {
      setErrorLote("No hay claves nuevas por asignar: sube archivos Excel con claves válidas (564523-0).");
      return;
    }
    if (!notifLote) {
      setErrorLote("Selecciona el notificador que recibirá los predios.");
      return;
    }
    const n = bd.notificadores.find((x) => x.id === notifLote);
    const res = asignarLote(clavesNuevas, notifLote);
    registrarLog(
      "evento",
      `Lote Excel: ${res.asignados} predios → ${n?.nombre ?? ""} (${res.duplicados} repetidos ignorados)`
    );
    socket.emit("datos-dispositivo", {
      accion: "asignacion-lote",
      cantidad: res.asignados,
      notificadorNombre: n?.nombre,
    });
    avisar(`${res.asignados} predios asignados a ${n?.nombre ?? "notificador"}`, "ok");
    setArchivos([]);
    refrescar();
  };

  const abrirEdicion = (p: Predio) => {
    setEditando(p);
    setClaveEdit(p.clave);
    setNotifEdit(p.notificadorId);
    setErrorEdit(null);
  };

  const guardarEdicion = () => {
    if (!editando) return;
    setErrorEdit(null);
    if (!claveCompleta(claveEdit)) {
      setErrorEdit("La clave debe tener 6 dígitos + guion + extensión.");
      return;
    }
    const res = actualizarPredio(editando.id, {
      clave: claveEdit !== editando.clave ? claveEdit : undefined,
      notificadorId: notifEdit !== editando.notificadorId ? notifEdit : undefined,
    });
    if (!res.ok) {
      setErrorEdit(res.error);
      return;
    }
    const n = bd.notificadores.find((x) => x.id === notifEdit);
    registrarLog("evento", `Predio modificado: ${editando.clave} → ${claveEdit} (${n?.nombre ?? ""})`);
    socket.emit("datos-dispositivo", { accion: "modificacion", predio: claveEdit, notificadorNombre: n?.nombre });
    avisar(`Predio actualizado: ${claveEdit}`, "ok");
    setEditando(null);
    refrescar();
  };

  const quitarPredio = (p: Predio) => {
    if (borrarPredioId !== p.id) {
      setBorrarPredioId(p.id);
      setTimeout(() => setBorrarPredioId((a) => (a === p.id ? null : a)), 2600);
      return;
    }
    eliminarPredio(p.id);
    registrarLog("sistema", `Asignación eliminada: ${p.clave} (${nombreDe(p.notificadorId)})`);
    socket.emit("datos-dispositivo", { accion: "baja", predio: p.clave });
    avisar(`Asignación ${p.clave} eliminada`, "info");
    setBorrarPredioId(null);
    refrescar();
  };

  const quitarRuta = (n: Notificador) => {
    if (borrarRutaId !== n.id) {
      setBorrarRutaId(n.id);
      setTimeout(() => setBorrarRutaId((a) => (a === n.id ? null : a)), 3200);
      return;
    }
    const quitados = eliminarRutaCompleta(n.id);
    registrarLog("sistema", `Ruta completa retirada: ${n.nombre} (${quitados} predios)`);
    socket.emit("datos-dispositivo", { accion: "baja-ruta", notificadorNombre: n.nombre, cantidad: quitados });
    avisar(`Archivo completo de ${n.nombre} retirado · ${quitados} predios`, "info");
    setBorrarRutaId(null);
    refrescar();
  };

  const abrirEdicionCaptura = (c: Captura) => {
    setEditarCap(c);
    setCapEstatus(c.estatus);
    setCapObs(c.observaciones ?? "");
  };

  const guardarEdicionCaptura = () => {
    if (!editarCap) return;
    actualizarCaptura(editarCap.id, {
      estatus: capEstatus,
      observaciones: capObs.trim(),
    });
    registrarLog(
      "evento",
      `Captura #${editarCap.folio} modificada: ${editarCap.predio} → ${estatusDe(capEstatus).label}`
    );
    socket.emit("datos-dispositivo", { accion: "edicion-captura", folio: editarCap.folio, predio: editarCap.predio });
    avisar(`Captura #${String(editarCap.folio).padStart(4, "0")} actualizada`, "ok");
    setEditarCap(null);
    refrescar();
  };

  const quitarCaptura = (c: Captura) => {
    if (borrarCapId !== c.id) {
      setBorrarCapId(c.id);
      setTimeout(() => setBorrarCapId((a) => (a === c.id ? null : a)), 2600);
      return;
    }
    eliminarCaptura(c.id);
    registrarLog("sistema", `Captura #${c.folio} eliminada (${c.predio}) por ${sesion.nombre}`);
    socket.emit("captura-eliminada", { id: c.id, folio: c.folio });
    avisar(`Captura #${String(c.folio).padStart(4, "0")} eliminada`, "info");
    setBorrarCapId(null);
    refrescar();
  };

  const exportarRuta = (n: Notificador, asignados: Predio[]) => {
    if (asignados.length === 0) {
      avisar(`${n.nombre} no tiene predios asignados todavía`, "error");
      return;
    }
    const archivo = exportarRutaExcel({
      notificador: n,
      predios: asignados,
      capturas: bd.capturas,
    });
    registrarLog("ok", `Excel de ruta exportado: ${archivo}`);
    avisar(`Archivo generado: ${archivo}`, "ok");
  };

  const copiar = async (id: string, texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(id);
      avisar(`${id} copiado al portapapeles`, "info");
      setTimeout(() => setCopiado(null), 2000);
    } catch {
      avisar("No se pudo copiar automáticamente", "error");
    }
  };

  const salir = () => {
    registrarLog("sistema", `Administrador desconectado: ${sesion.nombre}`);
    borrarSesion();
    onLogout();
  };

  const nombreDe = (id: string) => bd.notificadores.find((n) => n.id === id)?.nombre ?? "—";

  const filaPredio = (p: Predio) => (
    <div key={p.id} className="flex items-center gap-3 rounded-md border border-gris-200 bg-gris-50 px-3.5 py-2.5 hover:border-azul-300 transition-colors">
      <p className="font-mono font-semibold text-tinta tracking-wide whitespace-nowrap">{p.clave}</p>
      <div className="ml-auto flex items-center gap-2">
        {p.estatus === null ? (
          <InsigniaPendiente />
        ) : (
          <InsigniaEstatus e={estatusDe(p.estatus)} corto />
        )}
        <button
          onClick={() => abrirEdicion(p)}
          title="Modificar predio o reasignar"
          className="rounded p-1.5 text-gris-400 hover:text-azul-600 hover:bg-azul-50 transition-all active:scale-95"
        >
          <Icono nombre="lapiz" className="w-4 h-4" />
        </button>
        <button
          onClick={() => quitarPredio(p)}
          title="Eliminar asignación"
          className={`rounded px-2 py-1.5 text-[10.5px] font-mono uppercase tracking-wider transition-all active:scale-95 ${
            borrarPredioId === p.id
              ? "bg-[#d92d20] text-white"
              : "text-gris-400 hover:text-[#d92d20] hover:bg-[#fdeae8]"
          }`}
        >
          {borrarPredioId === p.id ? "¿Seguro?" : <Icono nombre="basura" className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );

  const accionesCaptura = (c: Captura) => (
    <div className="flex items-center justify-end gap-1.5">
      <button
        onClick={() => abrirEdicionCaptura(c)}
        title="Modificar resultado u observaciones"
        className="rounded p-1.5 text-gris-400 hover:text-azul-600 hover:bg-azul-50 transition-all active:scale-95"
      >
        <Icono nombre="lapiz" className="w-4 h-4" />
      </button>
      <button
        onClick={() => quitarCaptura(c)}
        title="Eliminar captura"
        className={`rounded px-2 py-1.5 text-[10.5px] font-mono uppercase tracking-wider transition-all active:scale-95 ${
          borrarCapId === c.id
            ? "bg-[#d92d20] text-white"
            : "text-gris-400 hover:text-[#d92d20] hover:bg-[#fdeae8]"
        }`}
      >
        {borrarCapId === c.id ? "¿Seguro?" : <Icono nombre="basura" className="w-4 h-4" />}
      </button>
    </div>
  );

  /* ================= Render ================= */

  return (
    <div className="min-h-screen bg-blueprint flex flex-col">
      {/* ===== Encabezado ===== */}
      <header className="sticky top-0 z-40 bg-marino-900 bg-marino-textura text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-5 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Marca claro compacto />
            <span className="hidden md:inline-flex items-center gap-1.5 rounded bg-azul-500/15 border border-azul-400/40 text-azul-300 px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.18em] max-w-[260px]">
              <Icono nombre="escudo" className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{sesion.nombre}</span>
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden sm:block">
              <PuntoEnLinea etiqueta="Socket :3000" />
            </div>
            <div className="hidden md:block">
              <RelojVivo claro />
            </div>
            <button
              onClick={() => {
                exportarJSON();
                avisar("Base de datos exportada como JSON", "ok");
              }}
              className="hidden sm:inline-flex items-center gap-2 rounded-md border border-white/10 bg-white/5 hover:bg-azul-500 hover:border-azul-500 px-3 py-2 text-[11px] font-mono uppercase tracking-wider transition-all active:scale-95"
            >
              <Icono nombre="descargar" className="w-4 h-4" /> Exportar BD
            </button>
            <button
              onClick={salir}
              title="Cerrar sesión"
              className="grid place-items-center w-9 h-9 rounded-md border border-white/10 text-gris-300 hover:text-white hover:bg-[#d92d20] hover:border-[#d92d20] transition-all active:scale-95"
            >
              <Icono nombre="salir" className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      </header>

      {/* ===== Pestañas ===== */}
      <nav className="bg-white border-b border-gris-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-5 flex gap-1 overflow-x-auto scroll-fino">
          {TABS.map((t) => {
            const activo = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => cambiarTab(t.id)}
                className={`relative flex items-center gap-2 px-4 py-3.5 font-display font-bold uppercase tracking-wide text-[15px] whitespace-nowrap transition-colors ${
                  activo ? "text-azul-600" : "text-marino-600 hover:text-tinta"
                }`}
              >
                <Icono nombre={t.icono} className="w-4.5 h-4.5" />
                {t.label}
                <span
                  className={`absolute left-3 right-3 -bottom-px h-[3px] rounded-t bg-azul-500 transition-transform duration-300 origin-left ${
                    activo ? "scale-x-100" : "scale-x-0"
                  }`}
                />
              </button>
            );
          })}
        </div>
      </nav>

      <main className="flex-1 w-full max-w-7xl mx-auto px-5 py-8">
        {/* ================= PESTAÑA: DASHBOARD ================= */}
        {tab === "dashboard" && (
          <div className="anim-aparecer space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-azul-500 flex items-center gap-2">
                  <Icono nombre="grafica" className="w-4 h-4" /> Resumen operativo · en vivo
                </p>
                <h2 className="font-display font-extrabold uppercase text-3xl text-tinta tracking-tight leading-none mt-1">
                  Dashboard de la brigada
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <SelloEnVivo />
                <div className="rounded-md bg-white border border-gris-200 px-4 py-2 text-right">
                  <p className="text-[9.5px] font-mono uppercase tracking-[0.18em] text-marino-600">Avance global de rutas</p>
                  <p className={`font-display font-extrabold text-2xl leading-none tabular-nums ${avanceGlobal === 100 ? "text-[#12915a]" : "text-azul-600"}`}>
                    {avanceGlobal}%
                  </p>
                </div>
                <div className="rounded-md bg-marino-900 px-4 py-2 text-right">
                  <p className="text-[9.5px] font-mono uppercase tracking-[0.18em] text-gris-400">Capturas totales</p>
                  <p className="font-display font-extrabold text-2xl leading-none tabular-nums text-azul-300">{bd.capturas.length}</p>
                </div>
              </div>
            </div>

            {bd.capturas.length === 0 && bd.predios.length === 0 ? (
              <div className="rounded-lg border-2 border-dashed border-gris-300 bg-white/70 px-6 py-16 text-center">
                <div className="mx-auto w-14 h-14 rounded-lg bg-azul-500/10 grid place-items-center text-azul-500">
                  <Icono nombre="grafica" className="w-7 h-7" />
                </div>
                <p className="mt-4 font-display font-bold uppercase text-xl text-tinta">El dashboard se pinta con datos reales</p>
                <p className="mt-1 text-sm text-marino-600 max-w-md mx-auto">
                  Sube archivos Excel en <strong>Asignaciones</strong> y en cuanto los notificadores capturen en campo,
                  estas gráficas se actualizarán al instante.
                </p>
              </div>
            ) : (
              <>
                <div className="grid lg:grid-cols-3 gap-6 items-stretch">
                  {/* Dona de estatus */}
                  <section className="bg-white rounded-lg border border-gris-200 shadow-[0_20px_46px_-30px_rgba(11,20,36,0.45)] p-5">
                    <p className="font-display font-bold uppercase text-lg text-tinta">Resultados por tipo</p>
                    <p className="text-[11px] font-mono text-gris-500 mt-0.5">Los 6 estatus de brigada</p>
                    {donutEstatus.length === 0 ? (
                      <p className="mt-8 text-center text-sm text-gris-500">Aún no hay capturas.</p>
                    ) : (
                      <>
                        <div className="relative h-52 mt-2">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={donutEstatus}
                                dataKey="value"
                                nameKey="name"
                                innerRadius={56}
                                outerRadius={86}
                                paddingAngle={2.5}
                                strokeWidth={0}
                              >
                                {donutEstatus.map((d) => (
                                  <Cell key={d.id} fill={d.hex} />
                                ))}
                              </Pie>
                              <Tooltip
                                contentStyle={{
                                  borderRadius: 8,
                                  border: "1px solid #dbe3ec",
                                  fontFamily: "IBM Plex Mono, monospace",
                                  fontSize: 12,
                                }}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                          <div className="absolute inset-0 grid place-items-center pointer-events-none">
                            <div className="text-center">
                              <p className="font-display font-extrabold text-4xl text-tinta tabular-nums leading-none">
                                {bd.capturas.length}
                              </p>
                              <p className="text-[9.5px] font-mono uppercase tracking-[0.18em] text-gris-500 mt-1">visitas</p>
                            </div>
                          </div>
                        </div>
                        <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5">
                          {ESTATUS.map((e) => (
                            <li key={e.id} className="flex items-center gap-1.5 text-[11px] font-mono text-marino-700">
                              <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: e.hex }} />
                              <span className="truncate">{e.corto}</span>
                              <strong className="ml-auto tabular-nums">{conteoGlobal.get(e.id) ?? 0}</strong>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </section>

                  {/* Barras por notificador */}
                  <section className="bg-white rounded-lg border border-gris-200 shadow-[0_20px_46px_-30px_rgba(11,20,36,0.45)] p-5 lg:col-span-2">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="font-display font-bold uppercase text-lg text-tinta">Capturas por notificador</p>
                        <p className="text-[11px] font-mono text-gris-500 mt-0.5">Top 10 · barras = capturas registradas</p>
                      </div>
                    </div>
                    {barrasNotificador.length === 0 ? (
                      <p className="mt-8 text-center text-sm text-gris-500">Sin actividad registrada todavía.</p>
                    ) : (
                      <div className="h-64 mt-2">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={barrasNotificador} margin={{ top: 6, right: 6, left: -14, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e3e9f0" vertical={false} />
                            <XAxis
                              dataKey="nombre"
                              tick={{ fontSize: 10.5, fontFamily: "IBM Plex Mono, monospace", fill: "#5b6b7d" }}
                              axisLine={{ stroke: "#dbe3ec" }}
                              tickLine={false}
                              interval={0}
                              angle={-18}
                              textAnchor="end"
                              height={46}
                            />
                            <YAxis
                              allowDecimals={false}
                              tick={{ fontSize: 10.5, fontFamily: "IBM Plex Mono, monospace", fill: "#5b6b7d" }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              cursor={{ fill: "rgba(27,93,224,0.06)" }}
                              contentStyle={{
                                borderRadius: 8,
                                border: "1px solid #dbe3ec",
                                fontFamily: "IBM Plex Mono, monospace",
                                fontSize: 12,
                              }}
                            />
                            <Bar dataKey="capturas" name="Capturas" fill="#1b5de0" radius={[4, 4, 0, 0]} maxBarSize={34} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </section>
                </div>

                <div className="grid lg:grid-cols-5 gap-6 items-stretch">
                  {/* Línea de tiempo */}
                  <section className="bg-white rounded-lg border border-gris-200 shadow-[0_20px_46px_-30px_rgba(11,20,36,0.45)] p-5 lg:col-span-3">
                    <p className="font-display font-bold uppercase text-lg text-tinta">Ritmo de la jornada</p>
                    <p className="text-[11px] font-mono text-gris-500 mt-0.5">Capturas por hora · toda la brigada</p>
                    {serieHoras.length === 0 ? (
                      <p className="mt-8 text-center text-sm text-gris-500">La curva aparece con la primera captura.</p>
                    ) : (
                      <div className="h-60 mt-2">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={serieHoras} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                            <defs>
                              <linearGradient id="rellenoAzul" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#1b5de0" stopOpacity={0.32} />
                                <stop offset="100%" stopColor="#1b5de0" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e3e9f0" vertical={false} />
                            <XAxis
                              dataKey="hora"
                              tick={{ fontSize: 10.5, fontFamily: "IBM Plex Mono, monospace", fill: "#5b6b7d" }}
                              axisLine={{ stroke: "#dbe3ec" }}
                              tickLine={false}
                            />
                            <YAxis
                              allowDecimals={false}
                              tick={{ fontSize: 10.5, fontFamily: "IBM Plex Mono, monospace", fill: "#5b6b7d" }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              contentStyle={{
                                borderRadius: 8,
                                border: "1px solid #dbe3ec",
                                fontFamily: "IBM Plex Mono, monospace",
                                fontSize: 12,
                              }}
                            />
                            <Area
                              type="monotone"
                              dataKey="capturas"
                              name="Capturas"
                              stroke="#1b5de0"
                              strokeWidth={2.5}
                              fill="url(#rellenoAzul)"
                              dot={{ r: 3, fill: "#1b5de0", strokeWidth: 0 }}
                              activeDot={{ r: 5 }}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </section>

                  {/* Progreso de rutas */}
                  <section className="bg-white rounded-lg border border-gris-200 shadow-[0_20px_46px_-30px_rgba(11,20,36,0.45)] p-5 lg:col-span-2">
                    <p className="font-display font-bold uppercase text-lg text-tinta">Avance de rutas</p>
                    <p className="text-[11px] font-mono text-gris-500 mt-0.5">Predios visitados sobre asignados</p>
                    {progresoRutas.length === 0 ? (
                      <p className="mt-8 text-center text-sm text-gris-500">Asigna rutas para ver el avance.</p>
                    ) : (
                      <ul className="mt-4 space-y-3.5 max-h-60 overflow-y-auto scroll-fino pr-1">
                        {progresoRutas.map((f, i) => (
                          <li key={f.n.id} className="anim-aparecer" style={{ animationDelay: `${i * 50}ms` }}>
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[12.5px] font-semibold text-tinta truncate">
                                <span className="font-mono text-gris-500 mr-1.5">{f.n.empleado}</span>
                                {f.n.nombre.split(" ").slice(0, 2).join(" ")}
                              </p>
                              <span className={`font-mono text-[11px] tabular-nums ${f.pct === 100 ? "text-[#12915a] font-semibold" : "text-marino-600"}`}>
                                {f.hechos}/{f.asignados.length} · {f.pct}%
                              </span>
                            </div>
                            <div className="mt-1 h-2 rounded-full bg-gris-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-700 ${f.pct === 100 ? "bg-[#12915a]" : "bg-azul-500"}`}
                                style={{ width: `${Math.max(f.pct, 2)}%` }}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              </>
            )}
          </div>
        )}

        {/* ================= PESTAÑA: ASIGNACIONES ================= */}
        {tab === "asignaciones" && (
          <div className="anim-aparecer space-y-8">
            <section>
              <div className="mb-3">
                <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-azul-500 flex items-center gap-2">
                  <Icono nombre="asignar" className="w-4 h-4" /> Control de asignaciones
                </p>
                <h2 className="font-display font-extrabold uppercase text-3xl text-tinta tracking-tight leading-none mt-1">
                  Asignar predio-vivienda
                </h2>
              </div>

              {/* Buscador de predios asignados */}
              <div className="mb-6 bg-white rounded-lg border border-gris-200 shadow-[0_22px_50px_-30px_rgba(11,20,36,0.45)] p-5">
                <div className="flex flex-col md:flex-row md:items-center gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Icono nombre="buscar" className="w-4.5 h-4.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-gris-400" />
                    <input
                      value={buscarPredio}
                      onChange={(e) => setBuscarPredio(e.target.value.replace(/[^\d-]/g, ""))}
                      placeholder="Buscar predio asignado… ej. 564523"
                      inputMode="numeric"
                      className="w-full rounded-md border border-gris-300 bg-gris-50 pl-10 pr-3 py-2.5 font-mono text-[14px] tracking-wide outline-none transition-all focus:border-azul-500 focus:bg-white focus:ring-4 focus:ring-azul-500/15"
                    />
                  </div>
                  <p className="text-[11.5px] font-mono text-gris-500">
                    {buscarPredio.trim().length >= 3
                      ? `${resultadosPredio.length} coincidencia${resultadosPredio.length === 1 ? "" : "s"} en ${bd.predios.length} asignaciones`
                      : "Escribe al menos 3 dígitos · busca con o sin guion"}
                  </p>
                </div>

                {buscarPredio.trim().length >= 3 && (
                  <div className="mt-4">
                    {resultadosPredio.length === 0 ? (
                      <p className="anim-aparecer rounded-md bg-gris-50 border border-dashed border-gris-300 px-4 py-4 text-center text-sm text-marino-600">
                        Ningún predio asignado coincide con <strong className="font-mono">{buscarPredio}</strong>.
                      </p>
                    ) : (
                      <div className="grid md:grid-cols-2 gap-2">
                        {resultadosPredio.map((p) => (
                          <div
                            key={p.id}
                            className="anim-aparecer flex items-center gap-3 rounded-md border border-gris-200 bg-gris-50 px-3.5 py-2.5 hover:border-azul-300 hover:bg-white transition-all"
                          >
                            <div className="min-w-0">
                              <p className="font-mono font-semibold text-tinta tracking-wide">{p.clave}</p>
                              <p className="text-[11px] text-gris-500 truncate">{nombreDe(p.notificadorId)} · {p.notificadorId && bd.notificadores.find((x) => x.id === p.notificadorId)?.empleado}</p>
                            </div>
                            <div className="ml-auto flex items-center gap-1.5 shrink-0">
                              {p.estatus === null ? <InsigniaPendiente /> : <InsigniaEstatus e={estatusDe(p.estatus)} corto />}
                              <button
                                onClick={() => abrirEdicion(p)}
                                title="Modificar predio o reasignar"
                                className="rounded p-1.5 text-gris-400 hover:text-azul-600 hover:bg-azul-50 transition-all active:scale-95"
                              >
                                <Icono nombre="lapiz" className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => quitarPredio(p)}
                                title="Eliminar asignación"
                                className={`rounded px-2 py-1.5 text-[10.5px] font-mono uppercase tracking-wider transition-all active:scale-95 ${
                                  borrarPredioId === p.id
                                    ? "bg-[#d92d20] text-white"
                                    : "text-gris-400 hover:text-[#d92d20] hover:bg-[#fdeae8]"
                                }`}
                              >
                                {borrarPredioId === p.id ? "¿Seguro?" : <Icono nombre="basura" className="w-4 h-4" />}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid lg:grid-cols-[1.5fr_1fr] gap-6 items-start">
                {/* Carga de Excel */}
                <div className="bg-white rounded-lg border border-gris-200 shadow-[0_22px_50px_-30px_rgba(11,20,36,0.45)] p-6 space-y-5">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setArrastrando(true);
                    }}
                    onDragLeave={() => setArrastrando(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setArrastrando(false);
                      if (e.dataTransfer.files.length) procesarArchivos(e.dataTransfer.files);
                    }}
                    onClick={() => inputExcelRef.current?.click()}
                    className={`cursor-pointer rounded-lg border-2 border-dashed px-6 py-9 text-center transition-all duration-200 ${
                      arrastrando
                        ? "border-azul-500 bg-azul-50 scale-[1.01] shadow-[0_16px_36px_-18px_rgba(27,93,224,0.45)]"
                        : "border-gris-300 bg-gris-50 hover:border-azul-400 hover:bg-azul-50/60"
                    }`}
                  >
                    <input
                      ref={inputExcelRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.length) procesarArchivos(e.target.files);
                        e.target.value = "";
                      }}
                    />
                    {procesando ? (
                      <div className="flex flex-col items-center gap-3">
                        <span className="w-9 h-9 rounded-full border-[3px] border-azul-200 border-t-azul-500 animate-spin" />
                        <p className="font-display font-bold uppercase text-lg text-marino-700">Leyendo archivos…</p>
                      </div>
                    ) : (
                      <>
                        <div className={`mx-auto w-14 h-14 rounded-lg grid place-items-center transition-colors ${arrastrando ? "bg-azul-500 text-white" : "bg-azul-500/10 text-azul-500"}`}>
                          <Icono nombre="hoja" className="w-7 h-7" />
                        </div>
                        <p className="mt-3 font-display font-bold uppercase text-xl text-tinta">
                          {arrastrando ? "Suelta los archivos aquí" : "Arrastra tus archivos Excel aquí"}
                        </p>
                        <p className="mt-1 text-[13px] text-marino-600">
                          o haz clic para seleccionar · <span className="font-mono">.xlsx, .xls, .csv</span> · puedes subir varios a la vez
                        </p>
                        <p className="mt-3 inline-block rounded-full bg-gris-100 border border-gris-200 px-3 py-1 text-[11px] font-mono text-marino-600">
                          Formato esperado: 564523-0 · también acepta 5645230
                        </p>
                      </>
                    )}
                  </div>

                  {/* Archivos procesados */}
                  {archivos.length > 0 && (
                    <div className="space-y-2">
                      {archivos.map((a) => (
                        <div key={a.nombre} className="anim-aparecer flex items-center gap-3 rounded-md border border-gris-200 bg-gris-50 px-3.5 py-2.5">
                          <span className="grid place-items-center w-9 h-9 rounded-md bg-azul-500/10 text-azul-500 shrink-0">
                            <Icono nombre="hoja" className="w-4.5 h-4.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[13.5px] font-semibold text-tinta truncate">{a.nombre}</p>
                            <p className="text-[11px] font-mono text-gris-500">
                              {a.hojas} hoja{a.hojas === 1 ? "" : "s"} · {a.celdas.toLocaleString("es-MX")} celdas leídas
                            </p>
                          </div>
                          <span className="font-display font-extrabold text-xl text-azul-500 tabular-nums shrink-0">
                            {a.claves.length}
                            <span className="text-[10px] font-mono font-normal text-gris-500 ml-1">claves</span>
                          </span>
                          <button
                            onClick={() => setArchivos((prev) => prev.filter((x) => x.nombre !== a.nombre))}
                            title="Quitar archivo"
                            className="rounded p-1.5 text-gris-400 hover:text-[#d92d20] hover:bg-[#fdeae8] transition-all active:scale-95 shrink-0"
                          >
                            <Icono nombre="basura" className="w-4 h-4" />
                          </button>
                        </div>
                      ))}

                      {/* Resumen del lote */}
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <div className="rounded-md bg-gris-50 border border-gris-200 px-3 py-2.5 text-center">
                          <p className="font-display font-extrabold text-2xl text-tinta tabular-nums leading-none">{clavesUnicas.length}</p>
                          <p className="text-[10px] font-mono uppercase tracking-wider text-gris-500 mt-1">Claves leídas</p>
                        </div>
                        <div className={`rounded-md border px-3 py-2.5 text-center ${clavesRepetidas > 0 ? "bg-[#faeedd] border-[#d97706]/30" : "bg-gris-50 border-gris-200"}`}>
                          <p className={`font-display font-extrabold text-2xl tabular-nums leading-none ${clavesRepetidas > 0 ? "text-[#d97706]" : "text-tinta"}`}>{clavesRepetidas}</p>
                          <p className="text-[10px] font-mono uppercase tracking-wider text-gris-500 mt-1">Ya asignadas</p>
                        </div>
                        <div className="rounded-md bg-azul-500/10 border border-azul-500/30 px-3 py-2.5 text-center">
                          <p className="font-display font-extrabold text-2xl text-azul-600 tabular-nums leading-none">{clavesNuevas.length}</p>
                          <p className="text-[10px] font-mono uppercase tracking-wider text-azul-700/70 mt-1">Nuevas</p>
                        </div>
                      </div>

                      {/* Asignar */}
                      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end pt-1">
                        <label className="block flex-1">
                          <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-marino-600">Notificador que recibirá la ruta</span>
                          <select
                            value={notifLote}
                            onChange={(e) => {
                              setNotifLote(e.target.value);
                              setErrorLote(null);
                            }}
                            className="mt-1.5 w-full rounded-md border border-gris-300 bg-white px-3 py-2.5 text-[14px] text-tinta outline-none transition-all focus:border-azul-500 focus:ring-4 focus:ring-azul-500/15"
                          >
                            <option value="">— Selecciona notificador —</option>
                            {bd.notificadores
                              .slice()
                              .sort((a, b) => parseInt(a.empleado, 10) - parseInt(b.empleado, 10))
                              .map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.empleado} · {n.nombre}
                                </option>
                              ))}
                          </select>
                        </label>
                        <button
                          onClick={asignarAhora}
                          className="flex items-center justify-center gap-2 rounded-md bg-azul-500 hover:bg-azul-600 active:scale-[0.98] text-white font-display font-bold uppercase tracking-wider text-lg px-6 py-3 transition-all shadow-[0_12px_28px_-10px_rgba(27,93,224,0.65)] shrink-0"
                        >
                          <Icono nombre="asignar" className="w-5 h-5" />
                          Asignar {clavesNuevas.length > 0 ? clavesNuevas.length : ""} predio{clavesNuevas.length === 1 ? "" : "s"}
                        </button>
                      </div>
                    </div>
                  )}

                  {errorLote && (
                    <p className="anim-aparecer flex items-center gap-2 rounded-md bg-[#fdeae8] border border-[#d92d20]/30 px-3 py-2 text-[13px] font-medium text-[#a8251a]">
                      <Icono nombre="info" className="w-4 h-4 shrink-0" /> {errorLote}
                    </p>
                  )}
                </div>

                {/* Carga de trabajo */}
                <div className="bg-white rounded-lg border border-gris-200 shadow-[0_22px_50px_-30px_rgba(11,20,36,0.45)] p-6">
                  <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-marino-600 flex items-center justify-between">
                    <span>Carga de trabajo</span>
                    <span className="text-azul-500">{bd.notificadores.length} en plantilla</span>
                  </p>
                  <ul className="mt-4 space-y-3 max-h-[430px] overflow-y-auto scroll-fino pr-1">
                    {porNotificador
                      .slice()
                      .sort((a, b) => b.asignados.length - a.asignados.length)
                      .slice(0, 10)
                      .map(({ n, asignados, hechos }) => (
                        <li key={n.id} className="flex items-center gap-3">
                          <Avatar nombre={n.nombre} tamano="sm" />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[13px] font-semibold text-tinta truncate">{n.nombre}</p>
                              <p className="font-mono text-[11.5px] text-marino-600 tabular-nums shrink-0">
                                {hechos}/{asignados.length}
                              </p>
                            </div>
                            <div className="mt-1 h-1.5 rounded-full bg-gris-200 overflow-hidden">
                              <div
                                className="h-full bg-azul-500 transition-all duration-700"
                                style={{ width: `${asignados.length ? (hechos / asignados.length) * 100 : 0}%` }}
                              />
                            </div>
                          </div>
                        </li>
                      ))}
                  </ul>
                  <p className="mt-4 text-[11.5px] text-gris-500 leading-relaxed">
                    Las asignaciones llegan al instante al panel del notificador, sin que recargue la página.
                  </p>
                </div>
              </div>
            </section>

            {/* Predios en ruta */}
            <section>
              <div className="bg-white rounded-lg border border-gris-200 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-gris-200 flex flex-wrap items-center gap-2">
                  <p className="font-display font-bold uppercase text-xl text-tinta flex items-center gap-2">
                    <Icono nombre="casa" className="w-4.5 h-4.5 text-azul-500" /> Predios en ruta
                    <span className="text-[11px] font-mono font-normal text-marino-600">({prediosVisibles.length})</span>
                  </p>
                  <div className="ml-auto flex items-center gap-1.5 overflow-x-auto scroll-fino max-w-full">
                    <button
                      onClick={() => setFPredios("todos")}
                      className={`rounded-full px-3 py-1 text-[11px] font-mono uppercase tracking-wider whitespace-nowrap transition-all active:scale-95 ${
                        fPredios === "todos" ? "bg-marino-900 text-white" : "bg-gris-100 text-marino-600 hover:bg-gris-200"
                      }`}
                    >
                      Todos · {bd.predios.length}
                    </button>
                    {bd.notificadores
                      .filter((n) => bd.predios.some((p) => p.notificadorId === n.id))
                      .map((n) => {
                        const c = bd.predios.filter((p) => p.notificadorId === n.id).length;
                        return (
                          <button
                            key={n.id}
                            onClick={() => setFPredios(fPredios === n.id ? "todos" : n.id)}
                            className={`rounded-full px-3 py-1 text-[11px] font-mono uppercase tracking-wider whitespace-nowrap transition-all active:scale-95 ${
                              fPredios === n.id ? "bg-azul-500 text-white" : "bg-gris-100 text-marino-600 hover:bg-gris-200"
                            }`}
                          >
                            {n.nombre.split(" ")[0]} · {c}
                          </button>
                        );
                      })}
                  </div>
                </div>

                {prediosVisibles.length === 0 ? (
                  <div className="px-6 py-10 text-center">
                    <div className="mx-auto w-12 h-12 rounded-md bg-gris-100 grid place-items-center text-gris-400">
                      <Icono nombre="asignar" className="w-6 h-6" />
                    </div>
                    <p className="mt-3 font-semibold text-marino-700">
                      {bd.predios.length === 0 ? "Todavía no asignas predios" : "Sin predios para este filtro"}
                    </p>
                    <p className="mt-1 text-sm text-marino-600">
                      Sube los archivos Excel arriba y asigna la ruta a un notificador.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto scroll-fino max-h-[420px] overflow-y-auto">
                    <table className="w-full text-sm min-w-[680px]">
                      <thead className="sticky top-0">
                        <tr className="bg-marino-900 text-gris-200 text-left">
                          {["Predio-vivienda", "Notificador", "Estado", "Asignado", ""].map((h, i) => (
                            <th key={i} className="px-4 py-2.5 text-[10.5px] font-mono uppercase tracking-[0.16em] font-medium">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {prediosVisibles.map((p) => (
                          <tr key={p.id} className="border-t border-gris-200 hover:bg-gris-50 transition-colors">
                            <td className="px-4 py-2.5 font-mono font-semibold text-tinta tracking-wide whitespace-nowrap">{p.clave}</td>
                            <td className="px-4 py-2.5">
                              <span className="inline-flex items-center gap-2">
                                <Avatar nombre={nombreDe(p.notificadorId)} tamano="sm" />
                                <span className="text-marino-700 whitespace-nowrap">{nombreDe(p.notificadorId)}</span>
                              </span>
                            </td>
                            <td className="px-4 py-2.5">
                              {p.estatus === null ? (
                                <InsigniaPendiente />
                              ) : (
                                <span className="inline-flex items-center gap-2">
                                  <InsigniaEstatus e={estatusDe(p.estatus)} corto />
                                  {p.folioUltima && (
                                    <span className="font-mono text-[10.5px] text-gris-500">folio #{String(p.folioUltima).padStart(4, "0")}</span>
                                  )}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[12px] text-marino-600 whitespace-nowrap">
                              {fmtHora(p.creado)} · {fmtRelativo(p.creado)}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => abrirEdicion(p)}
                                  title="Modificar predio o reasignar"
                                  className="rounded p-1.5 text-gris-400 hover:text-azul-600 hover:bg-azul-50 transition-all active:scale-95"
                                >
                                  <Icono nombre="lapiz" className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => quitarPredio(p)}
                                  title="Eliminar asignación"
                                  className={`rounded px-2 py-1.5 text-[10.5px] font-mono uppercase tracking-wider transition-all active:scale-95 ${
                                    borrarPredioId === p.id
                                      ? "bg-[#d92d20] text-white"
                                      : "text-gris-400 hover:text-[#d92d20] hover:bg-[#fdeae8]"
                                  }`}
                                >
                                  {borrarPredioId === p.id ? "¿Seguro?" : <Icono nombre="basura" className="w-4 h-4" />}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ================= PESTAÑA: TRABAJOS ================= */}
        {tab === "trabajos" && (
          <div className="anim-aparecer space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-azul-500 flex items-center gap-2">
                  <Icono nombre="usuario" className="w-4 h-4" /> Plantilla oficial · {bd.notificadores.length} notificadores
                </p>
                <h2 className="font-display font-extrabold uppercase text-3xl text-tinta tracking-tight leading-none mt-1">
                  Trabajos por notificador
                </h2>
              </div>
              <div className="relative">
                <Icono nombre="buscar" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gris-400" />
                <input
                  value={fTrabajos}
                  onChange={(e) => setFTrabajos(e.target.value)}
                  placeholder="Buscar por nombre o número…"
                  className="w-64 rounded-md border border-gris-300 bg-white pl-9 pr-3 py-2.5 text-[13.5px] outline-none transition-all focus:border-azul-500 focus:ring-4 focus:ring-azul-500/15"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              {trabajosVisibles.length === 0 && (
                <div className="rounded-lg border-2 border-dashed border-gris-300 bg-white/70 px-6 py-10 text-center text-marino-600 text-sm">
                  Sin resultados para la búsqueda.
                </div>
              )}
              {trabajosVisibles.map(({ n, asignados, hechos, pct, total, ultima }) => {
                const abierto = expandido === n.id;
                const capturasDe = bd.capturas
                  .filter((c) => c.notificadorId === n.id)
                  .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
                return (
                  <div
                    key={n.id}
                    className={`bg-white rounded-lg border transition-all duration-200 ${
                      abierto ? "border-azul-300 shadow-[0_16px_36px_-22px_rgba(11,20,36,0.5)]" : "border-gris-200 hover:border-azul-200"
                    }`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setExpandido(abierto ? null : n.id)}
                      onKeyDown={(e) => e.key === "Enter" && setExpandido(abierto ? null : n.id)}
                      className="w-full flex items-center gap-4 p-4 text-left cursor-pointer"
                    >
                      <Avatar nombre={n.nombre} />
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-tinta truncate">
                          {n.nombre}
                          <span className="ml-2 text-[10.5px] font-mono text-marino-600 uppercase">{n.empleado}</span>
                        </p>
                        <div className="mt-1.5 flex items-center gap-3">
                          <div className="flex-1 h-1.5 rounded-full bg-gris-200 overflow-hidden max-w-[280px]">
                            <div className={`h-full transition-all duration-700 ${pct === 100 ? "bg-[#12915a]" : "bg-azul-500"}`} style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-[11px] font-mono text-marino-600 tabular-nums">
                            {hechos}/{asignados.length} visitados
                          </span>
                        </div>
                      </div>
                      <div className="hidden sm:flex items-center gap-2 shrink-0">
                        <span className="rounded-full bg-azul-500/10 text-azul-600 px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider">
                          {asignados.length} predio{asignados.length === 1 ? "" : "s"}
                        </span>
                        <span className="rounded-full bg-gris-100 text-marino-600 px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider">
                          {total} capturas
                        </span>
                        {ultima && (
                          <span className="rounded-full bg-gris-100 text-marino-600 px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider">
                            última {fmtRelativo(ultima)}
                          </span>
                        )}
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          exportarRuta(n, asignados);
                        }}
                        title="Extraer archivo Excel de su ruta"
                        className={`shrink-0 inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[10.5px] font-mono uppercase tracking-wider transition-all active:scale-95 ${
                          pct === 100 && asignados.length > 0
                            ? "bg-[#12915a] text-white shadow-[0_8px_20px_-8px_rgba(18,145,90,0.8)]"
                            : "bg-azul-500/10 text-azul-600 hover:bg-azul-500 hover:text-white"
                        }`}
                      >
                        <Icono nombre="hoja" className="w-3.5 h-3.5" /> .xlsx
                      </button>
                      <Icono
                        nombre="chevron"
                        className={`w-5 h-5 text-gris-400 transition-transform duration-300 shrink-0 ${abierto ? "rotate-180 text-azul-500" : ""}`}
                      />
                    </div>
                    {abierto && (
                      <div className="anim-aparecer border-t border-gris-200 px-4 py-4 space-y-5 bg-gris-50/60 rounded-b-lg">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                            <p className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-marino-600">
                              Archivo asignado · {asignados.length} predio{asignados.length === 1 ? "" : "s"}
                            </p>
                            {asignados.length > 0 && (
                              <button
                                onClick={() => quitarRuta(n)}
                                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider transition-all active:scale-95 ${
                                  borrarRutaId === n.id
                                    ? "bg-[#d92d20] text-white shadow-md shadow-[#d92d20]/40"
                                    : "bg-[#fdeae8] text-[#a8251a] hover:bg-[#d92d20] hover:text-white border border-[#d92d20]/25"
                                }`}
                              >
                                <Icono nombre="basura" className="w-3.5 h-3.5" />
                                {borrarRutaId === n.id
                                  ? `¿Confirmar? se quitarán ${asignados.length}`
                                  : "Quitar archivo completo"}
                              </button>
                            )}
                          </div>
                          <div className="space-y-2">
                            {asignados.length === 0 ? (
                              <p className="text-sm text-gris-500 py-3 text-center">
                                Sin predios asignados · usa la pestaña <strong>Asignaciones</strong> para darle ruta.
                              </p>
                            ) : (
                              asignados.map(filaPredio)
                            )}
                          </div>
                        </div>

                        <div>
                          <p className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-marino-600 mb-2">
                            Capturas de {n.nombre.split(" ")[0]} · {capturasDe.length}
                          </p>
                          {capturasDe.length === 0 ? (
                            <p className="text-sm text-gris-500 py-3 text-center bg-white rounded-md border border-dashed border-gris-300">
                              Todavía no registra capturas en campo.
                            </p>
                          ) : (
                            <div className="overflow-x-auto scroll-fino rounded-md border border-gris-200 bg-white max-h-72 overflow-y-auto">
                              <table className="w-full text-[13px] min-w-[640px]">
                                <thead className="sticky top-0">
                                  <tr className="bg-marino-900 text-gris-200 text-left">
                                    {["Folio", "Hora", "Predio", "Resultado", "Foto", "Observaciones", ""].map((h, i) => (
                                      <th key={i} className="px-3 py-2 text-[10px] font-mono uppercase tracking-[0.14em] font-medium">
                                        {h}
                                      </th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody>
                                  {capturasDe.map((c) => (
                                    <tr key={c.id} className="border-t border-gris-200 hover:bg-gris-50 transition-colors">
                                      <td className="px-3 py-2 font-mono font-semibold text-azul-500">#{String(c.folio).padStart(4, "0")}</td>
                                      <td className="px-3 py-2 font-mono text-marino-600 tabular-nums whitespace-nowrap">{fmtHora(c.fecha)}</td>
                                      <td className="px-3 py-2 font-mono font-semibold text-tinta">{c.predio}</td>
                                      <td className="px-3 py-2"><InsigniaEstatus e={estatusDe(c.estatus)} corto /></td>
                                      <td className="px-3 py-2">
                                        {c.foto ? (
                                          <button
                                            onClick={() =>
                                              setFoto({
                                                src: c.foto!,
                                                titulo: `Evidencia · ${c.predio}`,
                                                sub: `${c.notificadorNombre} · folio #${String(c.folio).padStart(4, "0")}`,
                                              })
                                            }
                                            className="block rounded overflow-hidden border border-gris-300 hover:border-azul-400 transition-all active:scale-95"
                                          >
                                            <img src={c.foto} alt={`Evidencia ${c.predio}`} className="w-9 h-9 object-cover" />
                                          </button>
                                        ) : (
                                          <span className="text-gris-400 text-xs">—</span>
                                        )}
                                      </td>
                                      <td className="px-3 py-2 text-marino-600 max-w-[180px] truncate" title={c.observaciones}>
                                        {c.observaciones ?? "—"}
                                      </td>
                                      <td className="px-3 py-2">{accionesCaptura(c)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= PESTAÑA: RANKING ================= */}
        {tab === "ranking" && (
          <div className="anim-aparecer space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-azul-500 flex items-center gap-2">
                  <Icono nombre="trofeo" className="w-4 h-4" /> Quiénes terminaron · quiénes no
                </p>
                <h2 className="font-display font-extrabold uppercase text-3xl text-tinta tracking-tight leading-none mt-1">
                  Ranking de la brigada
                </h2>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "todos" as FiltroRanking, label: `Con ruta · ${rankingOrdenado.length}` },
                    { id: "completos" as FiltroRanking, label: `Completaron · ${completos}` },
                    { id: "pendientes" as FiltroRanking, label: `No terminan · ${enProgreso}` },
                    { id: "sinruta" as FiltroRanking, label: `Sin ruta · ${sinRuta.length}` },
                  ]
                ).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFRanking(f.id)}
                    className={`rounded-full px-3.5 py-1.5 text-[11px] font-mono uppercase tracking-wider transition-all active:scale-95 ${
                      fRanking === f.id ? "bg-azul-500 text-white shadow-md shadow-azul-500/30" : "bg-white border border-gris-200 text-marino-600 hover:border-azul-300"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {fRanking !== "sinruta" && (
              <div className="space-y-2.5">
                {rankingOrdenado.length === 0 && (
                  <div className="rounded-lg border-2 border-dashed border-gris-300 bg-white/70 px-6 py-10 text-center text-marino-600 text-sm">
                    El ranking se llena en tiempo real cuando asignas rutas y los notificadores capturan.
                  </div>
                )}
                {rankingOrdenado
                  .filter((f) => (fRanking === "todos" ? true : fRanking === "completos" ? f.pct === 100 : f.pct < 100))
                  .map((f, i) => {
                    const pos = rankingOrdenado.indexOf(f);
                    return (
                      <div
                        key={f.n.id}
                        className="anim-aparecer flex items-center gap-4 bg-white rounded-lg border border-gris-200 p-4 hover:border-azul-200 hover:shadow-[0_14px_32px_-22px_rgba(11,20,36,0.5)] transition-all duration-200"
                        style={{ animationDelay: `${i * 40}ms` }}
                      >
                        <div
                          className={`w-11 h-11 rounded-md grid place-items-center font-display font-extrabold text-lg shrink-0 ${
                            pos === 0
                              ? "bg-[#f7ead1] text-[#a87b12]"
                              : pos === 1
                              ? "bg-[#e8edf2] text-[#5c6b7a]"
                              : pos === 2
                              ? "bg-[#f3e4d7] text-[#a05a2c]"
                              : "bg-gris-100 text-gris-500"
                          }`}
                        >
                          {pos === 0 ? <Icono nombre="trofeo" className="w-5.5 h-5.5" /> : `${pos + 1}º`}
                        </div>
                        <Avatar nombre={f.n.nombre} />
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-tinta truncate">
                            {f.n.nombre}
                            <span className="ml-2 text-[10.5px] font-mono text-marino-600 uppercase">{f.n.empleado}</span>
                          </p>
                          <div className="mt-1.5 flex items-center gap-3">
                            <div className="flex-1 h-2 rounded-full bg-gris-200 overflow-hidden max-w-[320px]">
                              <div
                                className={`h-full transition-all duration-700 ${f.pct === 100 ? "bg-[#12915a]" : "bg-azul-500"}`}
                                style={{ width: `${f.pct}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-mono text-marino-600 tabular-nums whitespace-nowrap">
                              {f.hechos}/{f.asignados.length} predios
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] font-mono text-gris-500">
                            {f.total} captura{f.total === 1 ? "" : "s"} ·{" "}
                            {f.ultima ? `última ${fmtRelativo(f.ultima)}` : "sin capturas aún"}
                          </p>
                        </div>
                        <button
                          onClick={() => exportarRuta(f.n, f.asignados)}
                          title="Extraer el archivo Excel de su ruta con notificador y resultado"
                          className={`shrink-0 inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-[10.5px] font-mono uppercase tracking-wider transition-all active:scale-95 ${
                            f.pct === 100
                              ? "bg-[#12915a] text-white shadow-[0_10px_22px_-8px_rgba(18,145,90,0.8)] hover:bg-[#0f7d4e]"
                              : "bg-white border border-azul-200 text-azul-600 hover:bg-azul-500 hover:text-white hover:border-azul-500"
                          }`}
                        >
                          <Icono nombre="hoja" className="w-3.5 h-3.5" />
                          {f.pct === 100 ? "Extraer .xlsx" : "Exportar .xlsx"}
                        </button>
                        <div className="text-right shrink-0">
                          <p className={`font-display font-extrabold text-3xl leading-none tabular-nums ${f.pct === 100 ? "text-[#12915a]" : "text-marino-800"}`}>
                            {f.pct}%
                          </p>
                          {f.pct === 100 ? (
                            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#e2f5ec] text-[#12915a] px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-wider">
                              <Icono nombre="check" className="w-3 h-3" strokeWidth={2.6} /> Ruta completa
                            </span>
                          ) : (
                            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#faeedd] text-[#d97706] px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-wider">
                              {f.asignados.length - f.hechos} pendiente{f.asignados.length - f.hechos === 1 ? "" : "s"}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}

            {(fRanking === "sinruta" || fRanking === "todos") && sinRuta.length > 0 && (
              <div className="bg-white rounded-lg border border-gris-200 p-4">
                <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-marino-600 mb-3">
                  Sin ruta asignada · {sinRuta.length}
                </p>
                <div className="flex flex-wrap gap-2">
                  {sinRuta.map(({ n }) => (
                    <span key={n.id} className="inline-flex items-center gap-2 rounded-full bg-gris-100 border border-gris-200 pl-1 pr-3 py-1 text-[12px] font-medium text-marino-600">
                      <Avatar nombre={n.nombre} tamano="sm" />
                      {n.nombre}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= PESTAÑA: SUPERVISIÓN EN VIVO ================= */}
        {tab === "vivo" && (
          <div className="anim-aparecer space-y-8">
            {/* Transmisión en vivo */}
            <section className="rounded-lg overflow-hidden border border-marino-700 bg-marino-950 shadow-[0_22px_48px_-26px_rgba(6,12,23,0.85)]">
              <div className="flex flex-wrap items-center gap-3 px-5 py-3.5 bg-marino-900 border-b border-marino-700">
                <SelloEnVivo claro />
                <div>
                  <p className="font-display font-bold uppercase text-lg text-white leading-none">
                    Transmisión en vivo · celular → tablero
                  </p>
                  <p className="text-[11px] font-mono text-gris-400 mt-1">
                    Cada captura viaja del celular del notificador a la base de datos y se manifiesta aquí al instante
                  </p>
                </div>
                {feedVivo.length > 0 && (
                  <span className="ml-auto hidden sm:inline-flex items-center gap-2 font-mono text-[11px] text-azul-300 tabular-nums">
                    <Icono nombre="rayo" className="w-3.5 h-3.5" />
                    último evento {fmtHoraCorta(feedVivo[0].ts)}
                  </span>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto scroll-oscuro px-5 py-3">
                {feedVivo.length === 0 ? (
                  <div className="py-8 text-center">
                    <div className="mx-auto w-11 h-11 rounded-md bg-white/5 border border-white/10 grid place-items-center text-azul-300 anim-pulso-azul">
                      <Icono nombre="torre" className="w-5 h-5" />
                    </div>
                    <p className="mt-3 font-mono text-[12px] text-gris-400">
                      Esperando transmisiones desde campo… cuando un notificador capture, aparecerá aquí en vivo.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-1">
                    {feedVivo.map((l, i) => (
                      <li
                        key={l.id}
                        className={`anim-aparecer flex items-baseline gap-2.5 rounded px-2 py-1 font-mono text-[12px] leading-relaxed transition-colors ${
                          i === 0 ? "bg-white/5 text-white" : "text-gris-300"
                        }`}
                        style={{ animationDelay: `${Math.min(i * 30, 320)}ms` }}
                      >
                        <span className="relative flex w-2 h-2 shrink-0 self-center">
                          {i === 0 && (
                            <span className="absolute inline-flex w-full h-full rounded-full bg-[#d92d20] opacity-60 animate-ping" />
                          )}
                          <span
                            className={`relative inline-flex w-2 h-2 rounded-full ${
                              l.tipo === "ok" ? "bg-[#34c77b]" : l.tipo === "error" ? "bg-[#d92d20]" : "bg-azul-400"
                            }`}
                          />
                        </span>
                        <span className="text-marino-500 tabular-nums shrink-0">[{fmtHoraCorta(l.ts)}]</span>
                        <span className="truncate">{l.texto}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="px-5 py-2.5 border-t border-marino-700 bg-marino-900 text-[10.5px] font-mono text-gris-400 flex items-center gap-2">
                <Icono nombre="check" className="w-3.5 h-3.5 text-[#5fd69a] shrink-0" />
                Todo dato capturado se guarda en la base de datos y se sincroniza en tiempo real con los paneles abiertos.
              </p>
            </section>

            {/* Métricas */}
            <section className="bg-white rounded-lg border border-gris-200 shadow-[0_20px_46px_-30px_rgba(11,20,36,0.45)] overflow-hidden">
              <div className="grid grid-cols-2 lg:grid-cols-5 divide-x divide-gris-200">
                {[
                  { etiqueta: "Notificadores", valor: String(bd.notificadores.length), nota: "en plantilla", acento: "text-azul-500" },
                  { etiqueta: "Predios asignados", valor: String(bd.predios.length), nota: "por la coordinación", acento: "text-tinta" },
                  { etiqueta: "Pendientes", valor: String(pendientesGlobal), nota: "sin visitar", acento: pendientesGlobal > 0 ? "text-[#d97706]" : "text-[#12915a]" },
                  { etiqueta: "Capturas hoy", valor: String(hoy), nota: "jornada en curso", acento: "text-azul-500" },
                  {
                    etiqueta: "Última actividad",
                    valor: ultimaActividad ? fmtHora(ultimaActividad) : "--:--",
                    nota: ultimaActividad ? fmtRelativo(ultimaActividad) : "sin registros aún",
                    acento: "text-marino-800",
                  },
                ].map((m) => (
                  <div key={m.etiqueta} className="px-6 py-5">
                    <p className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-marino-600">{m.etiqueta}</p>
                    <p className={`font-display font-extrabold text-[40px] leading-none mt-1.5 tabular-nums ${m.acento}`}>{m.valor}</p>
                    <p className="text-[11.5px] text-gris-500 mt-1">{m.nota}</p>
                  </div>
                ))}
              </div>
              {bd.capturas.length > 0 && (
                <div className="px-6 pb-5">
                  <div className="flex h-2.5 rounded-full overflow-hidden bg-gris-100">
                    {ESTATUS.filter((e) => (conteoGlobal.get(e.id) ?? 0) > 0).map((e) => (
                      <div
                        key={e.id}
                        title={`${e.label}: ${conteoGlobal.get(e.id)}`}
                        className="h-full transition-all duration-700"
                        style={{ width: `${((conteoGlobal.get(e.id) ?? 0) / bd.capturas.length) * 100}%`, backgroundColor: e.hex }}
                      />
                    ))}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1">
                    {ESTATUS.map((e) => (
                      <span key={e.id} className="inline-flex items-center gap-1.5 text-[11.5px] font-mono text-marino-700">
                        <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: e.hex }} />
                        {e.corto} <strong>{conteoGlobal.get(e.id) ?? 0}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Capturas */}
            <section className="bg-white rounded-lg border border-gris-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-gris-200 flex flex-wrap items-center gap-3">
                <p className="font-display font-bold uppercase text-xl text-tinta flex items-center gap-2">
                  <Icono nombre="buscar" className="w-4.5 h-4.5 text-azul-500" /> Capturas de la brigada
                  <span className="text-[11px] font-mono font-normal text-marino-600">({capturasFiltradas.length})</span>
                </p>
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <input
                    value={fTexto}
                    onChange={(e) => setFTexto(e.target.value.replace(/\D/g, ""))}
                    placeholder="Buscar predio…"
                    inputMode="numeric"
                    className="w-36 rounded-md border border-gris-300 bg-gris-50 px-3 py-1.5 font-mono text-[13px] outline-none focus:border-azul-500 focus:ring-2 focus:ring-azul-500/15 transition-all"
                  />
                  <select
                    value={fNotif}
                    onChange={(e) => setFNotif(e.target.value)}
                    className="rounded-md border border-gris-300 bg-gris-50 px-2.5 py-1.5 text-[12.5px] outline-none focus:border-azul-500 transition-all max-w-[180px]"
                  >
                    <option value="todos">Todos</option>
                    {bd.notificadores.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.nombre}
                      </option>
                    ))}
                  </select>
                  <select
                    value={fEstatus}
                    onChange={(e) => setFEstatus(e.target.value)}
                    className="rounded-md border border-gris-300 bg-gris-50 px-2.5 py-1.5 text-[12.5px] outline-none focus:border-azul-500 transition-all"
                  >
                    <option value="todos">Todo estatus</option>
                    {ESTATUS.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.id}. {e.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="overflow-x-auto scroll-fino max-h-[440px] overflow-y-auto">
                <table className="w-full text-sm min-w-[980px]">
                  <thead className="sticky top-0">
                    <tr className="bg-marino-900 text-gris-200 text-left">
                      {["Folio", "Hora", "Predio", "Resultado", "Notificador", "Foto", "Observaciones", "Acciones"].map((h) => (
                        <th key={h} className="px-4 py-2.5 text-[10.5px] font-mono uppercase tracking-[0.16em] font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {capturasFiltradas.length === 0 && (
                      <tr>
                        <td colSpan={8} className="px-4 py-10 text-center text-marino-600 text-sm">
                          Las capturas en campo aparecerán aquí en tiempo real.
                        </td>
                      </tr>
                    )}
                    {capturasFiltradas.slice(0, 80).map((c) => (
                      <tr key={c.id} className="border-t border-gris-200 hover:bg-gris-50 transition-colors">
                        <td className="px-4 py-2.5 font-mono font-semibold text-azul-500">#{String(c.folio).padStart(4, "0")}</td>
                        <td className="px-4 py-2.5 font-mono text-marino-600 tabular-nums whitespace-nowrap">{fmtHora(c.fecha)}</td>
                        <td className="px-4 py-2.5 font-mono font-semibold text-tinta tracking-wide">{c.predio}</td>
                        <td className="px-4 py-2.5">
                          <InsigniaEstatus e={estatusDe(c.estatus)} corto />
                        </td>
                        <td className="px-4 py-2.5 text-marino-700 whitespace-nowrap">{c.notificadorNombre}</td>
                        <td className="px-4 py-2.5">
                          {c.foto ? (
                            <button
                              onClick={() =>
                                setFoto({
                                  src: c.foto!,
                                  titulo: `Evidencia · ${c.predio}`,
                                  sub: `${c.notificadorNombre} · folio #${String(c.folio).padStart(4, "0")} · ${fmtHora(c.fecha)}`,
                                })
                              }
                              className="block rounded-md overflow-hidden border border-gris-300 hover:border-azul-400 hover:shadow-md transition-all active:scale-95"
                              title="Ver evidencia"
                            >
                              <img src={c.foto} alt={`Evidencia de ${c.predio}`} className="w-12 h-12 object-cover" />
                            </button>
                          ) : (
                            <span className="text-gris-400 text-xs">—</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-marino-600 text-[13px] max-w-[220px] truncate" title={c.observaciones}>
                          {c.observaciones ?? "—"}
                        </td>
                        <td className="px-4 py-2.5">{accionesCaptura(c)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="px-5 py-3 border-t border-gris-200 bg-gris-50 text-[11.5px] font-mono text-marino-600">
                Las capturas quedan firmadas con folio y hora. Solo la coordinación puede modificarlas o eliminarlas desde esta tabla.
              </p>
            </section>

            {/* Consola + código */}
            <div className="grid lg:grid-cols-2 gap-6 items-start">
              <section className="rounded-lg overflow-hidden border border-marino-700 bg-marino-950 shadow-[0_22px_48px_-26px_rgba(6,12,23,0.85)]">
                <div className="flex items-center justify-between px-4 py-2.5 bg-marino-900 border-b border-marino-700">
                  <p className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-azul-300">
                    <Icono nombre="terminal" className="w-4 h-4" /> Consola del servidor
                    <span className="text-gris-400 normal-case tracking-normal">· node server.js</span>
                  </p>
                  <button
                    onClick={() => {
                      limpiarLogs();
                      setLogs([]);
                      avisar("Consola limpia", "info");
                    }}
                    className="text-[10px] font-mono uppercase tracking-wider text-gris-400 hover:text-white border border-white/10 hover:border-white/30 rounded px-2 py-0.5 transition-all active:scale-95"
                  >
                    Limpiar
                  </button>
                </div>
                <div ref={consolaRef} className="h-64 overflow-y-auto scroll-oscuro px-4 py-3 font-mono text-[11.5px] leading-relaxed">
                  {logs.length === 0 && <p className="text-gris-400">— sin eventos —</p>}
                  {logs.map((l) => (
                    <p
                      key={l.id}
                      className={
                        l.tipo === "ok"
                          ? "text-[#5fd69a]"
                          : l.tipo === "error"
                          ? "text-[#ff9a8a]"
                          : l.tipo === "evento"
                          ? "text-azul-300"
                          : "text-gris-400"
                      }
                    >
                      <span className="text-marino-600">[{fmtHoraCorta(l.ts)}]</span> {l.texto}
                    </p>
                  ))}
                  <p className="text-azul-300">
                    <span className="anim-parpadeo">▌</span>
                  </p>
                </div>
              </section>

              <section className="rounded-lg overflow-hidden border border-marino-700 bg-marino-950 shadow-[0_22px_48px_-26px_rgba(6,12,23,0.85)]">
                <div className="px-4 pt-3 pb-0 bg-marino-900 border-b border-marino-700">
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-azul-300 pb-2">
                      <Icono nombre="codigo" className="w-4 h-4" /> Código Node / Socket.IO
                    </p>
                    <button
                      onClick={() => copiar(tabCodigo, TABS_CODIGO.find((t) => t.id === tabCodigo)!.codigo)}
                      className="mb-2 inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-gris-300 hover:text-white border border-white/10 hover:border-white/30 rounded px-2 py-1 transition-all active:scale-95"
                    >
                      <Icono nombre={copiado === tabCodigo ? "check" : "copiar"} className="w-3.5 h-3.5" />
                      {copiado === tabCodigo ? "Copiado" : "Copiar"}
                    </button>
                  </div>
                  <div className="flex gap-1">
                    {TABS_CODIGO.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setTabCodigo(t.id)}
                        className={`px-3 py-1.5 rounded-t text-[11.5px] font-mono transition-colors ${
                          tabCodigo === t.id
                            ? "bg-marino-950 text-azul-300 border border-b-0 border-marino-700"
                            : "text-gris-400 hover:text-gris-100"
                        }`}
                      >
                        {t.id}
                      </button>
                    ))}
                  </div>
                </div>
                <pre className="codigo text-gris-200 px-4 py-4 max-h-[300px] overflow-auto scroll-oscuro">
                  {TABS_CODIGO.find((t) => t.id === tabCodigo)?.codigo}
                </pre>
                <div className="px-4 py-3 border-t border-marino-700 bg-marino-900">
                  <p className="text-[11px] font-mono text-gris-400 leading-relaxed">
                    <span className="text-azul-300">$</span> npm i express socket.io &amp;&amp; node server.js
                  </p>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>

      {/* ===== Modal de edición ===== */}
      {editando && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-marino-950/60 backdrop-blur-[2px] px-4"
          onClick={() => setEditando(null)}
        >
          <div
            className="anim-modal w-full max-w-lg bg-white rounded-lg border border-gris-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-marino-900 bg-marino-textura px-6 py-4 flex items-center justify-between">
              <p className="font-display font-bold uppercase tracking-wide text-white text-lg flex items-center gap-2">
                <Icono nombre="lapiz" className="w-4.5 h-4.5 text-azul-300" /> Modificar predio
              </p>
              <span className="font-mono text-azul-300 text-sm">{editando.clave}</span>
            </div>
            <div className="p-6 space-y-5">
              <div>
                <label className="text-[11px] font-mono uppercase tracking-[0.18em] text-marino-600 block mb-3">
                  Clave del predio-vivienda
                </label>
                <CampoPredio valor={claveEdit} onCambio={(v) => { setClaveEdit(v); setErrorEdit(null); }} compacto />
              </div>
              <label className="block">
                <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-marino-600">Notificador responsable</span>
                <select
                  value={notifEdit}
                  onChange={(e) => { setNotifEdit(e.target.value); setErrorEdit(null); }}
                  className="mt-1.5 w-full rounded-md border border-gris-300 bg-gris-50 px-3 py-2.5 text-[14px] text-tinta outline-none transition-all focus:border-azul-500 focus:bg-white focus:ring-4 focus:ring-azul-500/15"
                >
                  {bd.notificadores
                    .slice()
                    .sort((a, b) => parseInt(a.empleado, 10) - parseInt(b.empleado, 10))
                    .map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.empleado} · {n.nombre}
                      </option>
                    ))}
                </select>
                <p className="mt-1.5 text-[11.5px] text-gris-500">
                  Si lo reasignas a otro notificador, su estado vuelve a <strong>pendiente</strong>.
                </p>
              </label>
              {errorEdit && (
                <p className="anim-aparecer flex items-center gap-2 rounded-md bg-[#fdeae8] border border-[#d92d20]/30 px-3 py-2 text-[13px] font-medium text-[#a8251a]">
                  <Icono nombre="info" className="w-4 h-4 shrink-0" /> {errorEdit}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => setEditando(null)}
                  className="rounded-md border border-gris-300 text-marino-700 hover:bg-gris-100 px-4 py-2.5 font-display font-bold uppercase tracking-wider transition-all active:scale-95"
                >
                  Cancelar
                </button>
                <button
                  onClick={guardarEdicion}
                  className="rounded-md bg-azul-500 hover:bg-azul-600 text-white px-5 py-2.5 font-display font-bold uppercase tracking-wider transition-all shadow-[0_10px_24px_-10px_rgba(27,93,224,0.7)] active:scale-95"
                >
                  Guardar cambios
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== Modal: modificar captura ===== */}
      {editarCap && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-marino-950/60 backdrop-blur-[2px] px-4"
          onClick={() => setEditarCap(null)}
        >
          <div
            className="anim-modal w-full max-w-xl bg-white rounded-lg border border-gris-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-marino-900 bg-marino-textura px-6 py-4 flex items-center justify-between">
              <p className="font-display font-bold uppercase tracking-wide text-white text-lg flex items-center gap-2">
                <Icono nombre="lapiz" className="w-4.5 h-4.5 text-azul-300" /> Modificar captura
              </p>
              <span className="font-mono text-azul-300 text-sm">
                folio #{String(editarCap.folio).padStart(4, "0")}
              </span>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px]">
                <div className="rounded-md bg-gris-50 border border-gris-200 px-3 py-2">
                  <p className="text-[9.5px] font-mono uppercase tracking-wider text-gris-500">Predio</p>
                  <p className="font-mono font-semibold text-tinta">{editarCap.predio}</p>
                </div>
                <div className="rounded-md bg-gris-50 border border-gris-200 px-3 py-2">
                  <p className="text-[9.5px] font-mono uppercase tracking-wider text-gris-500">Notificador</p>
                  <p className="font-semibold text-tinta truncate">{editarCap.notificadorNombre}</p>
                </div>
                <div className="rounded-md bg-gris-50 border border-gris-200 px-3 py-2">
                  <p className="text-[9.5px] font-mono uppercase tracking-wider text-gris-500">Hora</p>
                  <p className="font-mono font-semibold text-tinta">{fmtHora(editarCap.fecha)}</p>
                </div>
                <div className="rounded-md bg-gris-50 border border-gris-200 px-3 py-2">
                  <p className="text-[9.5px] font-mono uppercase tracking-wider text-gris-500">Evidencia</p>
                  {editarCap.foto ? (
                    <button
                      onClick={() =>
                        setFoto({
                          src: editarCap.foto!,
                          titulo: `Evidencia · ${editarCap.predio}`,
                          sub: `folio #${String(editarCap.folio).padStart(4, "0")}`,
                        })
                      }
                      className="mt-0.5 block rounded overflow-hidden border border-gris-300 hover:border-azul-400 transition-all active:scale-95"
                    >
                      <img src={editarCap.foto} alt="Evidencia" className="w-10 h-10 object-cover" />
                    </button>
                  ) : (
                    <p className="font-semibold text-gris-400">sin foto</p>
                  )}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.18em] text-marino-600 mb-2">Nuevo resultado</p>
                <div className="grid sm:grid-cols-2 gap-2">
                  {ESTATUS.map((e) => {
                    const activo = capEstatus === e.id;
                    return (
                      <button
                        key={e.id}
                        onClick={() => setCapEstatus(e.id)}
                        className={`flex items-center gap-2.5 rounded-md border-2 px-3 py-2 text-left text-[13px] font-semibold transition-all active:scale-[0.98] ${
                          activo ? "shadow-sm" : "border-gris-200 bg-gris-50 text-marino-700 hover:border-gris-300"
                        }`}
                        style={activo ? { borderColor: e.hex, backgroundColor: e.tinte, color: "#14282e" } : undefined}
                      >
                        <span
                          className="grid place-items-center w-6 h-6 rounded font-display font-bold text-[12.5px] shrink-0"
                          style={{ backgroundColor: activo ? e.hex : "#e2e7ee", color: activo ? "#fff" : "#5b6b7d" }}
                        >
                          {e.id}
                        </span>
                        {e.label}
                        {activo && (
                          <span className="ml-auto" style={{ color: e.hex }}>
                            <Icono nombre="check" className="w-4 h-4" strokeWidth={2.6} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-marino-600">Observaciones</span>
                <textarea
                  value={capObs}
                  onChange={(e) => setCapObs(e.target.value)}
                  rows={2}
                  placeholder="Notas de la coordinación…"
                  className="mt-1.5 w-full rounded-md border border-gris-300 bg-gris-50 px-3.5 py-2.5 text-[14px] text-tinta outline-none transition-all focus:border-azul-500 focus:bg-white focus:ring-4 focus:ring-azul-500/15 resize-none"
                />
              </label>

              <p className="text-[11.5px] text-gris-500 flex items-center gap-1.5">
                <Icono nombre="info" className="w-3.5 h-3.5 shrink-0" />
                Si la captura pertenece a un predio asignado, su estado en la ruta se recalcula automáticamente.
              </p>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  onClick={() => setEditarCap(null)}
                  className="rounded-md border border-gris-300 text-marino-700 hover:bg-gris-100 px-4 py-2.5 font-display font-bold uppercase tracking-wider transition-all active:scale-95"
                >
                  Cancelar
                </button>
                <button
                  onClick={guardarEdicionCaptura}
                  className="rounded-md bg-azul-500 hover:bg-azul-600 text-white px-5 py-2.5 font-display font-bold uppercase tracking-wider transition-all shadow-[0_10px_24px_-10px_rgba(27,93,224,0.7)] active:scale-95"
                >
                  Guardar cambios
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {foto && <LightboxFoto foto={foto} onCerrar={() => setFoto(null)} />}

      <footer className="py-5 text-center text-[11px] font-mono text-marino-600">
        HIDRORUTA · tablero central · {bd.predios.length} asignaciones · {bd.capturas.length} capturas en base de datos
      </footer>
    </div>
  );
}
