/**
 * A dónde lleva un cálculo guardado desde fuera de su calculadora (p. ej. la tabla de cálculos de la carpeta).
 *
 * - Cálculo con calculadora y lista «Guardados» propia → esa lista con `?saved=<id>`: la página abre la pestaña
 *   «Guardados» y despliega el cálculo (ahí están imprimir, PDF, mail, editar).
 * - Haber de caja → se reabre en su pantalla (`?edit=<id>`): su lista no tiene detalle desplegable.
 * - Otro cálculo con calculadora (civil, liquidación, ofrecimientos laborales…) → «Mis cálculos» con `?saved=<id>`.
 * - Montos cargados a mano en la carpeta (Reclamado/Ofertado sin `classType`) → ninguno: no hay nada que abrir.
 */
import { esHaberCajaGuardado } from "sections/forms/wizard/calc-previsional/haber-caja/formModel/valoresDesdeGuardado";

/** Parámetro de la URL que pide desplegar un cálculo en la lista de guardados. */
export const SAVED_PARAM = "saved";

export const RUTA_MIS_CALCULOS = "/apps/calc";

export interface DestinoCalculo {
	to: string;
	/** Texto del botón / tooltip. */
	label: string;
	kind: "guardados" | "reabrir" | "mis-calculos";
}

/**
 * Listas «Guardados» por classType. Solo listan cálculos de tipo «Calculado». Civil no está: su lista de guardados
 * (SavedCivil) filtra por "calculado" en minúscula y nunca muestra nada; sus cálculos se abren en «Mis cálculos».
 */
const GUARDADOS: Record<string, { ruta: string; nombre: string }> = {
	laboral: { ruta: "/apps/calc/labor", nombre: "Guardados laborales" },
	intereses: { ruta: "/apps/calc/intereses", nombre: "Guardados de intereses" },
	previsional: { ruta: "/apps/calc/previsional", nombre: "Guardados previsionales" },
};

type CalcLike = { _id?: string; classType?: string; subClassType?: string; type?: string; folderId?: string | null };

/** true si el registro salió de una calculadora (y no es un monto cargado a mano en la carpeta). */
export const esDeCalculadora = (calc: CalcLike | null | undefined): boolean => !!calc?._id && !!calc?.classType;

export function destinoCalculo(calc: CalcLike | null | undefined): DestinoCalculo | null {
	if (!esDeCalculadora(calc)) return null;
	const id = String(calc!._id);

	if (esHaberCajaGuardado(calc)) {
		const params = new URLSearchParams({ edit: id });
		if (calc!.folderId) params.set("folder", String(calc!.folderId));
		return { to: `/apps/calc/previsional/haber-caja?${params.toString()}`, label: "Abrir el haber de caja", kind: "reabrir" };
	}

	const guardados = GUARDADOS[calc!.classType as string];
	if (guardados && calc!.type === "Calculado") {
		return { to: `${guardados.ruta}?${SAVED_PARAM}=${encodeURIComponent(id)}`, label: `Abrir en ${guardados.nombre}`, kind: "guardados" };
	}

	return { to: `${RUTA_MIS_CALCULOS}?${SAVED_PARAM}=${encodeURIComponent(id)}`, label: "Abrir en Mis cálculos", kind: "mis-calculos" };
}

/** Retroactivo previsional (no haber de caja): admite descargar el PDF y reabrir el wizard desde la carpeta. */
export const esRetroactivoPrevisional = (calc: CalcLike | null | undefined): boolean =>
	!!calc && calc.classType === "previsional" && calc.type === "Calculado" && !esHaberCajaGuardado(calc);

/** Reabrir un retroactivo previsional en el wizard (`?edit=`), igual que «Editar y recalcular» de sus guardados. */
export function rutaEditarRetroactivo(calc: CalcLike): string {
	const params = new URLSearchParams({ edit: String(calc._id) });
	if (calc.folderId) params.set("folder", String(calc.folderId));
	return `/apps/calc/previsional?${params.toString()}`;
}

const CLASES: Record<string, string> = {
	laboral: "Laboral",
	civil: "Civil",
	intereses: "Intereses",
	liquidacion: "Liquidación",
	previsional: "Previsional",
};

const SUBCLASES: Record<string, string> = {
	despido: "Despido",
	"liquidación final": "Liquidación final",
	art: "Riesgos del trabajo",
	retroactivo: "Retroactivo",
	haberCaja: "Haber de caja",
};

/**
 * Qué calculadora produjo el cálculo, para mostrarlo en la carpeta: «Previsional · Retroactivo», «Laboral · Despido»,
 * «Intereses». En intereses `subClassType` son códigos de tasa: no se muestran. null para montos cargados a mano.
 */
export function etiquetaCalculo(calc: CalcLike | null | undefined): string | null {
	if (!esDeCalculadora(calc)) return null;
	const clase = CLASES[calc!.classType as string] || calc!.classType!;
	const sub = calc!.classType === "intereses" ? null : SUBCLASES[calc!.subClassType || ""] || null;
	return sub ? `${clase} · ${sub}` : clase;
}
