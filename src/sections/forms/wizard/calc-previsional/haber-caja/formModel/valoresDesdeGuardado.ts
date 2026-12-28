// Haber de caja guardado: reabrirlo en el formulario y llevarlo al retroactivo como haber percibido.
import dayjs from "utils/dayjs-config";
import { HaberCajaInput, HaberCajaResultado, PartePension, SerieMensualHaberCaja, TiempoAMD } from "services/haberCajaService";
import {
	armarEntradaHaberCaja,
	CAUSA_VINCULADA,
	HaberCajaValues,
	nuevaFilaAutonomo,
	nuevaFilaRemuneracion,
	TiempoTexto,
	titularDe,
	valoresIniciales,
} from "./haberCajaFormModel";

export const SUBCLASE_HABER_CAJA = "haberCaja";

/** ¿El cálculo guardado es un haber de caja? */
export const esHaberCajaGuardado = (calc: any): boolean => calc?.classType === "previsional" && calc?.subClassType === SUBCLASE_HABER_CAJA;

/** ¿El guardado tiene datos suficientes para reabrirse? */
export function sePuedeReabrirHaberCaja(calc: any): boolean {
	const v = calc?.variables;
	return esHaberCajaGuardado(calc) && !!(v && (v.formulario || v.input));
}

/** Lo que devuelven los listados: el haber de caja sin las remuneraciones ni el detalle por fila (se pide entero al reabrir). */
export const esGuardadoSinDetalle = (calc: any): boolean => !!calc?.variables?.sinDetalle;

const aTexto = (t?: TiempoAMD | number | null): TiempoTexto => {
	if (typeof t === "number") return { a: String(Math.floor(t / 12) || ""), m: String(t % 12 || ""), d: "" };
	return { a: t?.a ? String(t.a) : "", m: t?.m ? String(t.m) : "", d: t?.d ? String(t.d) : "" };
};
const importeTexto = (n: number) => String(n).replace(".", ",");
const mesTexto = (p?: string | null) => (p && /^\d{4}-\d{2}$/.test(p) ? `${p.slice(5, 7)}/${p.slice(0, 4)}` : p || "");

/**
 * Filas de la grilla a partir de las remuneraciones de la entrada del motor. El guardado no repite las remuneraciones en el
 * formulario (son las mismas de `input`): al reabrir se rearman acá. La fila cuya moneda quedó en automática vuelve vacía.
 */
export const filasDesdeInput = (input?: HaberCajaInput | null) =>
	(input?.remuneraciones || []).map((r) =>
		nuevaFilaRemuneracion(
			mesTexto(r.periodo),
			importeTexto(r.importe),
			mesTexto(r.hasta),
			r.monedaAutomatica ? "" : r.moneda || "",
			r.dias ? String(r.dias) : "",
		),
	);

/** El formulario que se guarda: sin las remuneraciones (quedan en `input`, con sus días; ver `filasDesdeInput`). */
export function formularioParaGuardar(values: HaberCajaValues): Omit<HaberCajaValues, "remuneraciones"> {
	const resto: Partial<HaberCajaValues> = { ...values };
	delete resto.remuneraciones;
	return resto as Omit<HaberCajaValues, "remuneraciones">;
}

