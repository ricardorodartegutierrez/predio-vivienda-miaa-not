import { useEffect, useState } from "react";
import { Sesion } from "./lib/model";
import { asegurarPlantilla, borrarSesion, cargarSesion, guardarSesion } from "./lib/db";
import { socket } from "./lib/socket";
import { ToastHost, avisar } from "./components/ui";
import Login from "./components/Login";
import PanelNotificador from "./components/PanelNotificador";
import PanelAdmin from "./components/PanelAdmin";

export default function App() {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    // Plantilla oficial: la brigada (23 notificadores) y la coordinación
    // (3 administradores) se cargan una sola vez. Capturas y asignaciones
    // inician vacías y se llenan con datos reales en tiempo real.
    asegurarPlantilla();
    setSesion(cargarSesion());
    setListo(true);
  }, []);

  // La sesión vive en sessionStorage: cada pestaña puede ser
  // notificador o administrador de forma independiente.

  if (!listo) {
    return (
      <div className="min-h-screen grid place-items-center bg-marino-900 bg-marino-textura">
        <div className="text-center">
          <div className="mx-auto w-10 h-10 rounded-full border-2 border-azul-300/30 border-t-azul-300 animate-spin" />
          <p className="mt-4 font-mono text-sm uppercase tracking-[0.25em] text-azul-300">
            Conectando al servidor…
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      {sesion === null && (
        <Login
          onLogin={(s) => {
            guardarSesion(s);
            setSesion(s);
          }}
        />
      )}
      {sesion?.rol === "notificador" && (
        <PanelNotificador
          sesion={sesion}
          onLogout={() => {
            borrarSesion();
            setSesion(null);
            avisar("Sesión cerrada · vuelve pronto", "info");
          }}
        />
      )}
      {sesion?.rol === "admin" && (
        <PanelAdmin
          sesion={sesion}
          onLogout={() => {
            borrarSesion();
            setSesion(null);
            avisar("Sesión cerrada · vuelve pronto", "info");
          }}
        />
      )}
      <ToastHost />
      <span className="hidden">{socket.id}</span>
    </>
  );
}
