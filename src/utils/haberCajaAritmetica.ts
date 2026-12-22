// Aritmética de la PBU, la PC y la PAP a partir de la salida del motor del haber de caja, para mostrarla como lo hace el
// informe de BlueCorp («Cálculo de PBU PC y PAP»). No recalcula nada: arma la cuenta con los ingredientes que devuelve el
// hub y la compara con el importe del motor; si no coincide (integración del suplemento, anticipada…), lo dice.
import { HaberCajaResultado } from "services/haberCajaService";

export interface AritmeticaComponente {
	componente: "PBU" | "PC" | "PAP";
	/** Importe del motor. */
	valor: number;
	/** Los pasos de la cuenta, en orden. */
	pasos: string[];
	/** La cuenta de los pasos da el importe del motor. */
	cierra: boolean;
	/** Aclaración cuando el importe final lleva ajustes que los pasos no muestran. */
	nota?: string;
}

const TOLERANCIA = 0.02;

const nro = (n: number, decimales = 2) =>
	new Intl.NumberFormat("es-AR", { minimumFractionDigits: decimales, maximumFractionDigits: decimales }).format(n);
/** Número sin ceros de más (porcentajes, factores, meses). */
const corto = (n: number, max = 6) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: max }).format(n);
const mes = (p?: string | null) => (p && /^\d{4}-\d{2}/.test(p) ? `${p.slice(5, 7)}/${p.slice(0, 4)}` : p || "-");
const cerca = (a: number, b: number) => Math.abs(a - b) <= TOLERANCIA;

const NOTA_AJUSTES =
	"El importe final lleva ajustes posteriores a esta cuenta (integración del suplemento o de la suma fija, prestación anticipada o movilidad): están en los avisos del cálculo.";

/** Promedio ponderado de W y R con los meses de un tramo, como lo escribe BlueCorp. */
function pasoPromedio(tramo: { n: number; m: number; p: number } | undefined, W: number, R: number, promedio: number): string {
	const n = tramo?.n || 0;
	const m = tramo?.m || 0;
	const p = tramo?.p || 0;
	const total = n + m + p;
	if (!total || (!m && !p) || !R) return `Promedio: ${nro(promedio)} (el de las remuneraciones, W)`;
	if (!n && !p) return `Promedio: ${nro(promedio)} (el de las rentas de autónomos, R)`;
	return `Promedio ponderado por los meses de cada clase: ((${corto(m)} + ${corto(p)}) × ${nro(R)} + (${corto(n)} + ${corto(p)}) × ${nro(
		W,
	)}) ÷ ${corto(total)} = ${nro(promedio)}`;
}

/** Factores que se aplican después de la base: reciprocidad sobre PC y PAP, y movilidad hasta el mes de la valuación. */
function factores(r: HaberCajaResultado): { factor: number; pasos: string[] } {
	const pasos: string[] = [];
	let factor = 1;
	const prorrata = Number(r.prorrataReciprocidad) > 0 ? Number(r.prorrataReciprocidad) / 100 : 1;
	if (prorrata !== 1 && r.reciprocidadAlcance === "todas") {
		factor *= prorrata;
		pasos.push(`× ${corto(prorrata * 100, 4)} % a cargo de ANSES por el convenio de reciprocidad`);
	}
	const mov = Number(r.factorMovilidad) > 0 ? Number(r.factorMovilidad) : 1;
	if (mov !== 1) {
		factor *= mov;
		pasos.push(`× ${corto(mov, 6)} de movilidad acumulada de ${mes(r.mesParametros)} a ${mes(r.mesValuacion)}`);
	}
	return { factor, pasos };
}

/**
 * La cuenta de cada componente. Vacío en las prestaciones sin PBU, PC ni PAP (retiro por invalidez y pensión directa del
 * art. 97) o si el hub no mandó los ingredientes (resultado guardado con una versión anterior).
 */
