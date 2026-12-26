import React from "react";
import { Document, Image, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import logoLawAnalytics from "assets/images/large_logo_transparent.png";
import type { ValidacionPdf } from "components/calculator/PrevisionalRetroactivoPDF";
import { MensualidadesArt97, ventanaFechaAFecha } from "utils/haberCajaVentana";
import { parrafosConfiscatoriedades } from "utils/confiscatoriedades";
import { MARCA_REGLA_DISTINTA, NOTA_REGLAS, aritmeticaComponentes, valorDeRegla } from "utils/haberCajaAritmetica";

// Planilla del haber de caja (haber inicial de la Ley 24.241 reconstruido desde la constancia de primeros pagos de ANSES).
// Mismo formato que la planilla del retroactivo previsional (PrevisionalRetroactivoPDF).
// Página 1: datos de la prestación, servicios, resultado por componente (con la comparación contra lo impreso, si se
// cargó) y reglas aplicadas. Páginas siguientes: detalle de remuneraciones por renglón, tal como los imprime ANSES, y
// detalle de aportes autónomos.
// Si el hub emitió un código de validación, la página 1 lleva el QR hacia lawanalytics.app/validar/<código> y el pie de cada
// página repite el código (mismo mecanismo que el retroactivo).
// Entrada y salida son las de `calcularHaberCaja` (law-analytics-server/services/haberCajaService.js).

type AMD = { a?: number; m?: number; d?: number };
type Tramo = { antes?: AMD | number; despues?: AMD | number };

export interface HaberCajaEntrada {
	prestacion?: string;
	porcentajePension?: number;
	fechas: { fad: string; cese?: string; solicitud?: string; inicialPago?: string; acuerdo?: string; alta?: string };
	periodoPromedio?: { desde: string; hasta: string } | null;
	servicios?: { n?: Tramo; m?: Tramo; p?: Tramo };
	remuneraciones?: { periodo: string; hasta?: string; meses?: number; importe: number; moneda?: string; dias?: number }[];
	autonomo?: { periodos?: { desde: string; hasta: string; categoria: string }[] };
	pensionDerivada?: { fallecimiento: string; porcentaje: number };
}

/** Serie mensual del haber (anexo «Movilidad del haber mensual»): una fila por mes. */
export interface SeriePdfHaberCaja {
	desde: string;
	hasta: string;
	minimo82?: boolean;
	minimoGarantizado?: boolean;
	/** Haber reajustado con otra movilidad que la general: se movió entero y PBU, PC y PAP van en la proporción inicial. */
	haberEntero?: boolean;
	/** Pensión directa: la parte de la serie. */
	parte?: { etiqueta: string; porcentaje: number } | null;
	filas: {
		mes: string;
		PBU: number;
		PC: number;
		PAP: number;
		haberBase?: number;
		suplemento: number;
		sumaFija: number;
		haberPuro: number;
		descuentoMaximo: number;
		complementoMinimo: number;
		haberAlPago: number;
		zonaAustral?: number;
		descuentoObraSocial?: number;
		haberNeto?: number;
		aguinaldo?: number;
		/** Qué cambió respecto del mes anterior (movilidad, integración de la suma fija…). */
		cambio?: string;
		pensionDerivada?: boolean;
	}[];
}

export interface HaberCajaResultado {
	regimen: { codigo: string; descripcion: string };
	ancla: string;
	mesParametros?: string;
	W: number;
	R: number;
	PBU: number;
	pbuDetalle?: string;
	PC: number;
	PCsinTope?: number;
	topePC?: number;
	topeAplicado?: boolean;
	PAP: number;
	porcentajes?: { pc: number; pap: number };
	haberPuro: number;
	suplemento?: number;
	zonaAustral?: number;
	haber: number;
	haberMinimo?: number;
	haberMaximo?: number;
	haberConMinimo?: number;
	complementoMinimo?: number;
	descuentoObraSocial?: number;
	haberNeto?: number;
	aguinaldo?: { mes: string; importe: number; dias: number } | null;
	/** Ingredientes de la cuenta de la PC y la PAP (ver utils/haberCajaAritmetica). */
	promedios?: { antes: number; despues: number };
	meses?: { antes: { n: number; m: number; p: number; excedente35?: number }; despues?: { n: number; m: number; p: number } };
	factorMovilidad?: number;
	mesValuacion?: string;
	prorrataReciprocidad?: number;
	reciprocidadAlcance?: "pbu" | "todas" | null;
	anticipada?: { porcentaje: number; norma: string } | null;
	anios?: { pbu: number; N1: number; N1computados?: number; N2: number };
	retiroInvalidez?: {
		norma: string;
		ingresoBase: number;
		pctReferencia: number;
		prestacionReferencia: number;
		participacionEstatal: number;
		haberRetiro: number;
	} | null;
	pensionDirecta?: {
		norma: string;
		ingresoBase: number;
		pctReferencia: number;
		prestacionReferencia: number;
		participacionEstatal: number;
		haberRetiro: number;
		porcentajePension: number;
		haberPension: number;
		derechohabientes?: {
			norma: string;
			prestacionReferencia: number;
			prorrateado?: boolean;
			filas: { derechohabiente: string; porcentaje: number; importe: number }[];
			porcentajeTotal: number;
			total: number;
		} | null;
	} | null;
	pensionPBU?: {
		norma: string;
		haberCausante: number;
		porcentajePension: number;
		haberPension: number;
		derechohabientes?: {
			norma: string;
			prestacionReferencia: number;
			prorrateado?: boolean;
			filas: { derechohabiente: string; porcentaje: number; importe: number }[];
			porcentajeTotal: number;
			total: number;
		} | null;
	} | null;
	pensionDerivada?: {
		norma: string;
		mes: string;
		porcentaje: number;
		PBU: number;
		PC: number;
		PAP: number;
		haber: number;
		haberConMinimo: number;
	} | null;
	edadAvanzada?: { pbuPct: number; norma: string } | null;
	remuneraciones?: {
		filas: {
			periodo: string;
			importe: number;
			topeArt9: number | null;
			coeficiente?: number;
			actualizada: number;
			topeArt14: number | null;
			topeSimultaneo: number | null;
		}[];
		suma: number;
		divisor: number | string;
		meses: number;
	} | null;
	rentas?: {
		mesTabla: string;
		filas: { desde: string; hasta: string; categoria: string; categoriaComputable?: string; meses: number; renta: number }[];
		/** Art. 97: suma de las rentas de las últimas 60 mensualidades con aportes, su divisor y el promedio. */
		suma?: number;
		divisor?: number;
		promedio?: number;
	} | null;
	/** Art. 97: mensualidades que entraron en el ingreso base; con meses incompletos, cómo se contó la ventana. */
	mensualidades?: MensualidadesArt97 | null;
	reglas?: { id: string; nombre: string; norma: string; valor: unknown; apartaDeNorma?: boolean }[];
	avisos?: string[];
	/** Haber reajustado: el detalle del reajuste de los autónomos y el análisis de la PBU, tal como los devuelve el motor. */
	reajuste?: ReajusteMotorPdf | null;
}

export interface ComparacionConfiscatoriedad {
	reajustado?: number;
	caja?: number;
	quita?: number;
	mayorPct?: number;
	proporcion?: number;
	hayQuita?: boolean;
	texto?: string | null;
}

/** `reajuste` de la respuesta del haber reajustado (law-analytics-server/services/haberReajustadoService.js). */
export interface ReajusteMotorPdf {
	autonomos?: {
		volonte?: {
			filas?: {
				periodo: string;
				categoria: string;
				monto: number;
				minimo: number;
				minimoDeCaja?: string | null;
				relacion: number;
				cantidad: number;
				incluida: boolean;
			}[];
			meses?: number;
			sumaRelacion?: number;
			sumaCantidad?: number;
			coeficiente?: number;
			haberMinimo?: number;
			R?: number;
		} | null;
		posteriores?: {
			metodo?: string;
			meses?: number;
			R?: number;
			suma?: number;
			filas?: {
				periodo: string;
				categoria: string;
				monto: number;
				coeficiente: number;
				actualizado: number;
				rentaCaja: number;
				computado: number;
			}[];
			tramos?: { desde: string; hasta: string; categoria: string; meses: number; renta: number }[];
			actisCaporale?: boolean;
			topeadas?: number;
		} | null;
		moratoria?: {
			metodo?: string;
			filas?: { periodo: string; categoria: string; valor: number; origen: string }[];
			tramos?: { desde: string; hasta: string; categoria: string; meses: number; renta: number }[];
		} | null;
		ponderado?: { meses: number; R: number; suma: number; tramos: { nombre: string; meses: number; R: number; producto: number }[] } | null;
		R?: number;
	} | null;
	/** «Análisis de confiscatoriedades» de BlueCorp: haber inicial y haber a la fecha contra los de la caja, y el haber máximo. */
	confiscatoriedades?: {
		haberInicial?: ComparacionConfiscatoriedad | null;
		haberALaFecha?: (ComparacionConfiscatoriedad & { mes?: string }) | null;
		haberMaximo?: { meses?: number; texto?: string | null } | null;
	} | null;
	pbu?: {
		analisis?: {
			criterio?: string;
			leyenda?: string;
			umbralPct?: number;
			pbuSinReajustar?: number;
			pbuReajustada?: number;
			diferencia?: number;
			proporcion?: number | null;
			supera?: boolean | null;
			resultado?: string;
			pbuAplicada?: number;
			baseComparacion?: { concepto: string; pbu: number; pc: number; pap: number; suplemento?: number; total: number } | null;
			lineas?: { etiqueta: string; valor: number; tipo: "pesos" | "porcentaje" | "coeficiente" }[];
			textoCriterio?: string | null;
			textoComparacion?: string | null;
			texto?: string | null;
			conclusion?: string | null;
			imprimeBlueCorp?: boolean;
		} | null;
	} | null;
}

/** Lo impreso en la constancia (o en otro programa) para comparar. */
export interface HaberCajaImpreso {
	fuente?: string;
	sumatoria?: number;
	W?: number;
	R?: number;
	PBU?: number;
	PC?: number;
	PAP?: number;
	/** Art. 97 con autónomos: el ingreso base impreso (dependencia más autónomos). */
	ingresoBase?: number;
	filas?: { desde: string; hasta: string; actualizada: number }[];
}

export interface DatosPdfHaberCaja {
	titular?: string | null;
	expedienteAdmin?: string | null;
	carpeta?: string | null;
	/** Fecha de emisión ya formateada (DD/MM/AAAA). */
	emitido: string;
}

interface Props {
	entrada: HaberCajaEntrada;
	resultado: HaberCajaResultado;
	datos: DatosPdfHaberCaja;
	impreso?: HaberCajaImpreso | null;
	/** Serie mensual, si el usuario la generó. */
	serie?: SeriePdfHaberCaja | null;
	validacion?: ValidacionPdf | null;
	/** Planilla del haber reajustado: `resultado` es el reajustado; acá van los parámetros de la sentencia y el haber de caja. */
	reajuste?: ReajustePdf | null;
}

export interface ReajustePdf {
	parametros: { k: string; v: string }[];
	caja: { W: number; PBU: number; PC: number; PAP: number; haberPuro: number };
}

/** Rótulo del parámetro del reajuste que nombra el índice de las remuneraciones (`parametrosDelReajuste`). */
export const INDICE_REAJUSTE = "Actualización de las remuneraciones";

/** Índice que nombra la nota del detalle de remuneraciones: el del reajuste o, si no se reajustan, el de ANSES. */
export const indiceDeLaNota = (regimen: string, reajuste?: Pick<ReajustePdf, "parametros"> | null) => {
	const elegido = reajuste?.parametros.find((x) => x.k === INDICE_REAJUSTE)?.v;
	return elegido && !elegido.startsWith("Como ANSES") ? elegido : regimen;
};

const TRAMO_AUTONOMOS: Record<string, string> = {
	volonte: "Aportes de la ley 18.037 (Volonté)",
	posteriores: "Aportes posteriores a junio de 1994",
	moratoria: "Meses de moratoria",
};

const money = (n: number | null | undefined) =>
	n === null || n === undefined || Number.isNaN(n)
		? "-"
		: new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 }).format(n);
