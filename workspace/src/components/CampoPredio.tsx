import { useRef } from "react";
import { claveCompleta, soloDigitos } from "../lib/model";

interface Props {
  valor: string; // clave formateada: 564523-0
  onCambio: (clave: string) => void;
  autoFoco?: boolean;
  compacto?: boolean;
}

/**
 * Campo de captura de predio-vivienda.
 * El guion aparece automáticamente tras los 6 dígitos: 564523 → 564523-
 */
export default function CampoPredio({ valor, onCambio, autoFoco = false, compacto = false }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const digitos = soloDigitos(valor);
  const completa = claveCompleta(valor);

  const manejar = (crudo: string) => {
    const d = soloDigitos(crudo);
    onCambio(d.length >= 6 ? `${d.slice(0, 6)}-${d.slice(6)}` : d);
  };

  const caja = compacto ? "w-8 h-10 text-lg" : "w-10 h-14 text-2xl sm:w-11 sm:h-16 sm:text-3xl";

  const Caja = ({ idx }: { idx: number }) => {
    const ch = digitos[idx];
    const activa = digitos.length === idx;
    const llena = ch !== undefined;
    return (
      <div
        className={`${caja} grid place-items-center rounded-md border font-mono font-semibold tabular-nums transition-all duration-150 ${
          llena
            ? "border-marino-800/25 bg-white text-marino-900 shadow-sm"
            : activa
            ? "border-azul-500 bg-azul-50 text-azul-500 anim-pulso-azul"
            : "border-gris-300 bg-gris-100 text-gris-400"
        }`}
      >
        {llena ? ch : ""}
      </div>
    );
  };

  return (
    <div
      className="relative cursor-text"
      onClick={() => inputRef.current?.focus()}
      title="Haz clic y escribe la clave"
    >
      <input
        ref={inputRef}
        autoFocus={autoFoco}
        value={valor}
        onChange={(e) => manejar(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Backspace" && digitos.length > 0) {
            e.preventDefault();
            const d = digitos.slice(0, -1);
            onCambio(d.length >= 6 ? `${d.slice(0, 6)}-${d.slice(6)}` : d);
          }
        }}
        inputMode="numeric"
        autoComplete="off"
        aria-label="Clave de predio-vivienda"
        className="absolute inset-0 w-full h-full opacity-0 cursor-text"
      />

      <div className="flex items-center gap-1.5">
        {Array.from({ length: 6 }, (_, i) => (
          <Caja key={i} idx={i} />
        ))}

        <span
          className={`font-mono font-bold transition-all duration-200 ${
            compacto ? "text-2xl" : "text-3xl sm:text-4xl"
          } ${digitos.length >= 6 ? "text-azul-500 -translate-y-1" : "text-gris-300"}`}
        >
          -
        </span>

        {Array.from({ length: Math.max(2, digitos.length - 6) }, (_, i) => {
          const idx = 6 + i;
          const ch = digitos[idx];
          const activa = digitos.length === idx;
          const llena = ch !== undefined;
          return (
            <div
              key={idx}
              className={`${caja} grid place-items-center rounded-md border font-mono font-semibold tabular-nums transition-all duration-150 ${
                llena
                  ? "border-marino-800/25 bg-white text-marino-900 shadow-sm"
                  : activa
                  ? "border-azul-500 border-dashed bg-azul-50 text-azul-500 anim-pulso-azul"
                  : "border-gris-300 border-dashed bg-transparent text-gris-400"
              }`}
            >
              {llena ? ch : ""}
            </div>
          );
        })}

        <span
          className={`ml-2 inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider transition-all duration-300 ${
            completa ? "text-[#12915a] opacity-100" : "text-gris-400 opacity-80"
          }`}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
            {completa ? <path d="m4 12.5 5 5L20 6.5" /> : <circle cx="12" cy="12" r="8" />}
          </svg>
          {completa ? "Clave válida" : `Faltan ${Math.max(0, 7 - digitos.length)} díg${7 - digitos.length === 1 ? "ito" : "itos"}`}
        </span>
      </div>
    </div>
  );
}