/** Valores del formulario desde la entrada del motor (guardados sin `formulario`). */
export function valoresDesdeInput(input: HaberCajaInput, datosExpediente?: any): HaberCajaValues {
	const base = valoresIniciales();
	const anticipada = input.anticipada;
	return {
		...base,
		reclamante: datosExpediente?.reclamante || "",
		// la anticipada llega al motor como jubilación con reducción: en el selector es una prestación aparte
		prestacion:
			anticipada && (input.prestacion || "jubilacion") === "jubilacion"
				? "anticipada"
				: input.prestacion === "pension" && input.viaPension === "pbu"
				? "pensionJubilacion"
				: input.prestacion || "jubilacion",
		anticipada: false,
		pensionDerivada: !!input.pensionDerivada,
		pensionDerivadaPorcentaje: input.pensionDerivada?.porcentaje ?? "",
		pensionDerivadaFallecimiento: input.pensionDerivada?.fallecimiento || "",
		tipoAfiliado: input.tipoAfiliado === "irregular" ? "irregular" : "regular",
		conyuges: input.derechohabientes?.conyuges ? String(input.derechohabientes.conyuges) : "",
		hijosMenores: input.derechohabientes?.hijosMenores ? String(input.derechohabientes.hijosMenores) : "",
		hijosIncapacitados: input.derechohabientes?.hijosIncapacitados ? String(input.derechohabientes.hijosIncapacitados) : "",
		hijosHasta: (input.derechohabientes?.hijosHasta || []).map((m) => mesTexto(m)).join(", "),
		excedentesPBU: typeof input.aniosPBU === "number" && input.aniosPBU >= 30 ? String(Math.min(input.aniosPBU - 30, 15)) : "",
		anticipadaPorcentaje: anticipada && typeof anticipada === "object" && anticipada.porcentaje !== undefined ? anticipada.porcentaje : "",
		anticipadaConversion: anticipada && typeof anticipada === "object" && anticipada.conversion ? mesTexto(anticipada.conversion) : "",
		porcentajePension: input.porcentajePension ?? "",
		programa: input.programa || "ansesPrpa",
		fad: input.fechas?.fad || "",
		cese: input.fechas?.cese || "",
		solicitud: input.fechas?.solicitud || "",
		alta: input.fechas?.alta || "",
		acuerdo: input.fechas?.acuerdo || "",
		inicioPago: input.fechas?.inicialPago || "",
		promedioDesde: input.periodoPromedio?.desde || "",
		promedioHasta: input.periodoPromedio?.hasta || "",
		zonaAustral: !!input.zonaAustral,
		reciprocidad: input.prorrataReciprocidad ?? "",
		reciprocidadAlcance: input.reciprocidadAlcance || "pbu",
		servicios: {
			n: { antes: aTexto(input.servicios?.n?.antes), despues: aTexto(input.servicios?.n?.despues) },
			m: { antes: aTexto(input.servicios?.m?.antes), despues: aTexto(input.servicios?.m?.despues) },
			p: { antes: aTexto(input.servicios?.p?.antes), despues: aTexto(input.servicios?.p?.despues) },
		},
		excedente35: input.excedente35 || "",
		remuneraciones: filasDesdeInput(input),
		autonomos: (input.autonomo?.periodos || []).map((p) => nuevaFilaAutonomo(p.desde, p.hasta, p.categoria)),
		sinEquiparacion: input.autonomo?.equivalencia === false,
		mesActualizacion: input.mesActualizacion === "acuerdo" ? "acuerdo" : "cesacion",
		papRecalculoDesde: input.papRecalculoDesde === "2007-09" ? "2007-09" : "2007-07",
		topeArt9: input.topeArt9 !== false,
		topeArt14: input.topeArt14 !== false,
		divisorW: input.divisorW === 120 ? "120" : input.divisorW === "meses" ? "meses" : "",
		aplicarMaximo: input.aplicarMaximo !== false,
		aplicarMinimo: !!input.aplicarMinimo,
		minimo82: input.minimo82 === true ? "si" : input.minimo82 === false ? "no" : "",
		moratoria: !!input.moratoria,
		pbuAmpoAl: input.pbuAmpoAl === "cese" || input.pbuAmpoAl === "adquisicion" ? input.pbuAmpoAl : "",
	};
}

/** Valores iniciales para editar un haber de caja guardado; null si no se puede reabrir. */
export function valoresDesdeCalculadora(calc: any): HaberCajaValues | null {
	if (!sePuedeReabrirHaberCaja(calc)) return null;
	const v = calc.variables;
	const inicial = valoresIniciales();
	const base: HaberCajaValues = v.formulario
		? {
				...inicial,
				...v.formulario,
				servicios: { ...inicial.servicios, ...(v.formulario.servicios || {}) },
				// ids nuevos: los guardados pueden chocar con los de esta sesión. Los guardados anteriores traen las filas en el
				// formulario; los nuevos no las repiten y se rearman desde la entrada del motor
				remuneraciones: Array.isArray(v.formulario.remuneraciones)
					? v.formulario.remuneraciones.map((f: any) => nuevaFilaRemuneracion(f.periodo, f.importe, f.hasta, f.moneda, f.dias || ""))
					: filasDesdeInput(v.input),
				autonomos: (v.formulario.autonomos || []).map((f: any) => nuevaFilaAutonomo(f.desde, f.hasta, f.categoria)),
		  }
		: valoresDesdeInput(v.input, v.datosExpediente);
	if (!base.remuneraciones.length) base.remuneraciones = inicial.remuneraciones;
	// guardados anteriores: la anticipada era una casilla sobre la jubilación
	if (base.prestacion === "jubilacion" && base.anticipada) base.prestacion = "anticipada";
	base.anticipada = false;
	// La carpeta vinculada manda la del documento (puede haberse vinculado después desde Guardados)
	const folderId = calc.folderId || "";
	const folderName = calc.folderId ? calc.folderName || base.folderName || "" : "";
	const titularGuardado = typeof base.reclamante === "string" && !base.reclamante.startsWith(CAUSA_VINCULADA) ? base.reclamante : "";
	return {
		...base,
		folderId,
		folderName,
		reclamante: folderId ? `${CAUSA_VINCULADA}${folderId}` : titularGuardado || v.datosExpediente?.reclamante || calc.user || "",
	};
}

