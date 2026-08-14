/**
 * Evidencia fotográfica.
 * Lee el archivo, lo re-escala (máx. 1000px por lado) y lo
 * comprime como JPEG para que quepa en la base de datos local.
 */
export function procesarFoto(archivo: File, maxLado = 1000, calidad = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!archivo.type.startsWith("image/")) {
      reject(new Error("El archivo seleccionado no es una imagen."));
      return;
    }
    const lector = new FileReader();
    lector.onerror = () => reject(new Error("No se pudo leer el archivo."));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("La imagen no es válida."));
      img.onload = () => {
        try {
          const escala = Math.min(1, maxLado / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * escala));
          const h = Math.max(1, Math.round(img.height * escala));
          const lienzo = document.createElement("canvas");
          lienzo.width = w;
          lienzo.height = h;
          const ctx = lienzo.getContext("2d");
          if (!ctx) throw new Error("canvas");
          ctx.drawImage(img, 0, 0, w, h);
          resolve(lienzo.toDataURL("image/jpeg", calidad));
        } catch {
          reject(new Error("No se pudo procesar la imagen."));
        }
      };
      img.src = lector.result as string;
    };
    lector.readAsDataURL(archivo);
  });
}
