// Cuentas del PJN de una carpeta (30/12/2026, pedido de Estudio FS Abogados): con varias cuentas sincronizadas, todas
// las causas caen en Mis Carpetas y no se veía de qué abogado era cada una. Cada cuenta tiene etiqueta y abogado
// titular (Integraciones → PJN) y cada carpeta guarda de cuáles vino (`credentialIds`, lo escribe pjn-mis-causas).
import type { CampoFiltro } from "utils/filtrosPorCampo";

export interface CuentaPjnCruda {
	id: string;
	etiqueta?: string | null;
	abogadoUserId?: string | null;
	cuil?: string | null;
}

export interface CuentaPjn {
	id: string;
	nombre: string;
}

const limpio = (v?: string | null) => (v || "").replace(/\s+/g, " ").trim();

/**
 * Nombre visible de cada cuenta: el abogado titular y, si además tiene una etiqueta distinta, «Abogado · etiqueta».
 * Sin abogado, la etiqueta; sin nada, el CUIL. Dos cuentas que quedarían con el mismo nombre se distinguen por el CUIL.
 */
export function nombrarCuentasPjn(cuentas: CuentaPjnCruda[], nombreAbogado: (id?: string | null) => string | null): CuentaPjn[] {
	const base = cuentas.map((c, i) => {
		const abogado = limpio(c.abogadoUserId ? nombreAbogado(c.abogadoUserId) : "");
		const etiqueta = limpio(c.etiqueta);
		const distinta = etiqueta && etiqueta.toLocaleLowerCase("es") !== abogado.toLocaleLowerCase("es");
		const nombre = abogado ? (distinta ? `${abogado} · ${etiqueta}` : abogado) : etiqueta || limpio(c.cuil) || `Cuenta ${i + 1}`;
		return { id: String(c.id), nombre, cuil: limpio(c.cuil) };
	});
	return base.map((c) => {
		const repetido = base.filter((o) => o.nombre === c.nombre).length > 1;
		return { id: c.id, nombre: repetido && c.cuil && c.nombre !== c.cuil ? `${c.nombre} (${c.cuil})` : c.nombre };
	});
}

/** Nombres de las cuentas que cubren la carpeta, en el orden de la lista de cuentas. Vacío si no vino de ninguna. */
export function cuentasDeCarpeta(folder: { credentialIds?: unknown[] | null } | null | undefined, cuentas: CuentaPjn[]): string[] {
	const ids = new Set((folder?.credentialIds || []).map(String));
	if (!ids.size) return [];
	return cuentas.filter((c) => ids.has(c.id)).map((c) => c.nombre);
}

export const CAMPO_CUENTA_PJN = "cuentaPjn";

/**
 * Causas del PJN que no vinieron de ninguna cuenta vigente (30/12/2026): las cargadas por número de expediente y las
 * de una cuenta que ya se desvinculó (la carpeta conserva el id viejo en `credentialIds`).
 */
export const SIN_CUENTA_PJN = "Sin cuenta vinculada";

/** La carpeta es del PJN y ninguna cuenta vigente la cubre. */
export const esPjnSinCuenta = (folder: { pjn?: boolean; credentialIds?: unknown[] | null } | null | undefined, cuentas: CuentaPjn[]) =>
	folder?.pjn === true && cuentasDeCarpeta(folder, cuentas).length === 0;

/** La carpeta entra en el filtro «Cuenta PJN»: vino de alguna cuenta o es del PJN sin cuenta. */
export const tieneOpcionCuentaPjn = (folder: any, cuentas: CuentaPjn[]) =>
	cuentasDeCarpeta(folder, cuentas).length > 0 || esPjnSinCuenta(folder, cuentas);

/** Filtro «Cuenta PJN» de Mis Carpetas, con el mecanismo común de filtros por campo. «Sin cuenta vinculada» va al final. */
export const campoCuentaPjn = (cuentas: CuentaPjn[]): CampoFiltro<any> => ({
	id: CAMPO_CUENTA_PJN,
	label: "Cuenta PJN",
	valores: (f) => {
		const nombres = cuentasDeCarpeta(f, cuentas);
		return nombres.length ? nombres : esPjnSinCuenta(f, cuentas) ? [SIN_CUENTA_PJN] : [];
	},
	orden: cuentas.map((c) => c.nombre),
});