/**
 * El haber reajustado guardado con el haber de caja (`variables.reajuste`), en la forma que usa el panel: las opciones de
 * la pantalla y la respuesta del hub rearmada con la entrada y el resultado del haber de caja. null si no hay o está incompleto.
 */
export function reajusteGuardado(v: any) {
	const g = v?.reajuste;
	if (!g || !g.opciones || !g.resultado || typeof g.resultado.haberPuro !== "number" || !g.entradaRetroactivo?.reclamado) return null;
	return {
		opciones: g.opciones,
		respuesta: {
			success: true,
			datosVersion: g.datosVersion || "",
			seriesVersion: g.seriesVersion || "",
			programa: v.programa || "",
			entrada: v.input,
			reajuste: g.entrada || {},
			caja: v.resultado,
			reajustado: g.resultado,
			entradaRetroactivo: g.entradaRetroactivo,
		},
		...(g.serieMensual?.filas?.length ? { serie: g.serieMensual } : {}),
	};
}

/**
 * El resultado guardado de un haber de caja, para mostrarlo al reabrirlo sin recalcular: la respuesta como la devolvió el
 * hub (entrada y resultado guardados, con la versión de los datos de entonces), los valores del formulario y la serie
 * mensual que se guardó con él. null si el guardado no trae el resultado completo (p. ej. viene de un listado).
 */
export function calculoDesdeGuardado(calc: any, values: HaberCajaValues | null) {
	const v = calc?.variables;
	if (!values || !v || v.sinDetalle || !v.input || !v.resultado || typeof v.resultado.haber !== "number") return null;
	const serie: SerieMensualHaberCaja | null = Array.isArray(v.serieMensual?.filas) && v.serieMensual.filas.length ? v.serieMensual : null;
	return {
		respuesta: {
			success: true,
			datosVersion: v.datosVersion || "",
			programa: v.programa || v.input.programa || "ansesPrpa",
			entrada: v.input as HaberCajaInput,
			resultado: { ...v.resultado, avisos: v.resultado.avisos || [] } as HaberCajaResultado,
		},
		input: v.input as HaberCajaInput,
		values,
		guardado: { fecha: (calc.updatedAt || calc.date || null) as string | null, serie, reajuste: reajusteGuardado(v) },
	};
}

// ---- cadena previsional: haber de caja → (haber de reajuste) → retroactivo ----

/** Prestación y fechas del haber de caja que identifican su caso en el cupo del pack (huella del hub). */
export interface CasoOrigen {
	prestacion: string;
	fechas: { fad: string; solicitud?: string; cese?: string };
}

/** El caso del haber de caja a partir de su entrada; null si no se puede armar (no se manda y el hub lo resuelve). */
export function casoDeHaberCaja(values: HaberCajaValues): CasoOrigen | null {
	try {
		const e = armarEntradaHaberCaja(values);
		if (!e?.fechas?.fad) return null;
		return {
			prestacion: String(e.prestacion),
			fechas: {
				fad: e.fechas.fad,
				...(e.fechas.solicitud ? { solicitud: e.fechas.solicitud } : {}),
				...(e.fechas.cese ? { cese: e.fechas.cese } : {}),
			},
		};
	} catch {
		return null;
	}
}