export function aritmeticaComponentes(r: HaberCajaResultado): AritmeticaComponente[] {
	if (r.retiroInvalidez || r.pensionDirecta) return [];
	if (!r.porcentajes || !r.anios || !r.promedios) return [];
	const salida: AritmeticaComponente[] = [];

	// PBU: el motor ya manda la cuenta en texto
	const pasosPBU: string[] = [];
	if (r.pbuDetalle) pasosPBU.push(r.pbuDetalle);
	if (r.anios.pbu > 30)
		pasosPBU.push(`${corto(Math.min(r.anios.pbu - 30, 15))} años de servicios excedentes de 30 (1 % por año, art. 20 inc. b)`);
	if (r.edadAvanzada) pasosPBU.push(`× ${corto(r.edadAvanzada.pbuPct)} % por edad avanzada (${r.edadAvanzada.norma})`);
	const prorrata = Number(r.prorrataReciprocidad) > 0 ? Number(r.prorrataReciprocidad) : 100;
	if (prorrata !== 100) pasosPBU.push(`× ${corto(prorrata, 4)} % a cargo de ANSES por el convenio de reciprocidad`);
	if (r.mesValuacion && r.mesParametros && r.mesValuacion !== r.mesParametros) pasosPBU.push(`Valuada en ${mes(r.mesValuacion)}`);
	salida.push({ componente: "PBU", valor: r.PBU, pasos: pasosPBU, cierra: true });

	const f = factores(r);

	// PC (art. 24): porcentaje por año × años anteriores a 7/1994 (hasta 35) × promedio, con el tope del art. 26
	const aniosPC = r.anios.N1computados ?? r.anios.N1;
	const pasosPC: string[] = [];
	const excedente = r.meses?.antes?.excedente35 || 0;
	if (excedente) pasosPC.push(`Se quitaron ${corto(excedente)} meses que exceden los 35 años computables (Dec. 679/95)`);
	pasosPC.push(pasoPromedio(r.meses?.antes, r.W, r.R, r.promedios.antes));
	let basePC = (r.porcentajes.pc / 100) * aniosPC * r.promedios.antes;
	pasosPC.push(
		`${corto(r.porcentajes.pc, 4)} % × ${corto(aniosPC)} años = ${corto(r.porcentajes.pc * aniosPC, 4)} % × ${nro(
			r.promedios.antes,
		)} = ${nro(basePC)}`,
	);
	if (r.topePC) {
		if (r.topeAplicado) {
			pasosPC.push(`Supera el tope del art. 26 (${nro(r.topePC)}): se toma el tope`);
			basePC = r.topePC;
		} else if (basePC > r.topePC + 0.005) pasosPC.push(`Supera el tope del art. 26 (${nro(r.topePC)}): no se aplica (tope eliminado)`);
		else pasosPC.push(`No supera el tope del art. 26 (${nro(r.topePC)})`);
	}
	pasosPC.push(...f.pasos);
	const cierraPC = cerca(basePC * f.factor, r.PC);
	salida.push({ componente: "PC", valor: r.PC, pasos: pasosPC, cierra: cierraPC, ...(cierraPC ? {} : { nota: NOTA_AJUSTES }) });

	// PAP (art. 30): porcentaje por año × años posteriores a 7/1994 × promedio
	const pasosPAP: string[] = [];
	if (r.anios.N2 > 0) {
		pasosPAP.push(pasoPromedio(r.meses?.despues, r.W, r.R, r.promedios.despues));
		const basePAP = (r.porcentajes.pap / 100) * r.anios.N2 * r.promedios.despues;
		pasosPAP.push(
			`${corto(r.porcentajes.pap, 4)} % × ${corto(r.anios.N2)} años = ${corto(r.porcentajes.pap * r.anios.N2, 4)} % × ${nro(
				r.promedios.despues,
			)} = ${nro(basePAP)}`,
		);
		let total = basePAP * f.factor;
		// solicitud anterior al 1/7/2007 valuada desde 7/2007: la PAP pasa del 0,85 % al 1,5 % por año
		const recalculo = (basePAP * 1.5 * f.factor) / 0.85;
		if (!cerca(total, r.PAP) && cerca(recalculo, r.PAP)) {
			pasosPAP.push("× 1,5 ÷ 0,85: desde 7/2007 la PAP se liquida al 1,5 % por año (Ley 26.222; Dec. 313/07)");
			total = recalculo;
		}
		pasosPAP.push(...f.pasos);
		const cierraPAP = cerca(total, r.PAP);
		salida.push({ componente: "PAP", valor: r.PAP, pasos: pasosPAP, cierra: cierraPAP, ...(cierraPAP ? {} : { nota: NOTA_AJUSTES }) });
	} else {
		salida.push({ componente: "PAP", valor: r.PAP, pasos: ["Sin años de servicios posteriores a 7/1994"], cierra: cerca(0, r.PAP) });
	}
	return salida;
}

export interface FilaServicios {
	clase: string;
	antes: number;
	despues: number;
}

/** Meses de servicios computados por clase, antes y después de 7/1994 (lo que BlueCorp lista como coeficientes n, m y p). */
export function serviciosComputados(r: HaberCajaResultado): FilaServicios[] {
	const a = r.meses?.antes;
	const d = r.meses?.despues;
	if (!a) return [];
	const filas: FilaServicios[] = [
		{ clase: "Relación de dependencia (n)", antes: a.n || 0, despues: d?.n || 0 },
		{ clase: "Autónomos (m)", antes: a.m || 0, despues: d?.m || 0 },
		{ clase: "Simultáneos (p)", antes: a.p || 0, despues: d?.p || 0 },
	];
	return filas.filter((f) => f.antes || f.despues);
}

const VALORES_REGLA: Record<string, string> = {
	empleador: "Por empleador",
	mes: "Por mes",
	meses: "Meses con remuneración (hasta 120)",
	periodo: "Período impreso por ANSES",
	ultimos120: "Últimos 120 meses",
	todas: "Todas las filas",
	promedioIndice: "Promedio del índice del renglón",
	partesIguales: "Partes iguales",
	proporcional: "Proporcional",
	solicitud: "Fecha de solicitud",
	alta: "Fecha de alta",
	cesacion: "Mes de la cesación",
	acuerdo: "Mes del acuerdo",
	mesSiguiente: "Mes siguiente a la cesación",
	"420": "420 meses",
};
/** Valor de una regla en palabras. */
/** Texto de las reglas que el cálculo aplica de otra manera que la norma (una opción del operador o lo que manda la sentencia). */
export const NOTA_REGLAS = "Cada regla con su norma. «Distinto de la norma» marca las que este cálculo aplica de otra manera.";
export const MARCA_REGLA_DISTINTA = "distinto de la norma";
export const valorDeRegla = (v: unknown): string =>
	v === null || v === undefined || v === "" ? "No corresponde" : v === true ? "Sí" : v === false ? "No" : VALORES_REGLA[String(v)] || String(v);
