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

/** Filtro «Cuenta PJN» de Mis Carpetas, con el mecanismo común de filtros por campo. */
export const campoCuentaPjn = (cuentas: CuentaPjn[]): CampoFiltro<any> => ({
	id: CAMPO_CUENTA_PJN,
	label: "Cuenta PJN",
	valores: (f) => cuentasDeCarpeta(f, cuentas),
});