/** Origen del haber con que arranca un retroactivo; viaja en los valores del wizard (`cadenaOrigen`) y se guarda con él. */
export interface OrigenCadena {
	etapa: "haberCaja" | "haberReajuste";
	/** Cálculo guardado del que sale el haber; null si el haber de caja no se guardó (no queda vínculo). */
	calculatorId: string | null;
	/** Mes del haber (AAAA-MM) y sus componentes, para el haber de reajuste que se intercalará. */
	mes: string;
	haber: number;
	componentes: { PBU: number; PC: number; PAP: number };
	/** Prestación del haber de caja (clave del selector). */
	prestacion?: string;
	/**
	 * Los percibidos del retroactivo son la serie mensual del haber de caja (cada mensual es el percibido de ese mes) y
	 * el rango que cubre. Sin serie, el retroactivo arranca del haber pagado y lo mueve con los aumentos generales.
	 * Cuando exista el haber de reajuste, su serie ocupará el lugar de los reclamados con este mismo esquema.
	 */
	serie?: { desde: string; hasta: string } | null;
	/**
	 * Lo que identifica el caso del haber (prestación y fechas, como las manda el haber de caja): el hub cuenta el
	 * retroactivo que sale de este haber como el mismo caso del cupo del Pack Previsional.
	 */
	caso?: CasoOrigen | null;
	/** Caso guardado al que pertenece el haber: el retroactivo que sale de él es de ese mismo caso (no usa otro). */
	casoId?: string | null;
	/**
	 * Pensión directa: la parte que se llevó al retroactivo (ANSES liquida un beneficio por derechohabiente: un retroactivo
	 * por parte). Sin esto, el haber al porcentaje de la pensión (70 %).
	 */
	parte?: PartePension | null;
}

export interface PrecargaRetroactivo {
	origen: OrigenCadena;
	/** Valores del wizard del retroactivo que se precargan. */
	valores: Record<string, any>;
}

/** Prestación del haber de caja → prestación del retroactivo (mismas claves que su selector). */
export const PRESTACION_RETROACTIVO: Record<string, string> = {
	jubilacion: "jubilacion_ordinaria",
	pension: "pension_directa",
	pensionJubilacion: "pension_directa",
	retiroInvalidez: "retiro_invalidez",
	edadAvanzada: "edad_avanzada",
	anticipada: "prestacion_anticipada",
};

/** Percibidos del retroactivo a partir de la serie: el haber al pago de cada mes. */
export const percibidosDeSerie = (serie: SerieMensualHaberCaja): { periodo: string; importe: number }[] =>
	serie.filas.filter((f) => f.haberAlPago > 0).map((f) => ({ periodo: f.mes, importe: f.haberAlPago }));

/**
 * Precarga del retroactivo desde un haber de caja calculado. Con la serie mensual, los percibidos del retroactivo son los
 * mensuales del haber de caja (uno por mes, desde el primer haber hasta el último mes con datos: el usuario elige después
 * el desde y el hasta del reclamo y la grilla muestra ese tramo). El haber de caja entra además como «Haber pagado ANSES»
 * (con fecha de acuerdo, el mensual de ese mes): es de donde arranca el reclamado y el respaldo si se desvincula.
 * La pensión derivada pasa con la fecha del fallecimiento y el porcentaje, que el retroactivo aplica al reclamado.
 */
export function precargaRetroactivoDesdeHaberCaja(
	resultado: HaberCajaResultado,
	values: HaberCajaValues,
	calculatorId: string | null,
	serie?: SerieMensualHaberCaja | null,
	parte?: (PartePension & { importe?: number }) | null,
): PrecargaRetroactivo {
	const a = resultado.alAcuerdo;
	const mes = a ? a.mes : resultado.mesValuacion;
	// con una parte de la pensión, el haber pagado es el de esa parte: el mensual de la serie de la parte en ese mes o, sin
	// serie, su importe del reparto; los componentes del causante no son los de la parte y no viajan
	const deLaParte = parte ? serie?.filas.find((f) => f.mes === mes)?.haberAlPago ?? parte.importe : undefined;
	const haber = deLaParte !== undefined ? deLaParte : a ? a.haber : resultado.haber;
	const componentes = parte
		? { PBU: 0, PC: 0, PAP: 0 }
		: a
		? { PBU: a.PBU, PC: a.PC, PAP: a.PAP }
		: { PBU: resultado.PBU, PC: resultado.PC, PAP: resultado.PAP };
	const fecha = (iso: string, formato: string) =>
		iso && dayjs(iso, "YYYY-MM-DD", true).isValid() ? dayjs(iso, "YYYY-MM-DD").format(formato) : "";
	const vinculada = !!values.folderId;
	const prestacion = values.prestacion === "jubilacion" && values.anticipada ? "anticipada" : values.prestacion;
	const derivada = resultado.pensionDerivada || null;
	const percibidos = serie ? percibidosDeSerie(serie) : [];
	return {
		origen: {
			etapa: "haberCaja",
			calculatorId,
			mes,
			haber,
			componentes,
			prestacion,
			caso: casoDeHaberCaja(values),
			serie: percibidos.length && serie ? { desde: serie.desde, hasta: serie.hasta } : null,
			...(parte ? { parte: { clave: parte.clave, etiqueta: parte.etiqueta, porcentaje: parte.porcentaje } } : {}),
		},
		valores: {
			reclamante: vinculada ? `${CAUSA_VINCULADA}${values.folderId}` : titularDe(values),
			folderId: values.folderId || "",
			folderName: vinculada ? values.folderName || "" : "",
			prestacion: derivada ? "pension_derivada" : PRESTACION_RETROACTIVO[prestacion] || "",
			fechaAdquisicion: fecha(values.fad, "DD/MM/YYYY"),
			fechaAlta: fecha(values.alta, "MM/YYYY"),
			haberPagadoAnses: haber,
			haberPagadoAl: fecha(`${mes}-01`, "DD/MM/YYYY"),
			monedaHaberPagado: "ARS",
			zonaAustral: !!values.zonaAustral,
			...(derivada
				? { pensionFecha: fecha(values.pensionDerivadaFallecimiento, "DD/MM/YYYY"), pensionPorcentaje: derivada.porcentaje }
				: {}),
			...(percibidos.length ? { percibidoManual: true, percibidosMensuales: percibidos } : {}),
		},
	};
}