const importe = (n: number | null | undefined, dec = 2) =>
	n === null || n === undefined || Number.isNaN(n)
		? "-"
		: new Intl.NumberFormat("es-AR", { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n);
const fecha = (f?: string | null) => (f && /^\d{4}-\d{2}-\d{2}/.test(f) ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : f || "-");
const mes = (p?: string | null) => (p && /^\d{4}-\d{2}/.test(p) ? `${p.slice(5, 7)}/${p.slice(0, 4)}` : p || "-");
// el motor acepta los servicios en { a, m, d } o en meses (número): los dos se imprimen como años, meses y días
const amd = (t?: AMD | number) => {
	if (typeof t === "number") return t > 0 ? `${Math.floor(Math.round(t) / 12)} a ${Math.round(t) % 12} m 0 d` : "-";
	return t && (t.a || t.m || t.d) ? `${t.a || 0} a ${t.m || 0} m ${t.d || 0} d` : "-";
};
const mesesEntre = (desde: string, hasta: string) =>
	(Number(hasta.slice(0, 4)) - Number(desde.slice(0, 4))) * 12 + Number(hasta.slice(5, 7)) - Number(desde.slice(5, 7)) + 1;
const difPct = (motor: number, impreso?: number) =>
	impreso === undefined || impreso === null
		? "-"
		: impreso === 0
		? motor
			? "-"
			: "0,0000 %"
		: `${importe(Math.abs(motor / impreso - 1) * 100, 4)} %`;

const PRESTACIONES: Record<string, string> = {
	jubilacion: "Jubilación ordinaria (Ley 24.241)",
	pension: "Pensión por fallecimiento del afiliado (Ley 24.241)",
	edadAvanzada: "Prestación por edad avanzada (Ley 24.241 art. 34 bis)",
	retiroInvalidez: "Retiro por invalidez (Ley 24.241 art. 97)",
};
const MONEDAS: Record<string, string> = {
	PESOS: "Pesos",
	AUSTR: "Australes",
	"$ ARG": "Pesos argentinos",
	pesos: "Pesos",
	australes: "Australes",
	pesosArgentinos: "Pesos argentinos",
	pesosLey18188: "Pesos ley 18.188",
	pesosLey: "Pesos ley 18.188",
	pesosMonedaNacional: "Moneda nacional",
};

const valorRegla = valorDeRegla;

const s = StyleSheet.create({
	page: { padding: 36, paddingBottom: 48, fontSize: 9.5, fontFamily: "Helvetica", color: "#1f2937" },
	pageTabla: { padding: 36, paddingBottom: 48, fontSize: 8, fontFamily: "Helvetica", color: "#1f2937" },
	logo: { width: 110, marginBottom: 10 },
	titulo: { fontSize: 15, fontFamily: "Helvetica-Bold", marginBottom: 2 },
	sub: { fontSize: 9, color: "#4b5563", marginBottom: 10 },
	seccion: { fontSize: 10.5, fontFamily: "Helvetica-Bold", marginTop: 12, marginBottom: 4 },
	seccionTabla: { fontSize: 9.5, fontFamily: "Helvetica-Bold", marginTop: 4, marginBottom: 4 },
	cambio: { fontSize: 6.5, color: "#6b7280", marginTop: 2 },
	notaTabla: { fontSize: 7, color: "#6b7280", marginBottom: 4, lineHeight: 1.3 },
	kv: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#e5e7eb", paddingVertical: 3 },
	k: { flex: 1.3, color: "#4b5563", paddingRight: 6 },
	v: { flex: 2.7 },
	fila: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#d1d5db", paddingVertical: 2.5 },
	cab: {
		flexDirection: "row",
		borderBottomWidth: 1,
		borderBottomColor: "#6b7280",
		paddingVertical: 3,
		fontFamily: "Helvetica-Bold",
		backgroundColor: "#f3f4f6",
	},
	totalFila: {
		flexDirection: "row",
		paddingVertical: 4,
		fontFamily: "Helvetica-Bold",
		borderTopWidth: 1,
		borderTopColor: "#111827",
		marginTop: 2,
	},
	celda: { flex: 1, paddingRight: 3 },
	celdaAncha: { flex: 2.2, paddingRight: 3 },
	derecha: { flex: 1, textAlign: "right", paddingRight: 3 },
	centro: { flex: 0.6, textAlign: "center", paddingRight: 3 },
	ok: { color: "#047857" },
	mal: { color: "#b91c1c" },
	nota: { fontSize: 8.5, color: "#374151", marginTop: 2, lineHeight: 1.35 },
	validacion: { flexDirection: "row", marginTop: 12, padding: 8, borderWidth: 0.75, borderColor: "#9ca3af", borderRadius: 3 },
	validacionQr: { width: 80, height: 80, marginRight: 10 },
	validacionTexto: { flex: 1, justifyContent: "center" },
	validacionTitulo: { fontSize: 10, fontFamily: "Helvetica-Bold", marginBottom: 3 },
	validacionCodigo: { fontSize: 15, fontFamily: "Courier-Bold", letterSpacing: 1, marginBottom: 3 },
	validacionDato: { fontSize: 8.5, color: "#374151", marginBottom: 1.5 },
	validacionNota: { fontSize: 8, color: "#4b5563", marginTop: 3, lineHeight: 1.3 },
	pie: { position: "absolute", bottom: 22, left: 36, right: 36, fontSize: 7.5, color: "#6b7280", textAlign: "center" },
});

const KV = ({ k, v }: { k: string; v: React.ReactNode }) => (
	<View style={s.kv} wrap={false}>
		<Text style={s.k}>{k}</Text>
		<Text style={s.v}>{v}</Text>
	</View>
);

const TOLERANCIA = 1e-4; // 0,01 %, criterio de cierre del motor

const HaberCajaPDF = ({ entrada, resultado: r, datos, impreso, serie, validacion, reajuste }: Props) => {
	const anios = r.anios || { pbu: 0, N1: 0, N2: 0 };
	// haber único del art. 97: retiro por invalidez o pensión directa (esta, con el porcentaje de la pensión)
	const invalidez = r.retiroInvalidez || r.pensionDirecta || null;
	const pension = r.pensionDirecta || null;
	const sinServicios = !!pension;
	const derivada = r.pensionDerivada || null;
	const filasSerie = serie?.filas || [];
	// planilla del haber reajustado: detalle del reajuste de los autónomos y análisis de la PBU (página propia)
	const autReaj = reajuste ? r.reajuste?.autonomos || null : null;
	const volonte = (autReaj?.volonte?.filas || []).length ? autReaj!.volonte! : null;
	const posteriores =
		(autReaj?.posteriores?.filas || []).length || (autReaj?.posteriores?.tramos || []).length ? autReaj!.posteriores! : null;
	const moratoria = (autReaj?.moratoria?.filas || []).length || (autReaj?.moratoria?.tramos || []).length ? autReaj!.moratoria! : null;
	const ponderado = autReaj?.ponderado && autReaj.ponderado.tramos?.length ? autReaj.ponderado : null;
	const analisisPbu = reajuste ? r.reajuste?.pbu?.analisis || null : null;
	const confiscatoriedades = reajuste ? parrafosConfiscatoriedades(r.reajuste) : [];
	const hayAnexoReajuste = !!(volonte || posteriores || moratoria || analisisPbu);
	const serieConUnico = filasSerie.some((x) => x.haberBase);
	const f = entrada.fechas || ({} as HaberCajaEntrada["fechas"]);
	const serv = entrada.servicios || {};
	const filasMes = r.remuneraciones?.filas || [];
	const renglones = (entrada.remuneraciones || []).map((x) => {
		const hasta = x.hasta || (x.meses && x.meses > 1 ? null : x.periodo);
		const meses = x.meses || (hasta ? mesesEntre(x.periodo, hasta) : 1);
		const fin =
			hasta ||
			filasMes
				.filter((m) => m.periodo >= x.periodo)
				.slice(0, meses)
				.pop()?.periodo ||
			x.periodo;
		const delRenglon = filasMes.filter((m) => m.periodo >= x.periodo && m.periodo <= fin);
		const actualizada = delRenglon.reduce((a, m) => a + (m.actualizada || 0), 0);
		// coeficiente de actualización: el del mes o, en un renglón de varios meses, el promedio de los suyos
		const coefs = delRenglon.map((m) => m.coeficiente).filter((c): c is number => typeof c === "number");
		const coeficiente = coefs.length ? coefs.reduce((a, c) => a + c, 0) / coefs.length : null;
		const topes = [
			delRenglon.some((m) => m.topeArt9 !== null) && "art. 9",
			delRenglon.some((m) => m.topeArt14 !== null) && "art. 14",
			delRenglon.some((m) => m.topeSimultaneo !== null) && "simult.",
		].filter(Boolean);
		const imp = impreso?.filas?.find((i) => i.desde === x.periodo);
		return {
			desde: x.periodo,
			hasta: fin,
			meses,
			// renglón parcial del art. 97: en la columna «Meses» van sus días
			dias: invalidez && meses === 1 && x.dias && x.dias < 30 ? x.dias : null,
			moneda: x.moneda,
			original: x.importe,
			coeficiente,
			actualizada,
			topes: topes.join(", "),
			impreso: imp?.actualizada,
		};
	});
	// la cuenta de la PBU, la PC y la PAP, como en la pantalla («Detalle del cálculo»)
	const cuentas = aritmeticaComponentes(r as any);
	const conCoeficiente = renglones.some((x) => x.coeficiente !== null);
	const serieConZona = filasSerie.some((x) => x.zonaAustral);
	const serieConObraSocial = filasSerie.some((x) => typeof x.descuentoObraSocial === "number");
	const serieConAguinaldo = filasSerie.some((x) => x.aguinaldo);
	const conImpresoFilas = renglones.some((x) => x.impreso !== undefined);
	const sumaImpresaFilas = renglones.reduce((a, x) => a + (x.impreso || 0), 0);
	const fuente = impreso?.fuente || "constancia de ANSES";
	const encabezado = [datos.expedienteAdmin && `Expediente ${datos.expedienteAdmin}`, datos.carpeta].filter(Boolean).join(" · ");
	const indiceActualizacion = (reajuste && reajuste.parametros.find((x) => x.k === INDICE_REAJUSTE)?.v) || r.regimen.descripcion;
	const titulo = reajuste ? "Haber reajustado" : "Haber de caja";
	const tituloDoc = datos.titular ? `${titulo} - ${datos.titular}` : titulo;
	const variacion = (a: number, b: number) =>
		b > 0 ? `${a >= b ? "+" : ""}${(((a - b) / b) * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })} %` : "-";
	const comparacion: [string, number, number][] = reajuste
		? [
				["Promedio de remuneraciones", reajuste.caja.W, r.W],
				["PBU", reajuste.caja.PBU, r.PBU],
				["PC", reajuste.caja.PC, r.PC],
				["PAP", reajuste.caja.PAP, r.PAP],
				["Haber (PBU + PC + PAP)", reajuste.caja.haberPuro, (r as any).haberPuro ?? r.PBU + r.PC + r.PAP],
		  ]
		: [];

	// art. 97 con autónomos: las dos sumatorias de las últimas 60 mensualidades con aportes y el ingreso base, como BlueCorp
	const rentasArt97 = invalidez && r.rentas && typeof r.rentas.suma === "number" ? r.rentas : null;
	// art. 97 con meses incompletos: cómo se contó la ventana de 60 meses (de fecha a fecha)
	const ventana = invalidez ? ventanaFechaAFecha(r.mensualidades) : null;
	const reparto = pension?.derechohabientes || r.pensionPBU?.derechohabientes || null;
	const componentes: { k: keyof HaberCajaImpreso; label: string; motor: number }[] = invalidez
		? rentasArt97
			? [
					{ k: "sumatoria", label: "Sumatoria de remuneraciones actualizadas", motor: r.remuneraciones?.suma || 0 },
					{ k: "W", label: `Promedio en relación de dependencia (÷ ${r.remuneraciones?.divisor || 60})`, motor: r.W },
					{ k: "R", label: `Promedio de autónomos (${importe(rentasArt97.suma)} ÷ ${rentasArt97.divisor || 60})`, motor: r.R },
					{ k: "ingresoBase", label: "Ingreso base (dependencia más autónomos)", motor: invalidez.ingresoBase },
			  ]
			: [
					{ k: "sumatoria", label: "Sumatoria de remuneraciones actualizadas", motor: r.remuneraciones?.suma || 0 },
					{ k: "W", label: "Ingreso base (promedio de las remuneraciones)", motor: invalidez.ingresoBase },
			  ]
		: [
				{ k: "sumatoria", label: "Sumatoria de remuneraciones actualizadas", motor: r.remuneraciones?.suma || 0 },
				{ k: "W", label: "Promedio de remuneraciones (W)", motor: r.W },
				{ k: "R", label: "Promedio de rentas de autónomo (R)", motor: r.R },
				{ k: "PBU", label: "Prestación Básica Universal (PBU)", motor: r.PBU },
				{ k: "PC", label: "Prestación Compensatoria (PC)", motor: r.PC },
				{ k: "PAP", label: "Prestación Adicional por Permanencia (PAP)", motor: r.PAP },
		  ];

	const Pie = () => (
		<Text
			style={s.pie}
			fixed
			render={({ pageNumber, totalPages }) =>
				`Generado con Law||Analytics · lawanalytics.app · ${datos.emitido}${
					validacion ? ` · Código de validación ${validacion.codigo}` : ""
				} · Página ${pageNumber} de ${totalPages}`
			}
		/>
	);

	return (
		<Document title={tituloDoc} author="Law||Analytics">
			<Page size="A4" style={s.page}>
				<Image src={logoLawAnalytics} style={s.logo} />
				<Text style={s.titulo}>{titulo}</Text>
				{datos.titular ? <Text style={{ fontSize: 11, marginBottom: 2 }}>{datos.titular}</Text> : null}
				<Text style={s.sub}>
					{encabezado ? `${encabezado} · ` : ""}
					{reajuste
						? "Haber inicial de la Ley 24.241 recalculado con los parámetros de la sentencia"
						: "Haber inicial de la Ley 24.241 reconstruido desde la constancia de primeros pagos"}{" "}
					· Emitido el {datos.emitido}
				</Text>

				{reajuste ? (
					<>
						<Text style={s.seccion}>Parámetros del reajuste</Text>
						{reajuste.parametros.map((x) => (
							<KV key={x.k} k={x.k} v={x.v} />
						))}
						<Text style={s.seccion}>Haber de caja y haber reajustado</Text>
						<View style={s.cab}>
							<Text style={s.celdaAncha}>Componente</Text>
							<Text style={s.derecha}>Haber de caja</Text>
							<Text style={s.derecha}>Reajustado</Text>
							<Text style={s.derecha}>Diferencia</Text>
						</View>
						{comparacion.map(([nombre, a, b]) => (
							<View key={nombre} style={s.fila} wrap={false}>
								<Text style={s.celdaAncha}>{nombre}</Text>
								<Text style={s.derecha}>{money(a)}</Text>
								<Text style={s.derecha}>{money(b)}</Text>
								<Text style={s.derecha}>{variacion(b, a)}</Text>
							</View>
						))}
						{confiscatoriedades.length > 0 && (
							<>
								<Text style={s.seccion}>Análisis de confiscatoriedades</Text>
								{confiscatoriedades.map((t, i) => (
									<Text key={i} style={[s.nota, { marginBottom: 4 }]}>
										{t}
									</Text>
								))}
							</>
						)}
					</>
				) : null}

				<Text style={s.seccion}>Datos de la prestación</Text>
				<KV
					k="Prestación"
					v={`${PRESTACIONES[entrada.prestacion || "jubilacion"] || entrada.prestacion}${
						pension ? ` (${importe(pension.porcentajePension)} % de la prestación de referencia)` : ""
					}${r.anticipada ? ` · anticipada al ${r.anticipada.porcentaje} % (${r.anticipada.norma})` : ""}`}
				/>
				{derivada ? (
					<KV
						k="Pensión derivada"
						v={`${importe(derivada.porcentaje)} % del haber del causante desde ${mes(derivada.mes)} (${derivada.norma})`}
					/>
				) : null}
				<KV k={pension ? "Fallecimiento del afiliado (FAD)" : "Adquisición del derecho (FAD)"} v={fecha(f.fad)} />
				<KV k="Cese / cierre de cómputo" v={fecha(f.cese)} />
				<KV k="Solicitud" v={fecha(f.solicitud)} />
				{f.inicialPago ? <KV k="Fecha inicial de pago" v={fecha(f.inicialPago)} /> : null}
				{f.acuerdo ? <KV k="Acuerdo" v={fecha(f.acuerdo)} /> : null}
				<KV k="Alta al mensual" v={fecha(f.alta)} />
				{/* en el reajustado el índice es el de la sentencia, no el del régimen del haber de caja */}
				<KV k="Índice de actualización" v={indiceActualizacion} />
				<KV k="Remuneraciones actualizadas a" v={`${mes(r.ancla)} (parámetros al ${mes(r.mesParametros || r.ancla)})`} />
				{entrada.periodoPromedio ? (
					<KV k="Período del promedio" v={`${mes(entrada.periodoPromedio.desde)} a ${mes(entrada.periodoPromedio.hasta)}`} />
				) : null}

				{sinServicios ? (
					<Text style={s.nota}>La pensión directa sale del ingreso base del causante (art. 97): no usa los años de servicios.</Text>
				) : (
					<>
						<Text style={s.seccion}>Servicios computados</Text>
						<View style={s.cab}>
							<Text style={s.celdaAncha}>Tipo</Text>
							<Text style={s.derecha}>Antes del 7/1994</Text>
							<Text style={s.derecha}>Después del 7/1994</Text>
						</View>
						{[
							["Relación de dependencia", serv.n],
							["Aportes autónomos", serv.m],
							["Aportes simultáneos", serv.p],
						].map(([label, t]) => (
							<View style={s.fila} key={label as string}>
								<Text style={s.celdaAncha}>{label as string}</Text>
								<Text style={s.derecha}>{amd((t as Tramo | undefined)?.antes)}</Text>
								<Text style={s.derecha}>{amd((t as Tramo | undefined)?.despues)}</Text>
							</View>
						))}
						<Text style={s.nota}>
							{invalidez ? "El retiro por invalidez sale del ingreso base: no usa los años de servicios. " : ""}
							Años computados: PBU {anios.pbu}
							{anios.pbu > 30 ? ` (${Math.min(anios.pbu - 30, 15)} excedentes de 30)` : ""} · PC {anios.N1}
							{anios.N1computados !== undefined && anios.N1computados !== anios.N1 ? ` (computados ${anios.N1computados})` : ""} · PAP{" "}
							{anios.N2}
						</Text>
					</>
				)}

				<Text style={s.seccion}>Resultado</Text>
				<View style={s.cab}>
					<Text style={s.celdaAncha}>Componente</Text>
					<Text style={s.derecha}>Calculado</Text>
					{impreso ? <Text style={s.derecha}>Impreso</Text> : null}
					{impreso ? <Text style={s.derecha}>Diferencia</Text> : null}
				</View>
				{componentes.map((c) => {
					const imp = impreso ? (impreso[c.k] as number | undefined) : undefined;
					const cierra = imp !== undefined && (imp === 0 ? !c.motor : Math.abs(c.motor / imp - 1) <= TOLERANCIA);
					return (
						<View style={s.fila} key={c.k} wrap={false}>
							<Text style={s.celdaAncha}>{c.label}</Text>
							<Text style={s.derecha}>{importe(c.motor)}</Text>
							{impreso ? <Text style={s.derecha}>{importe(imp)}</Text> : null}
							{impreso ? <Text style={[s.derecha, imp === undefined ? {} : cierra ? s.ok : s.mal]}>{difPct(c.motor, imp)}</Text> : null}
						</View>
					);
				})}
				<View style={s.totalFila} wrap={false}>
					<Text style={s.celdaAncha}>
						{pension
							? `Haber de la pensión (${importe(pension.porcentajePension)} % del ${importe(pension.pctReferencia)} % del ingreso base${
									r.suplemento ? " + suplemento" : ""
							  })`
							: invalidez
							? `Haber del retiro (${importe(invalidez.pctReferencia)} % del ingreso base${r.suplemento ? " + suplemento" : ""})`
							: `Haber (PBU + PC + PAP${r.suplemento ? " + suplemento" : ""}${r.zonaAustral ? " + zona austral" : ""})`}
					</Text>
					<Text style={s.derecha}>{importe(r.haber)}</Text>
					{impreso ? (
						<Text style={s.derecha}>
							{impreso.PBU !== undefined ? importe((impreso.PBU || 0) + (impreso.PC || 0) + (impreso.PAP || 0)) : "-"}
						</Text>
					) : null}
					{impreso ? <Text style={s.derecha} /> : null}
				</View>
				{reparto
					? [
							...reparto.filas.map((x) => ({
								texto: `${x.derechohabiente}: ${importe(x.porcentaje)} % ${
									r.pensionPBU ? "del haber del causante" : "de la prestación de referencia"
								}`,
								valor: x.importe,
							})),
							{ texto: `Total de los derechohabientes (${importe(reparto.porcentajeTotal)} %, ${reparto.norma})`, valor: reparto.total },
					  ].map((x, i) => (
							<View style={s.fila} key={`dh-${i}`} wrap={false}>
								<Text style={s.celdaAncha}>{x.texto}</Text>
								<Text style={s.derecha}>{importe(x.valor)}</Text>
								{impreso ? <Text style={s.derecha} /> : null}
								{impreso ? <Text style={s.derecha} /> : null}
							</View>
					  ))
					: null}
				{derivada ? (
					<View style={s.totalFila} wrap={false}>
						<Text style={s.celdaAncha}>
							Pensión derivada a {mes(derivada.mes)} ({importe(derivada.porcentaje)} %: PBU {importe(derivada.PBU)} · PC{" "}
							{importe(derivada.PC)} · PAP {importe(derivada.PAP)})
						</Text>
						<Text style={s.derecha}>{importe(derivada.haberConMinimo)}</Text>
						{impreso ? <Text style={s.derecha} /> : null}
						{impreso ? <Text style={s.derecha} /> : null}
					</View>
				) : null}
				<Text style={s.nota}>
					W: {r.remuneraciones?.meses || 0} meses, divisor {r.remuneraciones?.divisor || "-"}.{" "}
					{invalidez
						? `Prestación de referencia ${money(invalidez.prestacionReferencia)}; participación estatal ${importe(
								invalidez.participacionEstatal,
						  )} % (${invalidez.norma}). `
						: `PC: ${r.porcentajes?.pc ?? 1.5} % × ${anios.N1} años${
								r.topeAplicado ? ` (con el tope del art. 26: ${money(r.topePC)}; sin tope ${money(r.PCsinTope)})` : ""
						  }. PAP: ${r.porcentajes?.pap ?? 1.5} % × ${anios.N2} años. `}
					{r.pbuDetalle ? `${r.pbuDetalle}. ` : ""}
					Haber mínimo {money(r.haberMinimo)} y máximo {money(r.haberMaximo)} al {mes(r.mesParametros || r.ancla)}
					{r.complementoMinimo ? `; con el complemento al mínimo, ${money(r.haberConMinimo)}` : ""}.
					{impreso ? ` Comparado con la ${fuente}; cierra si la diferencia es de hasta 0,01 %.` : ""}
				</Text>

				{typeof r.descuentoObraSocial === "number" && (
					<Text style={s.nota}>
						Obra social (3 % hasta el haber mínimo y 6 % sobre el resto): {money(-r.descuentoObraSocial)}. Haber neto: {money(r.haberNeto)}
						{r.aguinaldo?.importe ? (
							<Text style={s.nota}>
								Aguinaldo de {mes(r.aguinaldo.mes)}: {money(r.aguinaldo.importe)}
								{r.aguinaldo.dias < 180 ? ` (proporcional a ${r.aguinaldo.dias} días de 180)` : ""}.
							</Text>
						) : null}
						.
					</Text>
				)}

				{cuentas.length > 0 && (
					<>
						<Text style={s.seccion}>Detalle del cálculo</Text>
						{cuentas.map((c) => (
							<View key={c.componente} wrap={false} style={{ marginBottom: 4 }}>
								<View style={s.fila}>
									<Text style={[s.celdaAncha, { fontFamily: "Helvetica-Bold" }]}>{c.componente}</Text>
									<Text style={[s.derecha, { fontFamily: "Helvetica-Bold" }]}>{importe(c.valor)}</Text>
								</View>
								{c.pasos.map((paso, i) => (
									<Text key={i} style={s.nota}>
										• {paso}
									</Text>
								))}
								{c.nota ? <Text style={[s.nota, { color: "#6b7280" }]}>{c.nota}</Text> : null}
							</View>
						))}
					</>
				)}

				{validacion && (
					<View style={s.validacion} wrap={false}>
						<Image src={validacion.qr} style={s.validacionQr} />
						<View style={s.validacionTexto}>
							<Text style={s.validacionTitulo}>Validación del documento</Text>
							<Text style={s.validacionCodigo}>{validacion.codigo}</Text>
							<Text style={s.validacionDato}>{validacion.url}</Text>
							<Text style={s.validacionDato}>Emitido el {validacion.emitidoEn}</Text>
							<Text style={s.validacionNota}>
								Escaneá el código o ingresá en lawanalytics.app/validar para comprobar que los promedios, los componentes y el haber de este
								documento coinciden con los emitidos por Law||Analytics.
							</Text>
						</View>
					</View>
				)}

				{ventana && (
					<>
						<Text style={s.seccion}>{ventana.titulo}</Text>
						<Text style={s.notaTabla}>
							Hay meses con aportes solo por una parte: cada mes vale lo que duran sus aportes (el mes entero, 1; el incompleto, sus días
							sobre 30), hasta completar 60 meses de tiempo.
						</Text>
						{ventana.lineas.map(([rotulo, texto]) => (
							<Text key={rotulo} style={s.nota}>
								• {rotulo}: {texto}
							</Text>
						))}
					</>
				)}

				{(r.avisos || []).length > 0 && (
					<>
						<Text style={s.seccion}>Avisos</Text>
						{(r.avisos || []).map((a, i) => (
							<Text key={i} style={s.nota}>
								• {a}
							</Text>
						))}
					</>
				)}
				<Pie />
			</Page>

			{renglones.length > 0 && (
				<Page size="A4" style={s.pageTabla}>
					<Text style={s.seccionTabla}>Detalle de remuneraciones</Text>
					<Text style={s.notaTabla}>
						Renglones como los imprime ANSES. Los de varios meses se reparten con el promedio del índice. Importe actualizado a{" "}
						{mes(r.ancla)} con {indiceDeLaNota(r.regimen.descripcion, reajuste)}; topes aplicados cuando se superan.
					</Text>
					<View style={s.cab} fixed>
						<Text style={s.celda}>Desde</Text>
						<Text style={s.celda}>Hasta</Text>
						<Text style={s.centro}>Meses</Text>
						<Text style={s.celda}>Moneda</Text>
						<Text style={[s.derecha, { flex: 1.5 }]}>Importe original</Text>
						{conCoeficiente ? <Text style={s.derecha}>Coeficiente</Text> : null}
						<Text style={[s.derecha, { flex: 1.3 }]}>Actualizado</Text>
						{conImpresoFilas ? <Text style={[s.derecha, { flex: 1.3 }]}>Impreso</Text> : null}
						<Text style={[s.celda, { paddingLeft: 8 }]}>Topes</Text>
					</View>
					{renglones.map((x) => {
						const cierra = x.impreso !== undefined && Math.abs(x.actualizada / x.impreso - 1) <= TOLERANCIA;
						return (
							<View style={s.fila} key={x.desde} wrap={false}>
								<Text style={s.celda}>{mes(x.desde)}</Text>
								<Text style={s.celda}>{mes(x.hasta)}</Text>
								<Text style={s.centro}>{x.dias ? `${x.dias} ${x.dias === 1 ? "día" : "días"}` : x.meses}</Text>
								<Text style={s.celda}>{MONEDAS[x.moneda || ""] || x.moneda || "-"}</Text>
								<Text style={[s.derecha, { flex: 1.5 }]}>{importe(x.original)}</Text>
								{conCoeficiente ? <Text style={s.derecha}>{x.coeficiente === null ? "-" : importe(x.coeficiente, 4)}</Text> : null}
								<Text style={[s.derecha, { flex: 1.3 }]}>{importe(x.actualizada)}</Text>
								{conImpresoFilas ? (
									<Text style={[s.derecha, { flex: 1.3 }, x.impreso === undefined ? {} : cierra ? s.ok : s.mal]}>{importe(x.impreso)}</Text>
								) : null}
								<Text style={[s.celda, { paddingLeft: 8 }]}>{x.topes || "-"}</Text>
							</View>
						);
					})}
					<View style={s.totalFila} wrap={false}>
						<Text style={s.celda}>Total</Text>
						<Text style={s.celda} />
						<Text style={s.centro}>{r.remuneraciones?.meses}</Text>
						<Text style={s.celda} />
						<Text style={[s.derecha, { flex: 1.5 }]} />
						{conCoeficiente ? <Text style={s.derecha} /> : null}
						<Text style={[s.derecha, { flex: 1.3 }]}>{importe(r.remuneraciones?.suma)}</Text>
						{conImpresoFilas ? <Text style={[s.derecha, { flex: 1.3 }]}>{importe(sumaImpresaFilas)}</Text> : null}
						<Text style={s.celda} />
					</View>
					<Text style={s.nota}>
						W = {importe(r.remuneraciones?.suma)} / {r.remuneraciones?.divisor} = {importe(r.W)}
					</Text>

					{(r.rentas?.filas || []).length > 0 && (
						<View wrap={false}>
							<Text style={[s.seccionTabla, { marginTop: 14 }]}>Detalle de aportes autónomos</Text>
							<Text style={s.notaTabla}>Renta de la categoría computable con la tabla de {mes(r.rentas?.mesTabla)}.</Text>
							<View style={s.cab}>
								<Text style={s.celda}>Desde</Text>
								<Text style={s.celda}>Hasta</Text>
								<Text style={s.celda}>Categoría</Text>
								<Text style={s.centro}>Meses</Text>
								<Text style={s.derecha}>Renta</Text>
								<Text style={s.derecha}>Subtotal</Text>
							</View>
							{(r.rentas?.filas || []).map((x) => (
								<View style={s.fila} key={x.desde}>
									<Text style={s.celda}>{mes(x.desde)}</Text>
									<Text style={s.celda}>{mes(x.hasta)}</Text>
									<Text style={s.celda}>
										{x.categoria}
										{/* sin flecha: la fuente del PDF no tiene ese signo y lo imprimía como apóstrofo */}
										{x.categoriaComputable && x.categoriaComputable !== x.categoria ? ` (computable: ${x.categoriaComputable})` : ""}
									</Text>
									<Text style={s.centro}>{x.meses}</Text>
									<Text style={s.derecha}>{importe(x.renta)}</Text>
									<Text style={s.derecha}>{importe(x.renta * x.meses)}</Text>
								</View>
							))}
							<View style={s.totalFila}>
								<Text style={s.celda}>Total</Text>
								<Text style={s.celda} />
								<Text style={s.celda} />
								<Text style={s.centro}>{(r.rentas?.filas || []).reduce((a, x) => a + x.meses, 0)}</Text>
								<Text style={s.derecha} />
								<Text style={s.derecha}>{importe((r.rentas?.filas || []).reduce((a, x) => a + x.renta * x.meses, 0))}</Text>
							</View>
							<Text style={s.nota}>R = {importe(r.R)}</Text>
						</View>
					)}
					{(r.reglas || []).length > 0 && (
						<>
							<Text style={[s.seccionTabla, { marginTop: 14 }]}>Reglas aplicadas</Text>
							<Text style={s.notaTabla}>{NOTA_REGLAS}</Text>
							{(r.reglas || []).map((g) => (
								<View style={s.fila} key={g.id} wrap={false}>
									<Text style={[s.celdaAncha, { flex: 2 }]}>{g.nombre}</Text>
									<Text style={[s.celdaAncha, { flex: 2.2, color: "#4b5563" }]}>{g.norma}</Text>
									<Text style={[s.celda, { flex: 0.9 }, g.apartaDeNorma ? s.mal : {}]}>
										{valorRegla(g.valor)}
										{g.apartaDeNorma ? ` (${MARCA_REGLA_DISTINTA})` : ""}
									</Text>
								</View>
							))}
						</>
					)}
					<Pie />
				</Page>
			)}

			{hayAnexoReajuste && (
				<Page size="A4" style={s.pageTabla}>
					{analisisPbu && (
						<View wrap={false}>
							<Text style={s.seccionTabla}>Análisis del reajuste de la PBU</Text>
							<Text style={s.notaTabla}>
								{analisisPbu.textoCriterio ||
									(analisisPbu.imprimeBlueCorp === false
										? "El criterio elegido no reajusta la PBU: la demostración se muestra igual, para ver cuánto pesa su reajuste en el haber."
										: "La PBU se reajusta siempre, sin comparar contra el 15 %.")}
							</Text>
							<Text style={[s.seccionTabla, { fontSize: 8.5 }]}>Reajuste del MOPRE para la PBU</Text>
							{(analisisPbu.lineas || []).map((l) => (
								<View style={s.fila} key={l.etiqueta}>
									<Text style={[s.celdaAncha, { flex: 3 }]}>{l.etiqueta}</Text>
									<Text style={s.derecha}>
										{l.tipo === "porcentaje"
											? `${importe(l.valor * 100, 1)} %`
											: l.tipo === "coeficiente"
											? importe(l.valor, 5)
											: importe(l.valor)}
									</Text>
								</View>
							))}
							{analisisPbu.textoComparacion ? <Text style={[s.nota, { marginTop: 6 }]}>{analisisPbu.textoComparacion}</Text> : null}
							{analisisPbu.texto ? <Text style={[s.nota, { marginTop: 4 }]}>{analisisPbu.texto}</Text> : null}
							<Text style={[s.nota, { marginTop: 4, fontFamily: "Helvetica-Bold" }]}>
								PBU del haber reajustado: {importe(analisisPbu.pbuAplicada)}
								{analisisPbu.resultado ? ` (${analisisPbu.resultado})` : ""}
							</Text>
						</View>
					)}

					{(volonte || posteriores || moratoria) && (
						<>
							<Text style={[s.seccionTabla, { marginTop: analisisPbu ? 14 : 4 }]}>Detalle de aportes autónomos reajustados</Text>
							{ponderado && (
								<View wrap={false}>
									<Text style={s.notaTabla}>
										R es el promedio ponderado por meses de cada tramo: R = {importe(ponderado.suma)} / {ponderado.meses} ={" "}
										{importe(ponderado.R)}.
									</Text>
									<View style={s.cab}>
										<Text style={[s.celda, { flex: 2 }]}>Tramo</Text>
										<Text style={s.centro}>Meses</Text>
										<Text style={s.derecha}>Promedio</Text>
										<Text style={s.derecha}>Producto</Text>
									</View>
									{ponderado.tramos.map((t) => (
										<View style={s.fila} key={t.nombre}>
											<Text style={[s.celda, { flex: 2 }]}>{TRAMO_AUTONOMOS[t.nombre] || t.nombre}</Text>
											<Text style={s.centro}>{t.meses}</Text>
											<Text style={s.derecha}>{importe(t.R)}</Text>
											<Text style={s.derecha}>{importe(t.producto)}</Text>
										</View>
									))}
									<View style={s.totalFila}>
										<Text style={[s.celda, { flex: 2 }]}>R</Text>
										<Text style={s.centro}>{ponderado.meses}</Text>
										<Text style={s.derecha}>{importe(ponderado.R)}</Text>
										<Text style={s.derecha}>{importe(ponderado.suma)}</Text>
									</View>
								</View>
							)}

							{volonte && (
								<>
									<Text style={[s.seccionTabla, { marginTop: 10, fontSize: 8.5 }]}>Aportes en relación con el haber mínimo (Volonté)</Text>
									<Text style={s.notaTabla}>
										Cada aporte se mide en cantidad de haberes mínimos de su mes. Coeficiente {importe(volonte.coeficiente, 4)} (
										{importe(volonte.sumaCantidad)} / {volonte.meses} meses) por el haber mínimo de {importe(volonte.haberMinimo)} = R{" "}
										{importe(volonte.R)}. Los meses marcados «no» quedan fuera del cómputo.
									</Text>
									<View style={s.cab} fixed>
										<Text style={s.celda}>Período</Text>
										<Text style={s.centro}>Cat.</Text>
										<Text style={s.derecha}>Monto</Text>
										<Text style={s.derecha}>Mínimo</Text>
										<Text style={s.derecha}>Relación</Text>
										<Text style={s.derecha}>Cantidad</Text>
										<Text style={s.centro}>Computa</Text>
									</View>
									{(volonte.filas || []).map((x) => (
										<View style={[s.fila, x.incluida ? {} : { color: "#9ca3af" }]} key={x.periodo} wrap={false}>
											<Text style={s.celda}>{mes(x.periodo)}</Text>
											<Text style={s.centro}>{x.categoria}</Text>
											<Text style={s.derecha}>{importe(x.monto)}</Text>
											<Text style={s.derecha}>{importe(x.minimo)}</Text>
											<Text style={s.derecha}>{importe(x.relacion, 4)}</Text>
											<Text style={s.derecha}>{importe(x.cantidad, 4)}</Text>
											<Text style={s.centro}>{x.incluida ? "sí" : "no"}</Text>
										</View>
									))}
								</>
							)}

							{posteriores && (posteriores.filas || []).length > 0 && (
								<>
									<Text style={[s.seccionTabla, { marginTop: 10, fontSize: 8.5 }]}>Aportes posteriores a junio de 1994 actualizados</Text>
									<Text style={s.notaTabla}>
										Monto del aporte por el coeficiente del índice.
										{posteriores.actisCaporale
											? " Actis Caporale: si el actualizado supera la renta de la categoría en la caja por menos del 15 %, se computa la renta de la caja (en rojo)."
											: ""}
										{posteriores.topeadas ? ` ${posteriores.topeadas} meses topeados.` : ""} Promedio {importe(posteriores.R)} (
										{importe(posteriores.suma)} / {posteriores.meses}).
									</Text>
									<View style={s.cab} fixed>
										<Text style={s.celda}>Período</Text>
										<Text style={s.centro}>Cat.</Text>
										<Text style={s.derecha}>Monto</Text>
										<Text style={s.derecha}>Coeficiente</Text>
										<Text style={s.derecha}>Actualizado</Text>
										<Text style={s.derecha}>Renta caja</Text>
										<Text style={s.derecha}>Computado</Text>
									</View>
									{(posteriores.filas || []).map((x) => (
										<View style={s.fila} key={x.periodo} wrap={false}>
											<Text style={s.celda}>{mes(x.periodo)}</Text>
											<Text style={s.centro}>{x.categoria}</Text>
											<Text style={s.derecha}>{importe(x.monto)}</Text>
											<Text style={s.derecha}>{importe(x.coeficiente, 4)}</Text>
											<Text style={s.derecha}>{importe(x.actualizado)}</Text>
											<Text style={s.derecha}>{importe(x.rentaCaja)}</Text>
											<Text style={[s.derecha, x.computado < x.actualizado ? s.mal : {}]}>{importe(x.computado)}</Text>
										</View>
									))}
								</>
							)}

							{[
								["Aportes posteriores a junio de 1994 con la renta de ANSES", posteriores?.tramos],
								["Meses de moratoria (no se actualizan)", moratoria?.tramos],
							].map(([titulo, tramos]) =>
								(tramos as any[] | undefined)?.length ? (
									<View key={titulo as string} wrap={false}>
										<Text style={[s.seccionTabla, { marginTop: 10, fontSize: 8.5 }]}>{titulo as string}</Text>
										<View style={s.cab}>
											<Text style={s.celda}>Desde</Text>
											<Text style={s.celda}>Hasta</Text>
											<Text style={s.centro}>Cat.</Text>
											<Text style={s.centro}>Meses</Text>
											<Text style={s.derecha}>Renta</Text>
										</View>
										{(tramos as NonNullable<NonNullable<ReajusteMotorPdf["autonomos"]>["moratoria"]>["tramos"])!.map((t) => (
											<View style={s.fila} key={t.desde}>
												<Text style={s.celda}>{mes(t.desde)}</Text>
												<Text style={s.celda}>{mes(t.hasta)}</Text>
												<Text style={s.centro}>{t.categoria}</Text>
												<Text style={s.centro}>{t.meses}</Text>
												<Text style={s.derecha}>{importe(t.renta)}</Text>
											</View>
										))}
									</View>
								) : null,
							)}

							{moratoria && (moratoria.filas || []).length > 0 && (
								<>
									<Text style={[s.seccionTabla, { marginTop: 10, fontSize: 8.5 }]}>Meses de moratoria (no se actualizan)</Text>
									<View style={s.cab} fixed>
										<Text style={s.celda}>Período</Text>
										<Text style={s.centro}>Cat.</Text>
										<Text style={s.derecha}>Valor</Text>
										<Text style={s.celda}>Origen</Text>
									</View>
									{(moratoria.filas || []).map((x) => (
										<View style={s.fila} key={x.periodo} wrap={false}>
											<Text style={s.celda}>{mes(x.periodo)}</Text>
											<Text style={s.centro}>{x.categoria}</Text>
											<Text style={s.derecha}>{importe(x.valor)}</Text>
											<Text style={s.celda}>{x.origen === "junio1994" ? "renta de junio de 1994" : "renta histórica"}</Text>
										</View>
									))}
								</>
							)}
						</>
					)}
					<Pie />
				</Page>
			)}

			{filasSerie.length > 0 && serie && (
				<Page size="A4" style={s.pageTabla}>
					<Text style={s.seccionTabla}>Movilidad del haber mensual</Text>
					<Text style={s.notaTabla}>
						{reajuste ? "El haber reajustado" : "El haber de caja"} evolucionado mes a mes, de {mes(serie.desde)} a {mes(serie.hasta)}, con
						todas las movilidades desde el primer haber. El haber al pago es el bruto del mes con el haber máximo y el mínimo aplicados (sin
						el descuento de obra social): es el haber {reajuste ? "reclamado" : "percibido"} de cada mes en el retroactivo.
						{serie.parte
							? ` Serie de la parte «${serie.parte.etiqueta}» (${importe(
									serie.parte.porcentaje,
							  )} % al inicio): el haber mínimo y el máximo se aplican una sola vez sobre la pensión entera de cada mes y la parte es su proporción.`
							: ""}
						{serie.haberEntero
							? " Con la movilidad de la sentencia el haber se mueve entero: PBU, PC y PAP se muestran en la proporción que tienen en el haber inicial."
							: ""}
						{serie.minimoGarantizado === false ? " Sin completar al haber mínimo (se respondió «No» al haber mínimo garantizado)." : ""}
						{serie.minimo82 ? " El mínimo incluye la garantía del 82 % del salario mínimo (Ley 27.426 art. 5)." : ""}
						{filasSerie.some((x) => x.pensionDerivada) ? " Los meses marcados con * son de la pensión derivada." : ""}
					</Text>
					<View style={s.cab} fixed>
						<Text style={s.celda}>Mes</Text>
						{serieConUnico ? <Text style={s.derecha}>Haber</Text> : null}
						{!serieConUnico ? <Text style={s.derecha}>PBU</Text> : null}
						{!serieConUnico ? <Text style={s.derecha}>PC</Text> : null}
						{!serieConUnico ? <Text style={s.derecha}>PAP</Text> : null}
						<Text style={s.derecha}>Suplementos</Text>
						<Text style={s.derecha}>Haber puro</Text>
						{serieConZona ? <Text style={s.derecha}>Zona austral</Text> : null}
						<Text style={s.derecha}>Tope máx.</Text>
						<Text style={s.derecha}>Compl. mín.</Text>
						<Text style={[s.derecha, { flex: 1.2 }]}>Haber al pago</Text>
						{serieConObraSocial ? <Text style={s.derecha}>Obra social</Text> : null}
						{serieConObraSocial ? <Text style={[s.derecha, { flex: 1.2 }]}>Neto</Text> : null}
						{serieConAguinaldo ? <Text style={s.derecha}>Aguinaldo</Text> : null}
					</View>
					{filasSerie.map((x) => (
						<View key={x.mes} wrap={false}>
							{x.cambio ? <Text style={s.cambio}>{x.cambio}</Text> : null}
							<View style={s.fila}>
								<Text style={s.celda}>
									{mes(x.mes)}
									{x.pensionDerivada ? " *" : ""}
								</Text>
								{serieConUnico ? <Text style={s.derecha}>{importe(x.haberBase)}</Text> : null}
								{!serieConUnico ? <Text style={s.derecha}>{importe(x.PBU)}</Text> : null}
								{!serieConUnico ? <Text style={s.derecha}>{importe(x.PC)}</Text> : null}
								{!serieConUnico ? <Text style={s.derecha}>{importe(x.PAP)}</Text> : null}
								<Text style={s.derecha}>{importe((x.suplemento || 0) + (x.sumaFija || 0))}</Text>
								<Text style={s.derecha}>{importe(x.haberPuro)}</Text>
								{serieConZona ? <Text style={s.derecha}>{x.zonaAustral ? importe(x.zonaAustral) : "-"}</Text> : null}
								<Text style={s.derecha}>{x.descuentoMaximo ? importe(-x.descuentoMaximo) : "-"}</Text>
								<Text style={s.derecha}>{x.complementoMinimo ? importe(x.complementoMinimo) : "-"}</Text>
								<Text style={[s.derecha, { flex: 1.2 }]}>{importe(x.haberAlPago)}</Text>
								{serieConObraSocial ? (
									<Text style={s.derecha}>{typeof x.descuentoObraSocial === "number" ? importe(-x.descuentoObraSocial) : "-"}</Text>
								) : null}
								{serieConObraSocial ? (
									<Text style={[s.derecha, { flex: 1.2 }]}>{typeof x.haberNeto === "number" ? importe(x.haberNeto) : "-"}</Text>
								) : null}
								{serieConAguinaldo ? <Text style={s.derecha}>{x.aguinaldo ? importe(x.aguinaldo) : "-"}</Text> : null}
							</View>
						</View>
					))}
					<Pie />
				</Page>
			)}
		</Document>
	);
};

export default HaberCajaPDF;
