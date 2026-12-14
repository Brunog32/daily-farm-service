/** Escala (w, h) para que el lado mayor no pase de maxSide, sin agrandar. */
export const fitWithin = (w, h, maxSide) => {
    if (!(w > 0 && h > 0)) throw new Error('Dimensiones inválidas');
    const scale = Math.min(1, maxSide / Math.max(w, h));
    return { width: Math.round(w * scale), height: Math.round(h * scale) };
};
