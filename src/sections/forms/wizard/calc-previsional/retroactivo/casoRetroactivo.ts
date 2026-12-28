import { AVISO_SOBRESCRIBE } from "sections/addons/ConfirmarCaso";
import type { PedidoConfirmacion } from "sections/addons/ConfirmarCaso";
import { conPlazo, pideConfirmarCaso } from "services/casosGuardadosService";
import type { MetaCaso } from "services/casosGuardadosService";

const MARCA_CARPETA = "__CAUSA_VINCULADA__";
/** Titular del cálculo: el nombre cargado o, con carpeta vinculada, el de la carpeta. */
export const titularDe = (values: any): string =>
	typeof values?.reclamante === "string" && values.reclamante.startsWith(MARCA_CARPETA)
		? values.folderName || ""
		: String(values?.reclamante || "").trim();

/** El caso del retroactivo: el propio (independiente ya calculado) o el del haber del que sale, si sigue vinculado. */
export function idCasoDe(values: any): string | null {
	const origen = values?.cadenaOrigen && !values.cadenaOrigen.origenBorrado ? values.cadenaOrigen : null;
	return values?.casoId || origen?.casoId || null;
}

interface Pedido<T> {
	input: object;
	values: any;
	/** El caso ya tiene un retroactivo guardado: recalcular lo reemplaza. */
	hayGuardado: boolean;
	/** Días en que un caso se varía sin costo (para el aviso). */
	dias: number;
	confirmar: (p: PedidoConfirmacion) => Promise<boolean>;
	calcular: (input: any) => Promise<T>;
}

/**
 * Calcula un retroactivo respetando las reglas de casos (la-ads/docs/producto/casos-previsionales-reglas.md):
 *   - con un cálculo guardado del caso, avisa antes que se reemplaza;
 *   - si el plazo sin costo terminó, pregunta antes de usar otro caso;
 *   - un retroactivo independiente es un caso propio: si el hub pide aceptarlo (cuentas con pack o con casos sueltos; con
 *     el retroactivo conservado en el plan no lo pide), pregunta y lo acepta.
 * Devuelve el resultado, o null si la persona no acepta alguno de los avisos.
 */
export async function calcularConCaso<T>({ input, values, hayGuardado, dias, confirmar, calcular }: Pedido<T>): Promise<T | null> {
	const idCaso = idCasoDe(values);
	if (idCaso && hayGuardado) {
		const sigue = await confirmar({ titulo: "Reemplazar el retroactivo guardado", texto: AVISO_SOBRESCRIBE, aceptar: "Recalcular" });
		if (!sigue) return null;
	}
	const meta: MetaCaso = idCaso
		? { id: idCaso, formulario: values }
		: {
				titular: titularDe(values),
				folderId: values.folderId || null,
				folderName: values.folderId ? values.folderName || "" : "",
				formulario: values,
		  };
	const llamar = (extra: Partial<MetaCaso> = {}) => calcular({ ...input, _caso: { ...meta, ...extra } });
	try {
		return await conPlazo(
			(renovar) => llamar(renovar ? { renovar: true } : {}),
			(mensaje) => confirmar({ titulo: "El plazo sin costo terminó", texto: mensaje, aceptar: "Usar 1 caso" }),
		);
	} catch (e: any) {
		if (!pideConfirmarCaso(e)) throw e;
		const acepta = await confirmar({
			titulo: "Vas a usar 1 caso",
			texto: `Retroactivo de ${titularDe(values) || "este titular"}: es un caso propio.`,
			puntos: [
				"El inicio de las diferencias y la fecha del haber percibido quedan fijos.",
				`Importes, movilidad, topes e intereses se varían sin costo durante ${dias} días.`,
				"El caso se guarda solo.",
			],
			aceptar: "Calcular",
		});
		if (!acepta) return null;
		return llamar({ nuevo: true });
	}
}