/** Lo que el haber reajustado le pasa al retroactivo: el reclamado con su movilidad (`entradaRetroactivo` del hub). */
export interface ReclamadoReajustado {
	entradaRetroactivo: {
		reclamado: {
			importe: number;
			fecha: string;
			criterios: { indiceMovilidad: string; fechaDesde: string; porcentaje?: number }[];
			piso?: string;
			pasos?: { periodo: string; factor: number }[];
		};
		bono?: { percibido: boolean; reclamado: boolean } | string;
		zonaAustral?: boolean;
	};
	/** Criterio de confiscatoriedad admitida elegido en la pantalla del reajuste (id del catálogo). */
	confiscatoriedad?: string;
	/** Tope del haber máximo elegido en la pantalla del reajuste, ya en los campos del paso 4 (`topeParaRetroactivo`). */
	tope?: Record<string, unknown>;
}

/**
 * Suma a la precarga del retroactivo el haber reajustado como haber reclamado: importe y fecha, la movilidad del fallo
 * (los mismos criterios que arma el hub), el piso, los refuerzos, los saltos de 7/2007 y 10/2008 y la confiscatoriedad.
 * El percibido sigue siendo el del haber de caja. La cadena queda en la etapa «haber de reajuste».
 */
export function precargaConReajustado(precarga: PrecargaRetroactivo, r: ReclamadoReajustado): PrecargaRetroactivo {
	const e = r.entradaRetroactivo;
	const rec = e.reclamado;
	const aFecha = (iso: string) =>
		dayjs(String(iso).slice(0, 10), "YYYY-MM-DD", true).isValid() ? dayjs(String(iso).slice(0, 10), "YYYY-MM-DD").format("DD/MM/YYYY") : "";
	const b = e.bono && typeof e.bono === "object" ? e.bono : null;
	const bono = b ? (b.percibido && b.reclamado ? "ambos" : b.percibido ? "percibido" : b.reclamado ? "reclamado" : "no") : "no";
	return {
		origen: { ...precarga.origen, etapa: "haberReajuste" },
		valores: {
			...precarga.valores,
			haberReclamado: rec.importe,
			haberReclamadoAl: aFecha(rec.fecha),
			monedaReclamado: "ARS",
			criteriosMovilidad: rec.criterios.map((c) => ({
				indiceMovilidad: c.indiceMovilidad,
				fechaDesde: aFecha(c.fechaDesde),
				...(c.porcentaje !== undefined ? { porcentaje: c.porcentaje } : {}),
			})),
			pisoReclamado: rec.piso === "minimo82" || rec.piso === "sinGarantia" ? rec.piso : "minimo",
			...(rec.pasos && rec.pasos.length ? { reclamadoPasos: rec.pasos } : {}),
			...(bono !== "no" ? { bono, bonoTratamiento: "decreto", bonoSubsidios2019y2021: false } : {}),
			...(e.zonaAustral ? { zonaAustral: true } : {}),
			...(r.confiscatoriedad ? { confiscatoriedad: r.confiscatoriedad } : {}),
			...(r.tope || {}),
		},
	};
}
