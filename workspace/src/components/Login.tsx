import { useEffect, useMemo, useState } from "react";
import { ESTATUS, Rol, Sesion, fmtHoraCorta } from "../lib/model";
import {
  ADMINISTRADORES,
  cargarBD,
  guardarSesion,
  leerLogs,
  registrarLog,
} from "../lib/db";
import { socket } from "../lib/socket";
import { Icono, Marca, PuntoEnLinea, RelojVivo, avisar } from "./ui";

export const CODIGO_ADMIN = "adminnotmiaa";

export default function Login({ onLogin }: { onLogin: (s: Sesion) => void }) {
  const [rol, setRol] = useState<Rol>("notificador");
  const [selNotif, setSelNotif] = useState("");
  const [selAdmin, setSelAdmin] = useState("");
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const brigada = useMemo(
    () =>
      cargarBD()
        .notificadores.slice()
        .sort((a, b) => parseInt(a.empleado, 10) - parseInt(b.empleado, 10)),
    []
  );

  const [ultimas, setUltimas] = useState(() => leerLogs().slice(-3).reverse());
  const [totales, setTotales] = useState(() => {
    const bd = cargarBD();
    return { capturas: bd.capturas.length, brigada: bd.notificadores.length, predios: bd.predios.length };
  });

  useEffect(() => {
    const refrescar = () => {
      setUltimas(leerLogs().slice(-3).reverse());
      const bd = cargarBD();
      setTotales({ capturas: bd.capturas.length, brigada: bd.notificadores.length, predios: bd.predios.length });
    };
    const t = setInterval(refrescar, 1500);
    window.addEventListener("storage", refrescar);
    return () => {
      clearInterval(t);
      window.removeEventListener("storage", refrescar);
    };
  }, []);

  const entrar = () => {
    setError(null);
    setCargando(true);
    setTimeout(() => {
      if (rol === "notificador") {
        const n = brigada.find((x) => x.id === selNotif);
        if (!n) {
          setError("Selecciona tu nombre de la lista de la brigada.");
          setCargando(false);
          return;
        }
        registrarLog("ok", `Notificador en campo: ${n.nombre} (${n.empleado})`);
        socket.emit("sesion-iniciada", { rol, nombre: n.nombre });
        const sesion: Sesion = { rol, nombre: n.nombre, id: n.id };
        guardarSesion(sesion);
        avisar(`Jornada iniciada · ${n.empleado}`, "ok");
        onLogin(sesion);
      } else {
        const a = ADMINISTRADORES.find((x) => x.num === selAdmin);
        if (!a) {
          setError("Selecciona tu usuario de administrador.");
          setCargando(false);
          return;
        }
        if (codigo.trim() !== CODIGO_ADMIN) {
          setError("Contraseña incorrecta.");
          setCargando(false);
          return;
        }
        registrarLog("ok", `Administrador conectado: ${a.nombre} (${a.num})`);
        socket.emit("sesion-iniciada", { rol, nombre: a.nombre });
        const sesion: Sesion = { rol, nombre: a.nombre };
        guardarSesion(sesion);
        avisar(`Bienvenido, ${a.nombre.split(" ")[0]}`, "ok");
        onLogin(sesion);
      }
    }, 450);
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.15fr_1fr] bg-blueprint">
      {/* ===== Panel institucional ===== */}
      <aside className="hidden lg:flex flex-col justify-between bg-marino-900 bg-marino-textura text-gris-50 px-12 py-10 relative overflow-hidden">
        <div className="anim-subir">
          <Marca claro />
          <h1 className="mt-10 font-display font-extrabold uppercase leading-[0.92] text-[64px] xl:text-[76px] tracking-tight text-white">
            Brigada de
            <br />
            notificación
            <br />
            <span className="text-azul-300">en campo</span>
          </h1>
          <p className="mt-5 max-w-md text-gris-300 text-[15px] leading-relaxed">
            La coordinación asigna <strong className="text-white">rutas de predios-vivienda</strong>{" "}
            desde archivos Excel; en campo se registra el resultado con evidencia fotográfica y el
            tablero central se actualiza en tiempo real.
          </p>
        </div>

        {/* Ruta animada */}
        <div className="anim-subir my-8" style={{ animationDelay: "0.12s" }}>
          <svg viewBox="0 0 560 90" className="w-full max-w-xl" fill="none" aria-hidden="true">
            <path d="M10 62 H550" stroke="#4d84f7" strokeOpacity="0.22" strokeWidth="6" strokeLinecap="round" />
            <path
              d="M10 62 H550"
              stroke="#4d84f7"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="14 18"
              className="anim-flujo"
            />
            {[
              { x: 70, d: "0s", c: "#12915a" },
              { x: 210, d: "0.4s", c: "#d92d20" },
              { x: 350, d: "0.8s", c: "#4d84f7" },
              { x: 490, d: "1.2s", c: "#d97706" },
            ].map((p) => (
              <g key={p.x} className="anim-pin" style={{ animationDelay: p.d }}>
                <circle cx={p.x} cy={62} r={7} fill="#0b1424" stroke={p.c} strokeWidth="2.5" />
                <circle cx={p.x} cy={62} r={2.5} fill={p.c} />
              </g>
            ))}
          </svg>
          <div className="flex flex-wrap gap-1.5 mt-6 max-w-xl">
            {ESTATUS.map((e) => (
              <span
                key={e.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10.5px] font-mono uppercase tracking-wide text-gris-200 hover:bg-white/10 hover:text-white transition-colors"
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: e.hex }} />
                {e.id}. {e.label}
              </span>
            ))}
          </div>
        </div>

        {/* Bitácora viva */}
        <div className="anim-subir" style={{ animationDelay: "0.22s" }}>
          <div className="rounded-lg border border-white/10 bg-marino-950/70 p-4 max-w-xl">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-azul-300 flex items-center gap-2">
                <Icono nombre="terminal" className="w-3.5 h-3.5" /> Bitácora del servidor
              </p>
              <PuntoEnLinea />
            </div>
            <div className="space-y-1.5 font-mono text-[11.5px] min-h-[54px]">
              {ultimas.length === 0 && <p className="text-gris-400">Esperando eventos del servidor…</p>}
              {ultimas.map((l, i) => (
                <p key={l.id} className={`truncate ${i === 0 ? "text-gris-100" : "text-gris-400"}`}>
                  <span className="text-azul-400">[{fmtHoraCorta(l.ts)}]</span> {l.texto}
                </p>
              ))}
              <p className="text-azul-300">
                <span className="anim-parpadeo">▌</span>
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between mt-6 max-w-xl">
            <p className="text-[11px] font-mono uppercase tracking-wider text-gris-400">
              Servidor: localhost:3000 · {totales.predios} predios · {totales.capturas} capturas · Brigada: {totales.brigada}
            </p>
            <RelojVivo claro />
          </div>
        </div>
      </aside>

      {/* ===== Credencial de acceso ===== */}
      <main className="flex flex-col items-center justify-center px-6 py-10">
        <div className="w-full max-w-md anim-subir">
          <div className="lg:hidden mb-8 flex items-center justify-between">
            <Marca compacto />
            <PuntoEnLinea />
          </div>

          <div className="bg-white rounded-lg border border-gris-200 shadow-[0_28px_70px_-28px_rgba(11,20,36,0.4)] overflow-hidden">
            <div className="bg-marino-900 bg-marino-textura px-7 py-4 flex items-center justify-between">
              <p className="font-display font-bold uppercase tracking-wide text-white text-lg">Acceso al sistema</p>
              <Icono nombre="escudo" className="w-5 h-5 text-azul-300" />
            </div>

            <div className="p-7">
              <div className="grid grid-cols-2 gap-2 p-1 bg-gris-100 rounded-md border border-gris-200" role="tablist">
                {(
                  [
                    { r: "notificador" as Rol, label: "Notificador", icono: "usuario" },
                    { r: "admin" as Rol, label: "Administrador", icono: "escudo" },
                  ]
                ).map((o) => (
                  <button
                    key={o.r}
                    role="tab"
                    aria-selected={rol === o.r}
                    onClick={() => {
                      setRol(o.r);
                      setError(null);
                    }}
                    className={`flex items-center justify-center gap-2 rounded px-3 py-2.5 font-display font-bold uppercase tracking-wide text-[15px] transition-all duration-200 ${
                      rol === o.r
                        ? "bg-azul-500 text-white shadow-md shadow-azul-500/30 -translate-y-px"
                        : "text-marino-600 hover:bg-white hover:text-marino-800"
                    }`}
                  >
                    <Icono nombre={o.icono} className="w-4 h-4" />
                    {o.label}
                  </button>
                ))}
              </div>

              <div className="mt-6 space-y-4" key={rol}>
                <p className="text-[13px] text-marino-600 leading-relaxed">
                  {rol === "notificador"
                    ? "Selecciona tu nombre de la plantilla oficial para abrir tu jornada. Solo podrás capturar los predios que te asigne la coordinación."
                    : "Selecciona tu usuario de coordinación e ingresa la contraseña para asignar rutas y supervisar a la brigada."}
                </p>

                {rol === "notificador" ? (
                  <label className="block">
                    <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-marino-600">
                      Brigada oficial · {brigada.length} notificadores
                    </span>
                    <select
                      autoFocus
                      value={selNotif}
                      onChange={(e) => setSelNotif(e.target.value)}
                      className="mt-1.5 w-full rounded-md border border-gris-300 bg-gris-50 px-3.5 py-2.5 text-[14.5px] text-tinta outline-none transition-all focus:border-azul-500 focus:bg-white focus:ring-4 focus:ring-azul-500/15"
                    >
                      <option value="">— Selecciona tu nombre —</option>
                      {brigada.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.empleado} · {n.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <>
                    <label className="block">
                      <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-marino-600">Usuario de coordinación</span>
                      <select
                        autoFocus
                        value={selAdmin}
                        onChange={(e) => setSelAdmin(e.target.value)}
                        className="mt-1.5 w-full rounded-md border border-gris-300 bg-gris-50 px-3.5 py-2.5 text-[14.5px] text-tinta outline-none transition-all focus:border-azul-500 focus:bg-white focus:ring-4 focus:ring-azul-500/15"
                      >
                        <option value="">— Selecciona administrador —</option>
                        {ADMINISTRADORES.map((a) => (
                          <option key={a.num} value={a.num}>
                            {a.num} · {a.nombre}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-marino-600">Contraseña</span>
                      <input
                        type="password"
                        value={codigo}
                        onChange={(e) => setCodigo(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && entrar()}
                        placeholder="••••••••••••"
                        className="mt-1.5 w-full rounded-md border border-gris-300 bg-gris-50 px-3.5 py-2.5 font-mono tracking-[0.2em] text-tinta outline-none transition-all focus:border-azul-500 focus:bg-white focus:ring-4 focus:ring-azul-500/15"
                      />
                      <span className="mt-2 flex items-center gap-1.5 text-[11px] font-mono text-gris-500">
                        <Icono nombre="candado" className="w-3.5 h-3.5 shrink-0" />
                        Acceso restringido a la coordinación del organismo.
                      </span>
                    </label>
                  </>
                )}

                {error && (
                  <p className="anim-aparecer flex items-center gap-2 rounded-md bg-[#fdeae8] border border-[#d92d20]/30 px-3 py-2 text-[13px] font-medium text-[#a8251a]">
                    <Icono nombre="info" className="w-4 h-4 shrink-0" />
                    {error}
                  </p>
                )}

                <button
                  onClick={entrar}
                  disabled={cargando}
                  className="group w-full flex items-center justify-center gap-2.5 rounded-md bg-azul-500 hover:bg-azul-600 active:scale-[0.98] disabled:opacity-70 text-white font-display font-bold uppercase tracking-wider text-lg px-4 py-3.5 transition-all shadow-[0_12px_30px_-8px_rgba(27,93,224,0.6)]"
                >
                  {cargando ? (
                    <>
                      <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                      Conectando…
                    </>
                  ) : (
                    <>
                      <Icono nombre={rol === "notificador" ? "ruta" : "torre"} className="w-5 h-5 transition-transform group-hover:translate-x-0.5" />
                      {rol === "notificador" ? "Iniciar jornada" : "Entrar al tablero"}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <p className="mt-5 text-center text-[11.5px] font-mono text-marino-600 leading-relaxed">
            Socket en vivo · eventos <span className="text-azul-500">datos-dispositivo</span> →{" "}
            <span className="text-azul-500">datos-actualizados</span>
            <br />
            Abre dos pestañas (notificador + administrador) para ver la sincronización.
          </p>
        </div>
      </main>
    </div>
  );
}
