import axios from "utils/axios";

/**
 * Casos previsionales guardados solos al calcular (hub: services/previsionalCasoGuardadoService.js).
 * El caso es la unidad que se cobra: nace con el primer resultado del haber de caja (o del retroactivo independiente),
 * su haber de caja queda fijo y el reajustado y el retroactivo se varían sin costo hasta `gratisHasta`.
 * Reglas: la-ads/docs/producto/casos-previsionales-reglas.md.
 */
export interface CasoGuardado {
	id: string;
	tipo: "haber" | "retroactivo";
	titular: string;
	folderId: string | null;
	folderName: string;
	prestacion: string;
	fad: string;
	via: "credito" | "pack";
	pagadoEl: string;
	gratisHasta: string;
	vigente: boolean;
	tieneHR: boolean;
	tieneR: boolean;
	actualizadoEl?: string;
	/** Solo en la respuesta de un cálculo: el caso nació recién, o se volvió a pagar por recalcular pasado el plazo. */
	nuevo?: boolean;
	renovado?: boolean;
}

export interface CasoGuardadoDetalle extends CasoGuardado {
	formulario: any | null;
	hc: { input: any; entrada: any | null; resultado: any; datosVersion?: string; programa?: string; calculadoEl?: string } | null;
	hr: { reajuste: any; opciones?: any; respuesta: any; calculadoEl?: string } | null;
	r: { input: any; formulario?: any; respuesta: any; calculadoEl?: string } | null;
}

/** Lo que viaja en `_caso` dentro del cuerpo de un cálculo (las claves con «_» no llegan al motor). */
export interface MetaCaso {
	id?: string;
	nuevo?: boolean;
	renovar?: boolean;
	titular?: string;
	folderId?: string | null;
	folderName?: string;
	formulario?: any;
	opciones?: any;
}

const BASE = "/api/previsional/casos-guardados";

export async function listarCasosGuardados(filtro: { folderId?: string } = {}): Promise<CasoGuardado[]> {
	const { data } = await axios.get(BASE, { params: filtro });
	return Array.isArray(data?.casos) ? data.casos : [];
}
export async function obtenerCasoGuardado(id: string): Promise<CasoGuardadoDetalle> {
	const { data } = await axios.get(`${BASE}/${id}`);
	return data.caso;
}
export async function actualizarCasoGuardado(
	id: string,
	cambios: { titular?: string; folderId?: string | null; folderName?: string },
): Promise<CasoGuardado> {
	const { data } = await axios.patch(`${BASE}/${id}`, cambios);
	return data.caso;
}
export async function borrarCasoGuardado(id: string): Promise<void> {
	await axios.delete(`${BASE}/${id}`);
}

/** Id del caso al que pertenece una entrada (la marca la pantalla cuando el caso ya existe). */
export const idDeCaso = (input: any): string | null => (typeof input?._caso?.id === "string" ? input._caso.id : null);
/** La entrada marcada con su caso. */
export const marcarCaso = <T extends object>(input: T, id: string | null | undefined): T =>
	id ? ({ ...input, _caso: { id } } as T) : input;
/** La entrada con datos extra para el caso al que ya pertenece (opciones de pantalla, aceptación de un cobro). Sin caso, igual. */
export const conMeta = <T extends object>(input: T, meta: Partial<MetaCaso>): T => {
	const id = idDeCaso(input);
	return id ? ({ ...input, _caso: { id, ...meta } } as T) : input;
};

const dato = (e: any) => e?.response?.data || null;
/** El hub pide aceptar el cobro de un caso antes de calcular (caso nuevo, o recálculo pasado el plazo). */
export const pideConfirmarCaso = (e: any): boolean => e?.response?.status === 409 && !!dato(e)?.confirmarCaso;
export const esPlazoVencido = (e: any): boolean => e?.response?.status === 409 && !!dato(e)?.plazoVencido;
export const esCasoCerrado = (e: any): boolean => e?.response?.status === 409 && !!(dato(e)?.hcCerrado || dato(e)?.riCerrado);
/**
 * La cuenta paga caso por caso (sin pack y sin el cálculo en su plan) y no le queda ninguno: un caso nuevo se frena antes
 * de preguntar «Vas a usar 1 caso». Con el estado sin cargar no afirma nada (decide el hub).
 */
export const sinSaldoParaCasoNuevo = (
	estado: { cargado: boolean; packActivo: boolean; casos: { saldo?: number } | null },
	incluidoEnElPlan: boolean,
): boolean => estado.cargado && !estado.packActivo && !incluidoEnElPlan && !!estado.casos && !((estado.casos.saldo || 0) > 0);

export const esSinCasos = (e: any): boolean =>
	(e?.response?.status === 403 && !!dato(e)?.sinCreditos) || (e?.response?.status === 429 && !!dato(e)?.cupoCasos);
export const mensajeDe = (e: any, respaldo: string): string => dato(e)?.mensaje || dato(e)?.message || e?.mensaje || e?.message || respaldo;

/**
 * Corre un cálculo de un caso y, si el hub responde que el plazo sin costo terminó, pregunta y lo repite aceptando el
 * cobro. Devuelve null si la persona no acepta.
 */
export async function conPlazo<T>(
	llamar: (renovar: boolean) => Promise<T>,
	preguntar: (mensaje: string) => Promise<boolean>,
): Promise<T | null> {
	try {
		return await llamar(false);
	} catch (e: any) {
		if (!esPlazoVencido(e)) throw e;
		if (!(await preguntar(mensajeDe(e, "El plazo para variar este caso terminó. Recalcularlo usa 1 caso.")))) return null;
		return llamar(true);
	}
}

export const fechaCorta = (d?: string | null): string => {
	if (!d) return "";
	// una fecha sin hora (AAAA-MM-DD) es ese día, no la medianoche de Greenwich
	const dia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
	if (dia) return `${dia[3]}/${dia[2]}/${dia[1]}`;
	const f = new Date(d);
	return Number.isNaN(f.getTime())
		? ""
		: f.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Argentina/Buenos_Aires" });
};

/**
 * El caso guardado en la forma de un haber de caja guardado, para reabrirlo con el mismo código (valoresDesdeCalculadora,
 * calculoDesdeGuardado). null si el caso no es de haber o no trae su cálculo.
 */
export function calculadoraDesdeCaso(d: CasoGuardadoDetalle | null): any | null {
	if (!d || d.tipo !== "haber" || !d.hc?.resultado) return null;
	const input = marcarCaso(d.hc.entrada || d.hc.input || {}, d.id);
	const hr = d.hr?.opciones && d.hr?.respuesta?.reajustado ? d.hr : null;
	return {
		_id: d.id,
		classType: "previsional",
		subClassType: "haberCaja",
		date: d.pagadoEl,
		updatedAt: d.hc.calculadoEl || d.pagadoEl,
		user: d.titular,
		folderId: d.folderId,
		folderName: d.folderName,
		variables: {
			// el titular vigente es el del caso (se puede cambiar después de calcular)
			...(d.formulario ? { formulario: { ...d.formulario, reclamante: d.titular } } : {}),
			input,
			resultado: d.hc.resultado,
			datosVersion: d.hc.datosVersion || "",
			programa: d.hc.programa || "",
			...(hr
				? {
						reajuste: {
							opciones: hr.opciones,
							entrada: hr.respuesta.reajuste || hr.reajuste,
							resultado: hr.respuesta.reajustado,
							entradaRetroactivo: hr.respuesta.entradaRetroactivo,
							datosVersion: hr.respuesta.datosVersion,
							seriesVersion: hr.respuesta.seriesVersion,
						},
				  }
				: {}),
		},
	};
}
