import { registrarLog } from "./db";

/**
 * Capa de transporte en tiempo real.
 *
 * Replica el comportamiento del servidor Node/Socket.IO:
 *   socket.on("datos-dispositivo") → console.log("Datos recibidos") → io.emit("datos-actualizados")
 *
 * Funciona entre pestañas/ventanas del navegador vía BroadcastChannel,
 * de modo que el panel del notificador y el del administrador se
 * sincronizan al instante, igual que con el servidor real en :3000.
 */

type Oyente = (datos: unknown) => void;

class CanalTiempoReal {
  readonly id: string;
  private bc: BroadcastChannel | null = null;
  private oyentes = new Map<string, Set<Oyente>>();

  constructor(nombre: string) {
    this.id = Math.random().toString(36).slice(2, 8);
    try {
      this.bc = new BroadcastChannel(nombre);
      this.bc.onmessage = (ev: MessageEvent) => {
        const { evento, datos } = ev.data as { evento: string; datos: unknown };
        this.despachar(evento, datos);
      };
    } catch {
      this.bc = null; // navegadores sin BroadcastChannel: solo eventos locales
    }
    registrarLog("sistema", `Cliente conectado (pestaña ${this.id})`);
  }

  on(evento: string, fn: Oyente): () => void {
    if (!this.oyentes.has(evento)) this.oyentes.set(evento, new Set());
    this.oyentes.get(evento)!.add(fn);
    return () => this.oyentes.get(evento)?.delete(fn);
  }

  private despachar(evento: string, datos: unknown): void {
    this.oyentes.get(evento)?.forEach((fn) => {
      try {
        fn(datos);
      } catch {
        /* un oyente roto no tumba al resto */
      }
    });
  }

  /** Equivale a socket.emit del cliente + manejo del servidor. */
  emit(evento: string, datos: unknown): void {
    // — lado "servidor" —
    if (evento === "datos-dispositivo") {
      const d = datos as { predio?: string; estatus?: number; notificadorNombre?: string };
      registrarLog(
        "evento",
        `Datos recibidos: { predio: ${d.predio ?? "?"}, estatus: ${d.estatus ?? "?"}, notificador: ${d.notificadorNombre ?? "?"} }`
      );
      // io.emit → todos los clientes (esta pestaña y las demás)
      this.emit("datos-actualizados", datos);
      registrarLog("ok", `datos-actualizados → emitido a todos los clientes`);
      return;
    }

    // — reparto al resto de pestañas —
    try {
      this.bc?.postMessage({ evento, datos });
    } catch {
      /* sin canal abierto */
    }
    // — entrega local —
    this.despachar(evento, datos);
  }
}

export const socket = new CanalTiempoReal("hidroruta-canal");
