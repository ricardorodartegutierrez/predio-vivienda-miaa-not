import { useEffect, useMemo, useRef, useState } from "react";
import {
  ESTATUS,
  EstatusDef,
  EstatusId,
  Registro,
  Sesion,
  claveCompleta,
  estatusDe,
  fmtHora,
  fmtHoraCorta,
  fmtRelativo,
} from "../lib/model";
import { agregarCaptura, borrarSesion, cargarBD, registrarLog } from "../lib/db";
import { procesarFoto } from "../lib/foto";
import { socket } from "../lib/socket";
import CampoPredio from "./CampoPredio";
import {
  FotoVisor,
  Icono,
  InsigniaEstatus,
  LightboxFoto,
  Marca,
  PuntoEnLinea,
  RelojVivo,
  avisar,
} from "./ui";

export default function PanelNotificador({ sesion, onLogout }: { sesion: Sesion; onLogout: () => void }) {
  const [bd, setBd] = useState<Registro>(() => cargarBD());
  const [clave, setClave] = useState("");
  const [estatus, setEstatus] = useState<EstatusId | null>(null);
  const [obs, setObs] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [capturando, setCapturando] = useState(false);
  const [destello, setDestello] = useState<string | null>(null);

  // Evidencia fotográfica
  const [foto, setFoto] = useState<string | null>(null);
  const [procFoto, setProcFoto] = useState(false);
  const [verFoto, setVerFoto] = useState<FotoVisor | null>(null);

  // Transmisión en vivo (celular → tablero central)
  const [ultimaTx, setUltimaTx] = useState<number | null>(null);
  const [rutaRecibida, setRutaRecibida] = useState<number | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const formularioRef = useRef<HTMLDivElement>(null);
  const asignadasPrevias = useRef<Set<string> | null>(null);

  const refrescar = () => setBd(cargarBD());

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

  /* ---------- Predios asignados (la ruta de trabajo) ---------- */

  const asignados = useMemo(
    () => bd.predios.filter((p) => p.notificadorId === sesion.id),
    [bd, sesion.id]
  );
  const clavesRuta = useMemo(() => new Set(asignados.map((p) => p.clave)), [asignados]);
  const bloqueado = asignados.length === 0;

  useEffect(() => {
    const claves = new Set(asignados.map((p) => p.id));
    if (asignadasPrevias.current !== null) {
      const nuevas = asignados.filter((p) => !asignadasPrevias.current!.has(p.id));
      if (nuevas.length > 0) {
        setRutaRecibida(Date.now());
        avisar(`Ruta recibida en vivo · ${nuevas.length} predio${nuevas.length === 1 ? "" : "s"} nuevo${nuevas.length === 1 ? "" : "s"}`, "info");
      }
    }
    asignadasPrevias.current = claves;
  }, [asignados]);

  const mias = useMemo(
    () => bd.capturas.filter((c) => c.notificadorId === sesion.id).sort((a, b) => b.folio - a.folio),
    [bd, sesion.id]
  );

  const conteoMio = useMemo(() => {
    const m = new Map<EstatusId, number>();
    mias.forEach((c) => m.set(c.estatus, (m.get(c.estatus) ?? 0) + 1));
    return m;
  }, [mias]);

  const pendientes = asignados.filter((p) => p.estatus === null).length;
  const completados = asignados.length - pendientes;

  /* ---------- Foto ---------- */

  const tomarFoto = async (archivo?: File | null) => {
    if (!archivo) return;
    setProcFoto(true);
    try {
      const data = await procesarFoto(archivo);
      setFoto(data);
      avisar("Evidencia fotográfica lista", "ok");
    } catch (e) {
      avisar(e instanceof Error ? e.message : "No se pudo procesar la foto", "error");
    } finally {
      setProcFoto(false);
    }
  };

  /* ---------- Captura ---------- */

  const capturar = () => {
    setError(null);
    if (bloqueado) return;
    if (!claveCompleta(clave)) {
      setError("Completa la clave del predio-vivienda (6 dígitos + guion + extensión).");
      return;
    }
    if (!clavesRuta.has(clave)) {
      setError(`El predio ${clave} no está en tu ruta asignada. Solo puedes capturar los predios de tu archivo.`);
      return;
    }
    const duplicada = bd.capturas.find((c) => c.predio === clave);
    if (duplicada) {
      setError(
        `El predio ${clave} ya fue capturado (folio #${String(duplicada.folio).padStart(4, "0")}). No se permiten capturas duplicadas.`
      );
      return;
    }
    if (estatus === null) {
      setError("Selecciona el resultado de la visita.");
      return;
    }
    setCapturando(true);
    setTimeout(() => {
      const captura = agregarCaptura({
        predio: clave,
        estatus,
        notificadorId: sesion.id!,
        notificadorNombre: sesion.nombre,
        observaciones: obs.trim() || undefined,
        foto: foto ?? undefined,
      });
      if (!captura) {
        const actual = cargarBD();
        const ya = actual.capturas.find((c) => c.predio === clave);
        if (ya) {
          setError(`El predio ${clave} ya fue capturado (folio #${String(ya.folio).padStart(4, "0")}). No se permiten duplicados.`);
        } else {
          avisar("Almacenamiento lleno: no se pudo guardar la captura", "error");
        }
        setCapturando(false);
        setBd(actual);
        return;
      }
      registrarLog("evento", `Captura #${captura.folio}: ${clave} → ${estatusDe(estatus).label} (${sesion.nombre})${foto ? " + foto" : ""}`);
      socket.emit("datos-dispositivo", {
        predio: clave,
        estatus,
        notificadorNombre: sesion.nombre,
        conFoto: !!foto,
        fecha: captura.fecha,
      });
      setDestello(captura.id);
      setTimeout(() => setDestello(null), 1700);
      setUltimaTx(Date.now());
      avisar(`Transmitido al tablero · folio #${String(captura.folio).padStart(4, "0")} · ${clave}`, "ok");
      setClave("");
      setEstatus(null);
      setObs("");
      setFoto(null);
      setCapturando(false);
      refrescar();
    }, 350);
  };

  const salir = () => {
    registrarLog("sistema", `${sesion.nombre} cerró la jornada`);
    borrarSesion();
    onLogout();
  };

  return (
    <div className="min-h-screen bg-blueprint flex flex-col">
      {/* ===== Encabezado ===== */}
      <header className="sticky top-0 z-40 bg-marino-900 bg-marino-textura text-white shadow-lg">
        <div className="max-w-5xl mx-auto px-5 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Marca claro compacto />
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded bg-azul-500/15 border border-azul-400/40 text-azul-300 px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.18em]">
              <Icono nombre="usuario" className="w-3.5 h-3.5" /> {sesion.nombre}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden xs:flex sm:flex flex-col items-end leading-tight">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-[#5fd69a]">
                <span className={`w-1.5 h-1.5 rounded-full bg-[#34c77b] ${capturando ? "animate-ping" : "anim-pulso-vivo"}`} />
                {capturando ? "Transmitiendo…" : "Sincronizado"}
              </span>
              <span className="text-[9.5px] font-mono text-gris-400 tabular-nums">
                {capturando
                  ? "enviando al tablero central"
                  : ultimaTx
                  ? `última transmisión ${fmtHoraCorta(ultimaTx)}`
                  : "en vivo con el tablero central"}
              </span>
            </div>
            <div className="hidden sm:block">
              <PuntoEnLinea etiqueta="Socket :3000" />
            </div>
            <div className="hidden md:block">
              <RelojVivo claro />
            </div>
            <button
              onClick={salir}
              title="Cerrar jornada"
              className="grid place-items-center w-9 h-9 rounded-md border border-white/10 text-gris-300 hover:text-white hover:bg-[#d92d20] hover:border-[#d92d20] transition-all active:scale-95"
            >
              <Icono nombre="salir" className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-5 py-8 space-y-8">
        {/* ===== Captura en campo ===== */}
        <section ref={formularioRef} className="anim-subir scroll-mt-24">
          <div className="relative bg-white rounded-lg border border-gris-200 shadow-[0_22px_50px_-30px_rgba(11,20,36,0.45)] overflow-hidden">
            {/* Bloqueo por falta de asignación */}
            {bloqueado && (
              <div className="absolute inset-0 z-20 grid place-items-center bg-white/80 backdrop-blur-[2px]">
                <div className="text-center max-w-sm px-6 anim-aparecer">
                  <div className="mx-auto w-14 h-14 rounded-md bg-marino-900 bg-marino-textura text-azul-300 grid place-items-center anim-pulso-azul">
                    <Icono nombre="candado" className="w-7 h-7" />
                  </div>
                  <p className="mt-4 font-display font-extrabold uppercase text-2xl text-tinta tracking-tight">
                    Captura bloqueada
                  </p>
                  <p className="mt-2 text-sm text-marino-600 leading-relaxed">
                    No puedes capturar datos sin una asignación. En cuanto el administrador te asigne
                    predios-vivienda, esta sección se habilitará automáticamente.
                  </p>
                  <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-gris-100 border border-gris-300 px-3 py-1 text-[11px] font-mono uppercase tracking-wider text-marino-600">
                    <span className="w-2 h-2 rounded-full bg-azul-400 anim-pulso-azul" />
                    Esperando asignación en tiempo real…
                  </p>
                </div>
              </div>
            )}

            <div className="px-6 pt-5 pb-4 border-b border-gris-200 flex flex-wrap items-center gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-azul-500 flex items-center gap-2">
                  <Icono nombre="pin" className="w-4 h-4" /> Registro de visita
                </p>
                <h2 className="font-display font-extrabold uppercase text-3xl text-tinta tracking-tight leading-none mt-1">
                  Captura en campo
                </h2>
              </div>
              <div className="ml-auto text-right">
                {bloqueado ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-gris-100 border border-gris-300 text-marino-600 px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider">
                    <Icono nombre="candado" className="w-3.5 h-3.5" /> Sin ruta asignada
                  </span>
                ) : (
                  <>
                    <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-marino-600">Siguiente folio</p>
                    <p className="font-display font-extrabold text-2xl text-azul-500 tabular-nums leading-none">
                      #{String(bd.seq + 1).padStart(4, "0")}
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className={`p-6 space-y-6 transition-opacity duration-300 ${bloqueado ? "pointer-events-none select-none opacity-30" : ""}`}>
              <div>
                <label className="text-[11px] font-mono uppercase tracking-[0.18em] text-marino-600 block mb-3">
                  Predio-vivienda · escribe los 6 dígitos, el guion aparece solo
                </label>
                <CampoPredio valor={clave} onCambio={(v) => { setClave(v); setError(null); }} autoFoco={!bloqueado} />

                {/* Ruta asignada: acceso rápido */}
                <div className="mt-4">
                  <p className="text-[10.5px] font-mono uppercase tracking-[0.18em] text-gris-500 mb-2">
                    Tu ruta asignada · toca una clave para cargarla
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {asignados.map((p) => {
                      const activa = clave === p.clave;
                      const e = p.estatus !== null ? estatusDe(p.estatus) : null;
                      return (
                        <button
                          key={p.id}
                          onClick={() => { setClave(p.clave); setError(null); }}
                          className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 font-mono text-[13px] font-semibold tracking-wide transition-all active:scale-95 ${
                            activa
                              ? "border-azul-500 bg-azul-50 text-azul-600 shadow-sm"
                              : "border-gris-300 bg-white text-marino-700 hover:border-azul-300 hover:bg-gris-50"
                          }`}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: e ? e.hex : "#d97706" }}
                            title={e ? e.label : "Pendiente"}
                          />
                          {p.clave}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-mono uppercase tracking-[0.18em] text-marino-600 block mb-3">
                  Resultado de la visita <span className="text-gris-400 normal-case tracking-normal">(también con teclas 1–6)</span>
                </label>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {ESTATUS.map((e: EstatusDef) => {
                    const activo = estatus === e.id;
                    return (
                      <button
                        key={e.id}
                        onClick={() => { setEstatus(e.id); setError(null); }}
                        className={`group relative flex items-center gap-3 rounded-md border-2 px-3.5 py-3 text-left transition-all duration-150 active:scale-[0.98] ${
                          activo
                            ? "bg-white shadow-md -translate-y-0.5"
                            : "border-gris-200 bg-gris-50 hover:bg-white hover:border-gris-300 hover:-translate-y-0.5"
                        }`}
                        style={activo ? { borderColor: e.hex, backgroundColor: e.tinte } : undefined}
                      >
                        <span
                          className="grid place-items-center w-7 h-7 rounded font-display font-bold text-sm shrink-0 transition-colors"
                          style={{ backgroundColor: activo ? e.hex : "#e2e7ee", color: activo ? "#fff" : "#5b6b7d" }}
                        >
                          {e.id}
                        </span>
                        <span className={`text-[13.5px] font-semibold leading-tight ${activo ? "text-tinta" : "text-marino-700"}`}>
                          {e.label}
                        </span>
                        {activo && (
                          <span className="ml-auto shrink-0" style={{ color: e.hex }}>
                            <Icono nombre="check" className="w-4 h-4" strokeWidth={2.6} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Evidencia fotográfica */}
              <div>
                <label className="text-[11px] font-mono uppercase tracking-[0.18em] text-marino-600 block mb-3">
                  Evidencia fotográfica <span className="text-gris-400 normal-case tracking-normal">(opcional · se guarda con la captura)</span>
                </label>
                <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden"
                  onChange={(e) => { void tomarFoto(e.target.files?.[0]); e.target.value = ""; }} />
                <input ref={fileRef} type="file" accept="image/*" className="hidden"
                  onChange={(e) => { void tomarFoto(e.target.files?.[0]); e.target.value = ""; }} />

                {procFoto ? (
                  <div className="flex items-center gap-3 rounded-md border-2 border-dashed border-azul-300 bg-azul-50 px-4 py-4 w-fit">
                    <span className="w-5 h-5 rounded-full border-2 border-azul-300 border-t-azul-500 animate-spin" />
                    <p className="text-sm text-azul-600 font-medium">Procesando fotografía…</p>
                  </div>
                ) : foto ? (
                  <div className="flex items-center gap-3 anim-aparecer">
                    <button
                      onClick={() => setVerFoto({ src: foto, titulo: "Evidencia fotográfica", sub: "Se adjuntará a la captura" })}
                      className="group relative rounded-md overflow-hidden border border-gris-300 shadow-sm"
                      title="Ver en grande"
                    >
                      <img src={foto} alt="Evidencia" className="h-20 w-28 object-cover group-hover:scale-105 transition-transform duration-300" />
                      <span className="absolute inset-0 grid place-items-center bg-marino-950/0 group-hover:bg-marino-950/40 transition-colors">
                        <Icono nombre="buscar" className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                      </span>
                    </button>
                    <div>
                      <p className="text-[12.5px] font-semibold text-[#12915a] flex items-center gap-1.5">
                        <Icono nombre="check" className="w-4 h-4" /> Foto adjunta lista
                      </p>
                      <button
                        onClick={() => setFoto(null)}
                        className="mt-1.5 inline-flex items-center gap-1.5 rounded border border-gris-300 text-marino-600 hover:text-[#d92d20] hover:border-[#d92d20] px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider transition-all active:scale-95"
                      >
                        <Icono nombre="basura" className="w-3.5 h-3.5" /> Quitar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      onClick={() => camRef.current?.click()}
                      className="flex items-center gap-2.5 rounded-md border-2 border-dashed border-gris-300 bg-gris-50 hover:border-azul-400 hover:bg-azul-50 px-4 py-3 text-marino-700 hover:text-azul-600 transition-all active:scale-[0.98]"
                    >
                      <Icono nombre="camara" className="w-5 h-5" />
                      <span className="text-left">
                        <span className="block text-[13px] font-semibold leading-tight">Tomar foto</span>
                        <span className="block text-[10.5px] font-mono uppercase tracking-wider text-gris-500">cámara del equipo</span>
                      </span>
                    </button>
                    <button
                      onClick={() => fileRef.current?.click()}
                      className="flex items-center gap-2.5 rounded-md border-2 border-dashed border-gris-300 bg-gris-50 hover:border-azul-400 hover:bg-azul-50 px-4 py-3 text-marino-700 hover:text-azul-600 transition-all active:scale-[0.98]"
                    >
                      <Icono nombre="subir" className="w-5 h-5" />
                      <span className="text-left">
                        <span className="block text-[13px] font-semibold leading-tight">Subir foto</span>
                        <span className="block text-[10.5px] font-mono uppercase tracking-wider text-gris-500">desde archivos</span>
                      </span>
                    </button>
                  </div>
                )}
              </div>

              <div className="grid md:grid-cols-[1fr_auto] gap-4 items-end">
                <label className="block">
                  <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-marino-600">
                    Observaciones <em className="not-italic text-gris-400">(opcional)</em>
                  </span>
                  <input
                    value={obs}
                    onChange={(e) => setObs(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && capturar()}
                    placeholder="Ej. recibo mostrado por el titular, medidor sin lectura…"
                    className="mt-1.5 w-full rounded-md border border-gris-300 bg-gris-50 px-3.5 py-2.5 text-[14px] text-tinta placeholder:text-gris-400 outline-none transition-all focus:border-azul-500 focus:bg-white focus:ring-4 focus:ring-azul-500/15"
                  />
                </label>
                <button
                  onClick={capturar}
                  disabled={capturando || bloqueado}
                  className="flex items-center justify-center gap-2.5 rounded-md bg-azul-500 hover:bg-azul-600 active:scale-[0.98] disabled:opacity-70 text-white font-display font-bold uppercase tracking-wider text-lg px-7 py-3.5 transition-all shadow-[0_12px_30px_-10px_rgba(27,93,224,0.65)]"
                >
                  {capturando ? (
                    <>
                      <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                      Enviando…
                    </>
                  ) : (
                    <>
                      <Icono nombre="check" className="w-5 h-5" strokeWidth={2.4} />
                      Registrar captura
                    </>
                  )}
                </button>
              </div>

              {error && (
                <p className="anim-aparecer flex items-start gap-2 rounded-md bg-[#fdeae8] border border-[#d92d20]/30 px-3 py-2 text-[13px] font-medium text-[#a8251a]">
                  <Icono nombre="info" className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </p>
              )}
            </div>
          </div>
        </section>

        {/* ===== Medidor de ruta (solo contadores, sin mostrar predios) ===== */}
        <section className="anim-subir" style={{ animationDelay: "0.08s" }}>
          <div className="bg-white rounded-lg border border-gris-200 px-5 py-4 flex flex-wrap items-center gap-x-8 gap-y-3">
            <div className="flex items-center gap-3">
              <span className="grid place-items-center w-10 h-10 rounded-md bg-azul-500/10 text-azul-500">
                <Icono nombre="hoja" className="w-5 h-5" />
              </span>
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-marino-600">Tu archivo asignado</p>
                <p className="font-display font-extrabold text-2xl leading-none text-tinta tabular-nums">
                  {asignados.length} predio{asignados.length === 1 ? "" : "s"}
                </p>
              </div>
            </div>
            <div className="h-9 w-px bg-gris-200 hidden sm:block" />
            <div className="flex items-center gap-6 flex-1 min-w-[220px]">
              <div>
                <p className="font-display font-extrabold text-2xl leading-none text-[#12915a] tabular-nums">{completados}</p>
                <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-marino-600 mt-0.5">Visitados</p>
              </div>
              <div>
                <p className={`font-display font-extrabold text-2xl leading-none tabular-nums ${pendientes > 0 ? "text-[#d97706]" : "text-gris-400"}`}>
                  {pendientes}
                </p>
                <p className="text-[10px] font-mono uppercase tracking-[0.18em] text-marino-600 mt-0.5">Pendientes</p>
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-marino-600">Avance de ruta</span>
                  <span className="text-[11px] font-mono font-semibold text-azul-600 tabular-nums">
                    {asignados.length ? Math.round((completados / asignados.length) * 100) : 0}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-gris-200 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-700 ${completados === asignados.length && asignados.length > 0 ? "bg-[#12915a]" : "bg-azul-500"}`}
                    style={{ width: `${asignados.length ? (completados / asignados.length) * 100 : 0}%` }}
                  />
                </div>
              </div>
            </div>
            <p className="w-full sm:w-auto text-[11px] font-mono leading-relaxed flex items-center gap-2">
              {rutaRecibida ? (
                <>
                  <span className="relative flex w-1.5 h-1.5 shrink-0">
                    <span className="absolute inline-flex w-full h-full rounded-full bg-[#34c77b] opacity-60 animate-ping" />
                    <span className="relative inline-flex w-1.5 h-1.5 rounded-full bg-[#34c77b]" />
                  </span>
                  <span className="text-[#12915a]">
                    Archivo recibido en vivo · {fmtHoraCorta(rutaRecibida)} · cada captura se transmite y guarda al instante
                  </span>
                </>
              ) : (
                <span className="text-gris-500">
                  Trabajando en vivo con tu archivo asignado · cada captura se transmite al tablero y se guarda en la base de datos al instante
                </span>
              )}
            </p>
          </div>
        </section>

        {/* ===== Mi proceso de trabajo ===== */}
        <section className="anim-subir" style={{ animationDelay: "0.16s" }}>
          <div className="flex items-end justify-between mb-3">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-azul-500 flex items-center gap-2">
                <Icono nombre="reloj" className="w-4 h-4" /> Historial de la jornada
              </p>
              <h2 className="font-display font-extrabold uppercase text-3xl text-tinta tracking-tight leading-none mt-1">
                Mi proceso de trabajo
              </h2>
            </div>
            <span className="font-display font-extrabold text-4xl text-azul-500 leading-none tabular-nums">{mias.length}</span>
          </div>

          {mias.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-3">
              {ESTATUS.filter((e) => (conteoMio.get(e.id) ?? 0) > 0).map((e) => (
                <span
                  key={e.id}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-mono uppercase tracking-wide"
                  style={{ backgroundColor: e.tinte, color: e.hex, boxShadow: `inset 0 0 0 1px ${e.hex}30` }}
                >
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: e.hex }} />
                  {conteoMio.get(e.id)} · {e.corto}
                </span>
              ))}
            </div>
          )}

          <div className="bg-white rounded-lg border border-gris-200 overflow-hidden">
            {mias.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <div className="mx-auto w-12 h-12 rounded-md bg-gris-100 grid place-items-center text-gris-400">
                  <Icono nombre="pin" className="w-6 h-6" />
                </div>
                <p className="mt-3 font-semibold text-marino-700">Aún no registras capturas</p>
                <p className="mt-1 text-sm text-marino-600">
                  Tu avance aparecerá aquí en tiempo real, con folio, hora y evidencia fotográfica.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-gris-200">
                {mias.map((c) => {
                  const e = estatusDe(c.estatus);
                  return (
                    <li
                      key={c.id}
                      className={`flex items-center gap-4 px-5 py-3.5 hover:bg-gris-50 transition-colors ${destello === c.id ? "anim-destello" : ""}`}
                    >
                      <span className="font-mono text-[12px] font-semibold text-azul-500 w-14 shrink-0 tabular-nums">
                        #{String(c.folio).padStart(4, "0")}
                      </span>
                      {c.foto ? (
                        <button
                          onClick={() =>
                            setVerFoto({
                              src: c.foto!,
                              titulo: `${c.predio} · folio #${String(c.folio).padStart(4, "0")}`,
                              sub: `${estatusDe(c.estatus).label} · ${fmtHora(c.fecha)}`,
                            })
                          }
                          className="shrink-0 group"
                          title="Ver evidencia"
                        >
                          <img
                            src={c.foto}
                            alt={`Evidencia ${c.predio}`}
                            className="w-10 h-10 rounded object-cover border border-gris-300 group-hover:border-azul-500 group-hover:scale-105 transition-all"
                          />
                        </button>
                      ) : (
                        <span className="w-10 h-10 rounded grid place-items-center bg-gris-100 text-gris-400 shrink-0" title="Sin evidencia fotográfica">
                          <Icono nombre="foto" className="w-4.5 h-4.5" />
                        </span>
                      )}
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: e.hex }} title={e.label} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          <p className="font-mono font-semibold text-tinta tracking-wide">{c.predio}</p>
                          <InsigniaEstatus e={e} corto />
                        </div>
                        {c.observaciones && <p className="text-[12.5px] text-marino-600 truncate mt-0.5">{c.observaciones}</p>}
                      </div>
                      <div className="text-right shrink-0 hidden sm:block">
                        <p className="font-mono text-[13px] text-tinta tabular-nums">{fmtHora(c.fecha)}</p>
                        <p className="text-[11px] text-gris-500">{fmtRelativo(c.fecha)}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </main>

      <footer className="py-5 text-center text-[11px] font-mono text-marino-600">
        HIDRORUTA · jornada de {sesion.nombre} · {mias.length} capturas sincronizadas
      </footer>

      {verFoto && <LightboxFoto foto={verFoto} onCerrar={() => setVerFoto(null)} />}
    </div>
  );
}
