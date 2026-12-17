/**
 * Lector mínimo de hojas Excel 2.0 a 4.0 (.xls «plano», sin contenedor), que es lo que exporta Lex Doctor (16/12/2026).
 * Devuelve la matriz de celdas con las filas vacías en su lugar. Los .xls de Excel 97-2003 (con contenedor) no se leen acá.
 */

export class XlsNoSoportado extends Error {}

const BOF = new Set([0x0009, 0x0209, 0x0409]);
const CODEPAGES: Record<number, string> = { 1250: "windows-1250", 1252: "windows-1252", 437: "ibm437", 850: "ibm850", 10000: "macintosh" };

/** Número con hasta 10 decimales, sin ceros de más («30421», «12.5»). */
const numero = (n: number): string => (Number.isInteger(n) ? String(n) : String(Number(n.toFixed(10))));

function rk(v: DataView, off: number): number {
	const raw = v.getInt32(off, true);
	let n: number;
	if (raw & 2) n = raw >> 2;
	else {
		// 30 bits altos de un doble IEEE: se arma con los 32 bits bajos en cero.
		const buf = new DataView(new ArrayBuffer(8));
		buf.setInt32(4, raw & ~3, true);
		n = buf.getFloat64(0, true);
	}
	return raw & 1 ? n / 100 : n;
}

export function esXlsViejo(buffer: ArrayBuffer): boolean {
	if (buffer.byteLength < 4) return false;
	return BOF.has(new DataView(buffer).getUint16(0, true));
}

export function leerXlsViejo(buffer: ArrayBuffer): string[][] {
	if (!esXlsViejo(buffer)) throw new XlsNoSoportado("No es una hoja de Excel 2.0 a 4.0");
	const v = new DataView(buffer);
	const bytes = new Uint8Array(buffer);
	let decoder = new TextDecoder("windows-1252");
	const filas: string[][] = [];
	const poner = (fila: number, col: number, valor: string) => {
		if (fila > 65535 || col > 255) return;
		while (filas.length <= fila) filas.push([]);
		const f = filas[fila];
		while (f.length <= col) f.push("");
		f[col] = valor;
	};
	let pos = 0;
	while (pos + 4 <= buffer.byteLength) {
		const id = v.getUint16(pos, true);
		const largo = v.getUint16(pos + 2, true);
		const d = pos + 4;
		pos = d + largo;
		if (pos > buffer.byteLength) break;
		if (id === 0x000a) break; // EOF
		if (id === 0x0042 && largo >= 2) {
			const cp = CODEPAGES[v.getUint16(d, true)];
			if (cp) {
				try {
					decoder = new TextDecoder(cp);
				} catch {
					/* se queda con windows-1252 */
				}
			}
			continue;
		}
		if (largo < 4) continue;
		const fila = v.getUint16(d, true);
		const col = v.getUint16(d + 2, true);
		// Excel 2: 3 bytes de atributos tras fila y columna; Excel 3 y 4: 2 bytes de formato.
		if (id === 0x0004 && largo >= 8)
			poner(fila, col, decoder.decode(bytes.subarray(d + 8, d + 8 + Math.min(v.getUint8(d + 7), largo - 8))));
		else if (id === 0x0204 && largo >= 8)
			poner(fila, col, decoder.decode(bytes.subarray(d + 8, d + 8 + Math.min(v.getUint16(d + 6, true), largo - 8))));
		else if (id === 0x0003 && largo >= 15) poner(fila, col, numero(v.getFloat64(d + 7, true)));
		else if (id === 0x0203 && largo >= 14) poner(fila, col, numero(v.getFloat64(d + 6, true)));
		else if (id === 0x0002 && largo >= 9) poner(fila, col, String(v.getUint16(d + 7, true)));
		else if (id === 0x027e && largo >= 10) poner(fila, col, numero(rk(v, d + 6)));
	}
	return filas;
}
