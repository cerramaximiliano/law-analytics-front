// Paso «Etapa previa» del alta manual de una carpeta (17/12/2026): qué se eligió y qué se manda.
// Las mismas opciones que la sección «Etapa previa» de Información General: mediación y etapa administrativa
// (seguimiento de Mi ANSES o ANSES carga manual). La carga manual de ANSES vive en `datosCaso.ts`.

export interface EtapaPreviaElegida {
	mediacion?: boolean;
	miAnses?: boolean;
	manual?: boolean;
}

export interface MediacionAlta {
	memberPreFolder?: string;
	numberPreFolder?: string;
	initialDatePreFolder?: string;
	finalDatePreFolder?: string;
	amountPreFolder?: string | number;
	descriptionPreFolder?: string;
}

export interface MiAnsesAlta {
	cuil?: string;
	clave?: string;
	frecuenciaDias?: 7 | 15;
	consentimiento?: boolean;
	/** El CUIL cargado ya está vinculado en otra carpeta (lo consulta el paso al completarlo): no se puede repetir. */
	yaVinculado?: { cuil: string; mensaje: string; folderId?: string | null } | null;
}

const limpio = (v: unknown): string => (typeof v === "string" ? v.trim() : v == null ? "" : String(v).trim());
export const soloDigitos = (v: unknown): string => limpio(v).replace(/\D/g, "");

export function cuilValido(cuil: string): boolean {
	const d = soloDigitos(cuil);
	if (d.length !== 11) return false;
	const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
	const suma = pesos.reduce((s, p, i) => s + p * Number(d[i]), 0);
	const resto = 11 - (suma % 11);
	const verificador = resto === 11 ? 0 : resto === 10 ? 9 : resto;
	return verificador === Number(d[10]);
}

/** El CUIL mientras se escribe: solo números, hasta 11, con los guiones puestos (20-12345678-6). */
export function formatearCuil(v: unknown): string {
	const d = soloDigitos(v).slice(0, 11);
	if (d.length <= 2) return d;
	if (d.length <= 10) return `${d.slice(0, 2)}-${d.slice(2)}`;
	return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`;
}

/** Qué decirle a quien escribe el CUIL: nada mientras está vacío o bien; `alSalir` avisa también si quedó incompleto. */
export function avisoCuil(cuil: unknown, alSalir = false): string | undefined {
	const d = soloDigitos(cuil);
	if (!d) return undefined;
	if (d.length < 11) return alSalir ? `Faltan números: el CUIL tiene 11 y hay ${d.length}` : undefined;
	return cuilValido(d) ? undefined : "El CUIL no es válido: revisá los 11 números";
}

/** La mediación tal como la guarda la carpeta (`preFolder`), sin campos vacíos; null si no hay nada. */
export function payloadMediacion(m?: MediacionAlta | null): Record<string, string | number> | null {
	if (!m) return null;
	const out: Record<string, string | number> = {};
	for (const k of ["memberPreFolder", "numberPreFolder", "initialDatePreFolder", "finalDatePreFolder", "descriptionPreFolder"] as const) {
		const v = limpio(m[k]);
		if (v) out[k] = v;
	}
	const monto = limpio(m.amountPreFolder).replace(/\./g, "").replace(",", ".");
	if (monto && Number.isFinite(Number(monto))) out.amountPreFolder = Number(monto);
	return Object.keys(out).length ? out : null;
}

/** Lo que falta para vincular Mi ANSES al crear la carpeta; null si está listo. */
export function errorMiAnsesAlta(a?: MiAnsesAlta | null): { campo: string; mensaje: string } | null {
	const cuil = soloDigitos(a?.cuil);
	if (!cuilValido(cuil))
		return { campo: "miAnsesAlta.cuil", mensaje: cuil ? "El CUIL no es válido: revisá los 11 números" : "Cargá el CUIL del cliente" };
	if (a?.yaVinculado && a.yaVinculado.cuil === cuil) return { campo: "miAnsesAlta.cuil", mensaje: a.yaVinculado.mensaje };
	if (!limpio(a?.clave)) return { campo: "miAnsesAlta.clave", mensaje: "Cargá la Clave de la Seguridad Social" };
	if (!a?.consentimiento) return { campo: "miAnsesAlta.consentimiento", mensaje: "Confirmá que el titular te autorizó" };
	return null;
}
