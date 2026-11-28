import axios from "utils/axios";
import type { RetroactivoInput, RetroactivoResultado, TipoPago } from "services/previsionalService";

// Códigos de validación de documentos emitidos (law-analytics-server):
// - POST /api/previsional/validaciones (autenticado): registra los totales del PDF y devuelve el código.
// - GET /api/public/validaciones/:codigo (público): lo que ve quien escanea el QR del papel.

export interface EmitirValidacionParams {
	input: RetroactivoInput;
	totales: RetroactivoResultado["totales"];
	calculatorId?: string | null;
	datos: { titular: string | null; expedienteAdmin: string | null; prestacion: string | null };
}

export interface ValidacionEmitida {
	success: true;
	codigo: string;
	url: string;
	huella: string;
	emitidoEn: string;
}

/** Lo que el código certifica de un haber de caja: los promedios, los componentes y el haber. */
export interface TotalesHaberCaja {
	W: number;
	R: number;
	PBU: number;
	PC: number;
	PAP: number;
	haber: number;
}
const CAMPOS_HABER_CAJA: (keyof TotalesHaberCaja)[] = ["W", "R", "PBU", "PC", "PAP", "haber"];
export const totalesHaberCaja = (resultado: Partial<TotalesHaberCaja> | null | undefined): TotalesHaberCaja =>
	Object.fromEntries(CAMPOS_HABER_CAJA.map((k) => [k, Math.round(Number(resultado?.[k] || 0) * 100) / 100])) as unknown as TotalesHaberCaja;

export interface EmitirValidacionHaberCajaParams {
	/** La entrada que devolvió /haber-caja/calcular (la que recibió el motor). */
	input: unknown;
	totales: TotalesHaberCaja;
	calculatorId?: string | null;
	datos: { titular: string | null; expedienteAdmin: string | null; prestacion: string | null };
}

/** Documento validado de un haber de caja (GET /api/public/validaciones/:codigo con tipo `previsional_haber_caja`). */
export interface HaberCajaValidado {
	codigo: string;
	tipo: "previsional_haber_caja";
	emitidoEn: string;
	huellaCorta: string;
	titular: string | null;
	expediente: string | null;
	prestacion: string | null;
	fad: string | null;
	mesValuacion: string | null;
	criterio: string | null;
	datosVersion: string | null;
	tipoCalculo: "haber" | "art97";
	haberCaja: TotalesHaberCaja & { suplemento: number; zonaAustral: number; complementoMinimo: number; haberConMinimo: number | null };
	art97: { ingresoBase: number; pctReferencia: number; prestacionReferencia: number; porcentajePension: number | null } | null;
	pensionDerivada: { mes: string; porcentaje: number; haber: number; haberConMinimo: number } | null;
}
export const esHaberCajaValidado = (d: { tipo?: string } | null | undefined): d is HaberCajaValidado =>
	d?.tipo === "previsional_haber_caja";

export interface DocumentoValidado {
	codigo: string;
	tipo: "previsional_retroactivo" | string;
	emitidoEn: string;
	huellaCorta: string;
	titular: string | null;
	expediente: string | null;
	prestacion: string | null;
	desde: string;
	cierre: string;
	tasa: string | null;
	totales: { capital: number; intereses: number; total: number; pagado: number; saldo: number };
	pagos: { fecha: string; importe: number; tipo?: TipoPago | string | null }[];
	haberReajustado: { periodo: string; reclamado: number } | null;
}

export type ResultadoConsulta =
	| { estado: "valido"; documento: DocumentoValidado | HaberCajaValidado }
	| { estado: "no_encontrado" }
	| { estado: "demasiadas_consultas" }
	| { estado: "error" };

export async function emitirValidacion({ input, totales, calculatorId, datos }: EmitirValidacionParams): Promise<ValidacionEmitida> {
	const { data } = await axios.post(
		"/api/previsional/validaciones",
		{
			input,
			totales,
			...(calculatorId ? { calculatorId } : {}),
			datos,
		},
		// Corto: si el hub tarda, el PDF sale igual sin el bloque de validación.
		{ timeout: 10000 },
	);
	if (!data?.codigo || !data?.url) throw new Error("Respuesta de validación incompleta");
	return data as ValidacionEmitida;
}

/** Código de validación de la planilla del haber de caja: POST /api/previsional/haber-caja/validaciones. */
export async function emitirValidacionHaberCaja({
	input,
	totales,
	calculatorId,
	datos,
}: EmitirValidacionHaberCajaParams): Promise<ValidacionEmitida> {
	const { data } = await axios.post(
		"/api/previsional/haber-caja/validaciones",
		{ input, totales, ...(calculatorId ? { calculatorId } : {}), datos },
		// Corto: si el hub tarda, el PDF sale igual sin el bloque de validación.
		{ timeout: 10000 },
	);
	if (!data?.codigo || !data?.url) throw new Error("Respuesta de validación incompleta");
	return data as ValidacionEmitida;
}

/** Nunca lanza: traduce 404/429/otros a un estado para la página pública. */
export async function consultarValidacion(codigo: string): Promise<ResultadoConsulta> {
	try {
		const { data } = await axios.get(`/api/public/validaciones/${encodeURIComponent(codigo)}`);
		if (data?.valido && data.documento) return { estado: "valido", documento: data.documento };
		return { estado: "no_encontrado" };
	} catch (e: any) {
		const status = e?.response?.status;
		if (status === 404) return { estado: "no_encontrado" };
		if (status === 429) return { estado: "demasiadas_consultas" };
		return { estado: "error" };
	}
}

/** Largo del código sin guiones: tres grupos de cuatro (7K4M-2QXT-9ZD3). */
const LARGO_CODIGO = 12;

/**
 * Normaliza lo que escribe la persona: mayúsculas, sin espacios ni signos, con un guion cada cuatro caracteres.
 * Sirve también para ir formateando mientras escribe ("7k4m2" → "7K4M-2").
 */
export function normalizarCodigo(texto: string): string {
	const limpio = (texto || "")
		.toUpperCase()
		.replace(/[^A-Z0-9]/g, "")
		.slice(0, LARGO_CODIGO);
	return (limpio.match(/.{1,4}/g) || []).join("-");
}

export const codigoCompleto = (codigo: string) => /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(codigo);
