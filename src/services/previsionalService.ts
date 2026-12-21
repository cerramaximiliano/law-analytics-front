import axios from "utils/axios";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";

dayjs.extend(customParseFormat);

// Cliente del retroactivo previsional del hub (POST /api/previsional/retroactivo/calcular,
// law-analytics-server/services/previsionalService.js).

export interface CriterioMovilidad {
	indiceMovilidad: string;
	fechaDesde: string;
	/** Porcentaje del criterio cuando lo lleva (aumento de marzo de 2018). */
	porcentaje?: number;
}

/** Tipo descriptivo del pago a cuenta: no cambia la imputación, sólo cómo se muestra en el resultado y el PDF. */
export type TipoPago = "administrativo" | "embargo" | "deposito_judicial" | "otro";

export const TIPO_PAGO_LABELS: Record<TipoPago, string> = {
	administrativo: "Pago administrativo (ANSES)",
	embargo: "Transferencia por embargo",
	deposito_judicial: "Depósito judicial",
	otro: "Otro pago",
};

export const TIPOS_PAGO: { value: TipoPago; label: string }[] = (Object.keys(TIPO_PAGO_LABELS) as TipoPago[]).map((value) => ({
	value,
	label: TIPO_PAGO_LABELS[value],
}));

export interface PagoACuenta {
	fecha: string;
	importe: number | string;
	tipo?: TipoPago;
}

/** Piso del haber mínimo (percibido y reclamado). "no" solo aparece en guardados anteriores al 20/10/2026: vale como "minimo". */
export type PisoPercibido = "no" | "minimo" | "minimo82" | "sinGarantia";
export type TipoTope = "no" | "si" | "actis_caporale_menor_15" | "actis_caporale_menor_15_sino_descuenta";

export const PISOS_PERCIBIDO: { value: PisoPercibido; label: string }[] = [
	{ value: "minimo", label: "Haber mínimo garantizado" },
	{ value: "minimo82", label: "Haber mínimo garantizado y mínimo del 82 % del SMVyM (ley 27.426, 30 años de aportes)" },
	{ value: "sinGarantia", label: "Sin haber mínimo garantizado: el haber informado con sus aumentos, aunque quede por debajo" },
];

/** Cómo se carga cualquier haber del retroactivo: el motor lo lleva al mínimo y suma la bonificación por zona austral. */
export const AYUDA_HABER_PURO =
	"Haber puro (PBU + PC + PAP), sin el complemento al mínimo ni la bonificación por zona austral: el mínimo y la bonificación se calculan solos cada mes.";
/**
 * La ayuda del campo según la prestación: el retiro por invalidez y la pensión directa (art. 97) son un haber único, sin
 * PBU, PC ni PAP; se cargan igual, sin el complemento al mínimo ni la zona austral.
 */
export const ayudaHaberPuro = (prestacion?: string) =>
	prestacion === "retiro_invalidez" || prestacion === "pension_directa"
		? `Haber ${prestacion === "retiro_invalidez" ? "del retiro" : "de la pensión"} (art. 97: ${
				prestacion === "retiro_invalidez" ? "70 % del ingreso base" : "su porcentaje de la prestación de referencia"
		  }), sin el complemento al mínimo ni la bonificación por zona austral: el mínimo y la bonificación se calculan solos cada mes.`
		: AYUDA_HABER_PURO;
/** Cuándo corresponde el piso del 82 % del SMVyM. */
export const AYUDA_PISO_82 =
	"Con 30 años de aportes sin moratoria corresponde además el mínimo del 82 % del SMVyM (ley 27.426): elegí esa opción. Con moratoria, no.";
/** La bonificación por zona austral: el motor la suma sobre el haber ya llevado al mínimo. */
export const AYUDA_ZONA_AUSTRAL =
	"Bonificación por zona austral (ley 19.485): se suma cada mes sobre el haber ya llevado al mínimo, 20 % hasta 9/2008 y 40 % desde 10/2008";

/** Igual que pisoDe() del motor: el piso del mínimo se aplica solo salvo "minimo82" o "sinGarantia". */
export const pisoNormalizado = (piso?: string): PisoPercibido => (piso === "minimo82" || piso === "sinGarantia" ? piso : "minimo");

export type OpcionBono = "no" | "percibido" | "reclamado" | "ambos";
export type TratamientoBono = "decreto" | "integrado";

export const OPCIONES_BONO: { value: OpcionBono; label: string }[] = [
	{ value: "no", label: "No" },
	{ value: "percibido", label: "Sí, en el haber percibido" },
	{ value: "ambos", label: "Sí, en el haber percibido y en el reclamado" },
	{ value: "reclamado", label: "Sí, en el haber reclamado" },
];

export const TRATAMIENTOS_BONO: { value: TratamientoBono; label: string }[] = [
	{ value: "decreto", label: "Aparte, sin SAC ni obra social (como dicen los decretos)" },
	{ value: "integrado", label: "Sumados al haber, con SAC y obra social (como BlueCorp)" },
];

/**
 * Catálogo del paso «Movilidad» del asistente (patrones y criterios por período) que administra el panel. No confundir con
 * `obtenerCatalogoMovilidad`, que trae los fallos de BlueCorp y todos los criterios del motor para el haber reajustado.
 */
export async function obtenerCatalogoAsistente(): Promise<{ criterios: unknown[]; patrones: unknown[] }> {
	const { data } = await axios.get("/api/previsional/catalogo-ui");
	if (!data || data.success === false || !Array.isArray(data.criterios) || !Array.isArray(data.patrones))
		throw new Error("Catálogo de movilidad no disponible");
	return { criterios: data.criterios, patrones: data.patrones };
}

/** Índices de movilidad que se pueden elegir en cada tramo del haber reclamado (código del motor y su nombre). */
export const INDICES_MOVILIDAD = [
	{ value: "aumentos_generales_anses", label: "Aumentos Generales ANSES por movilidad" },
	{ value: "recomposicion_ley_27426", label: "Recomposición Ley 27.426 — Torelli (salto único en 1/2021)" },
	{ value: "ley_27426_diferido_6_meses", label: "Continuidad Ley 27.426 — IPC+RIPTE mes a mes" },
	{
		value: "art4_dnu_274_24_con_27426_junio",
		label: "Art. 4 DNU 274/24 abr-jun 2024; en junio, además, el 45,88 % de la Ley 27.426 (Galletta)",
	},
	{
		value: "empalme_27426_dnu_70_30_julio_2024",
		label: "Empalme Ley 27.426 – DNU 274/24: 70 % IPC y 30 % RIPTE de enero-abril 2024, en julio de 2024 (Galletta)",
	},
	{
		value: "mayor_27426_o_general",
		label: "El mayor entre la Ley 27.426 y el aumento general, por trimestre, 3/2021 a 3/2024 (Galletta con piso)",
	},
	{
		value: "aguirre_ipc_trimestral",
		label: "Aguirre: IPC de octubre-diciembre 2023 en marzo 2024 y de enero-marzo 2024 en junio 2024",
	},
	{
		value: "amayo_art4_dnu_27426_junio_y_diferencia",
		label: "Amayo: art. 4 DNU 274/24 abr-jun 2024; en junio, además, el 45,88 % de la Ley 27.426 y la diferencia de enero-marzo 2024",
	},
	{ value: "aumento_mar_2021_sem2_2020", label: "Aumento Marzo 2021 por segundo semestre 2020 (Cortes)" },
	{ value: "ipc_trimestral_retrasado_3m", label: "IPC trimestral retrasado 3 meses (Cortes)" },
	{ value: "ley_27426_diferido_3_meses", label: "Ley 27.426 con 3 meses de atraso — IPC+RIPTE" },
	{ value: "ipc_mensual_retrasado_2m", label: "IPC mensual con 2 meses de atraso" },
	{ value: "badaro_isal", label: "Índice de salarios INDEC (Badaro), anual hasta 12/2006" },
	{ value: "ngr_extendido", label: "Nivel General de las Remuneraciones extendido (Sánchez), mensual hasta 03/1995" },
	{ value: "aumentos_porcentuales", label: "Aumentos generales ANSES, solo el porcentaje (sin sumas fijas)" },
	{ value: "sin_movilidad", label: "Sin movilidad" },
];

const NOMBRE_INDICE_MOVILIDAD: Record<string, string> = Object.fromEntries(INDICES_MOVILIDAD.map((i) => [i.value, i.label]));

/** Tramo de un fallo de movilidad del catálogo: criterio del motor y mes en que termina (AAAA-MM; sin `hasta`, abierto). */
export interface TramoFalloMovilidad {
	indiceMovilidad: string;
	hasta?: string;
	porcentaje?: number;
}

/** Fallo de movilidad del catálogo (los de BlueCorp, comunes al retroactivo y al haber reajustado). */
export interface FalloMovilidad {
	id: string;
	nombre: string;
	tribunal: string | null;
	soportado: boolean;
	/** Es uno de los patrones del asistente del retroactivo (allí se muestra como tarjeta, no en el buscador). */
	destacado?: boolean;
	tramos: TramoFalloMovilidad[];
}

export interface CatalogoMovilidad {
	criterios: { value: string; label: string }[];
	fallos: FalloMovilidad[];
}

let catalogoMovilidadCache: Promise<CatalogoMovilidad> | null = null;

/**
 * Pautas de movilidad del hub (GET /api/previsional/movilidad/catalogo), las mismas para el retroactivo y el haber
 * reajustado: solo los fallos y los índices que el panel de administración tiene habilitados. Se pide una vez por sesión.
 */
export function obtenerCatalogoMovilidad(): Promise<CatalogoMovilidad> {
	if (!catalogoMovilidadCache)
		catalogoMovilidadCache = Promise.resolve()
			.then(() => axios.get("/api/previsional/movilidad/catalogo"))
			.then(({ data }) => {
				const c: CatalogoMovilidad = { criterios: data.criterios || [], fallos: data.fallos || [] };
				// los criterios que la lista fija no nombra toman el nombre del motor (pantalla y PDF); `nombres` trae también
				// los que el panel tiene apagados, por si un cálculo guardado usa alguno
				for (const x of c.criterios) if (!NOMBRE_INDICE_MOVILIDAD[x.value]) NOMBRE_INDICE_MOVILIDAD[x.value] = x.label;
				for (const [value, label] of Object.entries((data.nombres || {}) as Record<string, string>))
					if (!NOMBRE_INDICE_MOVILIDAD[value]) NOMBRE_INDICE_MOVILIDAD[value] = label;
				return c;
			})
			.catch((e) => {
				catalogoMovilidadCache = null;
				throw e;
			});
	return catalogoMovilidadCache;
}

/** Nombre de un índice de movilidad; si el código no se conoce, se devuelve tal cual. */
export const nombreIndiceMovilidad = (codigo?: string): string => (codigo && NOMBRE_INDICE_MOVILIDAD[codigo]) || codigo || "-";

/** Texto de cómo se consideraron los refuerzos en un cálculo guardado; `null` si no se consideraron. */
export function descripcionRefuerzos(v: { bono?: string; bonoTratamiento?: string; bonoSubsidios2019y2021?: boolean }): string | null {
	if (!v.bono || v.bono === "no") return null;
	const donde = OPCIONES_BONO.find((o) => o.value === v.bono)?.label.replace(/^Sí, /, "");
	if (!donde) return null;
	const como = v.bonoTratamiento === "integrado" ? "sumados al haber, con SAC y obra social" : "aparte, sin SAC ni obra social";
	const subsidios = v.bonoSubsidios2019y2021 === false ? "; sin los subsidios de 12/2019, 4/2021, 5/2021 y 8/2021" : "";
	return `Considerados ${donde}, ${como}${subsidios}`;
}

/** Moneda del haber inicial (el motor la pasa a pesos con los divisores del haber de caja). "ARS" = pesos. */
export const MONEDAS_HABER = [
	{ value: "ARS", label: "Pesos (desde 1/1992)" },
	{ value: "australes", label: "Australes (6/1985 a 12/1991)" },
	{ value: "pesosArgentinos", label: "Pesos argentinos (6/1983 a 5/1985)" },
	{ value: "pesosLey", label: "Pesos ley 18.188 (1/1970 a 5/1983)" },
];
const monedaMotor = (m?: string) => (m && m !== "ARS" ? m : undefined);
const NOMBRE_MONEDA: Record<string, string> = { australes: "australes", pesosArgentinos: "pesos argentinos", pesosLey: "pesos ley" };
/** Importe del haber inicial con su moneda: "$ 1.000,00" o "4.880.140,21 australes". */
export function importeHaber(h: { importe: number; moneda?: string }, money: (n: number) => string): string {
	const nombre = h.moneda && NOMBRE_MONEDA[h.moneda];
	return nombre
		? `${new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(h.importe)} ${nombre}`
		: money(h.importe);
}

/** Haber percibido cargado a mano para un mes (periodo "YYYY-MM"). */
export interface PercibidoMensual {
	periodo: string;
	importe: number;
}

export const AVISO_PERCIBIDO_MANUAL_SIN_ACTUALIZACION =
	"Los haberes percibidos se cargaron a mano: la actualización automática no está disponible porque no hay percibidos para los meses nuevos.";

/** Meses ("YYYY-MM") del período de diferencias: desde el inicio hasta el fin del reclamo (o el cierre, si es anterior). */
export function mesesDelPeriodo(values: any): string[] {
	const desde = dayjs(values.fechaDesdeReclamado, "DD/MM/YYYY", true);
	const fin = [values.fechaHastaReclamado, values.fechaCierre]
		.map((v) => dayjs(v, "DD/MM/YYYY", true))
		.filter((d) => d.isValid())
		.sort((a, b) => a.valueOf() - b.valueOf())[0];
	if (!desde.isValid() || !fin || fin.isBefore(desde, "month")) return [];
	const out: string[] = [];
	for (let m = desde.startOf("month"); !m.isAfter(fin, "month") && out.length < 1200; m = m.add(1, "month")) out.push(m.format("YYYY-MM"));
	return out;
}

/** Meses del período sin un percibido mayor a 0 cargado. */
export function mesesSinPercibido(values: any): string[] {
	const cargados = new Set(
		(values.percibidosMensuales || []).filter((x: any) => x && Number(x.importe) > 0).map((x: PercibidoMensual) => x.periodo),
	);
	return mesesDelPeriodo(values).filter((p) => !cargados.has(p));
}

/** Descripción del percibido cargado a mano para el resultado y el PDF; null si no es manual. */
export function descripcionPercibidoManual(percibido: RetroactivoInput["percibido"] | undefined): string | null {
	if (!percibido || percibido.modo !== "manual") return null;
	const l = percibido.manual || [];
	const mes = (p?: string) => (p ? `${p.slice(5)}/${p.slice(0, 4)}` : "");
	return `Cargado por el usuario mes a mes (${l.length} ${l.length === 1 ? "mes" : "meses"}${
		l.length ? `, ${mes(l[0].periodo)} a ${mes(l[l.length - 1].periodo)}` : ""
	}), sin movilidad`;
}

/**
 * De dónde sale el haber percibido, para los parámetros del PDF: la serie del haber de caja calculado, la carga manual
 * de todos los meses o un haber inicial llevado con los aumentos generales. `desdeHaberCaja` solo vale mientras el
 * retroactivo sigue vinculado a su haber de caja (`formulario.cadenaOrigen.serie`): al desvincular vuelve al texto común.
 */
export function origenPercibido(
	percibido: RetroactivoInput["percibido"] | undefined,
	desdeHaberCaja: boolean,
	money: (n: number) => string,
	fecha: (f: string) => string,
): string | null {
	if (!percibido) return null;
	const mes = (p?: string) => (p ? `${p.slice(5, 7)}/${p.slice(0, 4)}` : "");
	if (percibido.modo === "manual") {
		const l = percibido.manual || [];
		if (!l.length) return desdeHaberCaja ? "Tomado del haber de caja calculado." : "Carga manual de todos los percibidos, mes a mes.";
		const pri = l[0];
		const ult = l[l.length - 1];
		const meses = `${l.length} ${l.length === 1 ? "mes" : "meses"}`;
		const rango = l.length === 1 ? mes(pri.periodo) : `${mes(pri.periodo)} a ${mes(ult.periodo)}`;
		return desdeHaberCaja
			? `Tomado del haber de caja calculado: serie mes a mes de ${rango} (${meses}), que parte de ${money(pri.importe)} en ${mes(
					pri.periodo,
			  )}.`
			: `Carga manual de todos los percibidos, mes a mes: ${rango} (${meses}), desde ${money(pri.importe)} en ${mes(pri.periodo)}${
					l.length > 1 ? ` hasta ${money(ult.importe)} en ${mes(ult.periodo)}` : ""
			  }.`;
	}
	const reajustes = percibido.reajustes?.length || percibido.reajuste ? " y los reajustes administrativos informados" : "";
	return `Haber inicial de ${importeHaber(percibido, money)} al ${fecha(
		percibido.fecha,
	)}, llevado mes a mes con los aumentos generales de ANSES por movilidad${reajustes}.`;
}

export interface RetroactivoInput {
	desde: string;
	/** Retroactivo que sale de un haber de caja o reajustado: el caso de ese haber (cupo de casos del Pack Previsional). */
	casoOrigen?: { prestacion: string; fechas: { fad: string; solicitud?: string; cese?: string } };
	/** El haber guardado de origen: el hub toma de él el caso si no viene `casoOrigen`. */
	origenRef?: string;
	/** Por defecto true: el interés impago tras un pago devenga intereses (art. 770 inc. c CCyC). */
	capitalizarInteresImpago?: boolean;
	/** Por defecto false: el haber reclamado de cada mes no baja del percibido de ese mes (mes con diferencia 0 en lugar de negativa). */
	noInferiorAlPercibido?: boolean;
	hasta?: string;
	consolidacion: string;
	/** Pensión: porcentaje del haber cargado y cambios por bajas de copartícipes (`desde` AAAA-MM: primer mes con el porcentaje nuevo). */
	coparticipes?: { porcentajeInicial: number; cambios: { desde: string; porcentaje: number }[] };
	percibido: {
		importe: number;
		fecha: string;
		moneda?: string;
		reajuste?: { fecha: string; importe: number } | null;
		reajustes?: { fecha: string; importe: number; descuentoPct?: number }[];
		piso?: PisoPercibido;
		/** "manual": el percibido es exactamente `manual` (un importe por mes de todo el período). */
		modo?: "manual";
		manual?: PercibidoMensual[];
	};
	reclamado: {
		importe: number;
		fecha: string;
		moneda?: string;
		criterios: CriterioMovilidad[];
		pension?: { fecha: string; porcentaje: number } | null;
		piso?: PisoPercibido;
		/** Saltos multiplicativos del haber en un mes (los arma el haber reajustado). */
		pasos?: { periodo: string; factor: number }[];
	};
	confiscatoriedad?: { criterio: string; desde?: string; hasta?: string } | null;
	zonaAustral?: boolean;
	tope?: {
		tipo: TipoTope;
		evaluacion?: "cadaPeriodo" | "haberActual" | "haberInicial" | "mes";
		/** Mes en que se evalúa el tope (AAAA-MM), con evaluacion "mes". */
		mes?: string;
		porcentaje?: number | null;
		desde?: string;
		hasta?: string;
		/** Hasta tres períodos de aplicación; si vienen, reemplazan a desde/hasta. */
		periodos?: { desde?: string; hasta?: string }[];
		/** Haber máximo movido con Badaro (ISAL hasta 12/2006 y después el porcentaje de la movilidad) desde esa fecha. */
		maximoBadaro?: { desde: string } | null;
		// con zona austral: máximo por el coeficiente de la zona desde el inicio (opción de BlueCorp); sin ella, máximo hasta 12/2015 y × 1,4 desde 1/2016
		zonaDesdeInicio?: boolean;
	};
	sac?: boolean;
	obraSocialPct?: number;
	/** "inssjp": 3 % hasta el haber mínimo y 6 % sobre el resto; sin ella, `obraSocialPct` plano (guardados anteriores). */
	obraSocialRegla?: "inssjp";
	tasa?: string;
	pagos?: { fecha: string; importe: number; tipo?: TipoPago }[];
	bono?: "no" | { percibido: boolean; reclamado: boolean; tratamiento: TratamientoBono; incluirSubsidios2019y2021?: boolean };
	/** Tope con el salario del activo (CSJN "Villanustre"): el haber computado no supera el porcentaje del salario. */
	villanustre?: VillanustreInput | null;
}

export interface VillanustreInput {
	porcentaje: number;
	/** Cada salario rige desde su mes hasta el siguiente. */
	salarios: { fecha: string; importe: number }[];
	/** Circular 70/14: los meses sin salario cargado mueven el último con la variación del SMVM. */
	pautaSalarial?: boolean;
}

export interface FilaRetroactivo {
	periodo: string;
	percibido: number;
	reclamado: number;
	diferencia: number;
	haberMaximo: number | null;
	quitaTope: number;
	diferenciaMenosTope: number;
	sac: number;
	obraSocial: number;
	capital: number;
	interes: number;
	tramo: number;
	coefPercibido?: number;
	coefReclamado?: number;
	bonoPercibido?: number;
	bonoReclamado?: number;
	diferenciaBono?: number;
	salarioActividad?: number;
	limiteVillanustre?: number;
	quitaVillanustre?: number;
	pautaSalarial?: boolean;
}

/** Tramo de la liquidación (se corta en el mes de cada pago). El último no tiene pago ni saldos. */
export interface TramoRetroactivo {
	hasta: string;
	capitalTramo: number;
	interesTramo: number;
	interesSobreSaldo: number;
	pago?: number;
	/** Fecha y tipo del pago que corta el tramo (el hub los manda desde 10/2026; los guardados viejos no los traen). */
	pagoFecha?: string;
	pagoTipo?: TipoPago | null;
	imputadoInteres?: number;
	imputadoCapital?: number;
	saldoCapital?: number;
	saldoInteres?: number;
}

/** Tramo de la descripción de la movilidad: períodos AAAA-MM, criterio elegido, regla aplicada y texto para imprimir. */
export interface TramoMovilidad {
	desde: string;
	hasta: string;
	criterio: string;
	aplicado: string;
	texto: string;
}

export interface RetroactivoResultado {
	success: boolean;
	capitalizarInteresImpago?: boolean;
	noInferiorAlPercibido?: boolean;
	/** porcentaje de obra social que aplicó el motor (6 si la entrada no lo traía); los cálculos guardados antes no lo tienen */
	obraSocialPct?: number;
	/** "inssjp" si aplicó 3 % hasta el haber mínimo y 6 % sobre el resto */
	obraSocialRegla?: "inssjp";
	desde: string;
	consolidacion: string;
	tasa: { tipo: string; descripcion?: string; metodo: string };
	bono?: { percibido: boolean; reclamado: boolean; tratamiento: TratamientoBono; incluirSubsidios2019y2021?: boolean };
	villanustre?: VillanustreInput | null;
	filas: FilaRetroactivo[];
	pagos: { fecha: string; importe: number; tipo?: TipoPago; detalle?: string }[];
	tramos: TramoRetroactivo[];
	totales: { capital: number; intereses: number; total: number; pagado: number; saldo: number };
	haberReajustado: { periodo: string; reclamado: number; percibido: number };
	/** El percibido salió de la grilla cargada a mano (sin movilidad). */
	percibidoManual?: boolean;
	avisos: string[];
	/** Movilidad de punta a punta de cada serie: tramos con la regla aplicada y su texto (motores anteriores no lo traen). */
	movilidad?: { percibido: TramoMovilidad[] | null; reclamado: TramoMovilidad[] | null };
}

/** DD/MM/YYYY (o MM/YYYY) → YYYY-MM-DD; deja pasar fechas ya ISO. */
export function aISO(fecha?: string | null): string {
	if (!fecha) return "";
	if (/^\d{4}-\d{2}-\d{2}/.test(fecha)) return fecha.slice(0, 10);
	const d = dayjs(fecha, ["DD/MM/YYYY", "MM/YYYY"], true);
	return d.isValid() ? d.format("YYYY-MM-DD") : "";
}

const numero = (v: unknown) => (v === "" || v === null || v === undefined ? NaN : Number(v));

/** Reajustes administrativos del percibido: el primero del formulario y los adicionales, por fecha. */
function reajustesDe(values: any) {
	const pct = (v: unknown) => (Number.isFinite(numero(v)) && numero(v) > 0 ? numero(v) : 0);
	return [
		{ fecha: values.fechaAltaReajuste, importe: values.importeReajuste, descuentoPct: values.descuentoReajuste },
		...(values.reajustesAdicionales || []),
	]
		.filter((r: any) => r && r.fecha && Number(r.importe) > 0)
		.map((r: any) => ({ fecha: aISO(r.fecha), importe: Number(r.importe), descuentoPct: pct(r.descuentoPct) }))
		.sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
}

/** Solo los meses del período, en orden: lo cargado fuera del período no se manda. */
function percibidosDelPeriodo(values: any): PercibidoMensual[] {
	const m = new Map<string, number>(
		(values.percibidosMensuales || [])
			.filter((x: any) => x && x.periodo && Number(x.importe) > 0)
			.map((x: any) => [x.periodo, Number(x.importe)] as [string, number]),
	);
	return mesesDelPeriodo(values)
		.filter((p) => m.has(p))
		.map((periodo) => ({ periodo, importe: m.get(periodo) as number }));
}

/** Períodos de aplicación del tope además del primero (BlueCorp admite hasta tres). */
function periodosExtra(values: any): { desde?: string; hasta?: string }[] {
	if (!values.tipoTope || values.tipoTope === "no") return [];
	return (values.topePeriodosExtra || [])
		.filter((x: any) => x && (x.desde || x.hasta))
		.slice(0, 2)
		.map((x: any) => ({ desde: aISO(x.desde) || undefined, hasta: aISO(x.hasta) || undefined }));
}

/** Cambios en los copartícipes de la pensión cargados en el wizard (solo los completos). */
export function coparticipesDe(values: any): RetroactivoInput["coparticipes"] | undefined {
	if (values.prestacion !== "pension_directa" && values.prestacion !== "pension_derivada") return undefined;
	const cambios = (values.coparticipesCambios || [])
		.map((x: any) => ({ desde: aISO(x?.desde).slice(0, 7), porcentaje: numero(x?.porcentaje) }))
		.filter((x: any) => /^\d{4}-\d{2}$/.test(x.desde) && x.porcentaje > 0);
	if (!cambios.length) return undefined;
	return { porcentajeInicial: numero(values.coparticipesInicial), cambios };
}

/** Renglón «Cambios en los copartícipes» de la planilla: «100 %; 90 % desde 02/2014; 70 % desde 09/2018». */
export function textoCoparticipes(c: RetroactivoInput["coparticipes"] | undefined | null): string | null {
	if (!c || !Array.isArray(c.cambios) || !c.cambios.length) return null;
	const pct = (n: number) => `${String(Number(n)).replace(".", ",")} %`;
	const cambios = [...c.cambios].sort((a, b) => (a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : 0));
	return [pct(c.porcentajeInicial), ...cambios.map((x) => `${pct(x.porcentaje)} desde ${x.desde.slice(5, 7)}/${x.desde.slice(0, 4)}`)].join(
		"; ",
	);
}

/**
 * Errores de carga de los cambios en los copartícipes, por campo del formulario (vacío si está todo bien). Los renglones
 * sin ningún dato no cuentan.
 */
export function erroresCoparticipes(values: any): Record<string, string> {
	const e: Record<string, string> = {};
	if (values.prestacion !== "pension_directa" && values.prestacion !== "pension_derivada") return e;
	const cambios: any[] = values.coparticipesCambios || [];
	const pctValido = (v: unknown) => numero(v) > 0 && numero(v) <= 100;
	const meses = new Set<string>();
	let alguno = false;
	cambios.forEach((x, i) => {
		const vacio = !x?.desde && (x?.porcentaje === "" || x?.porcentaje === null || x?.porcentaje === undefined);
		if (vacio) return;
		alguno = true;
		const mes = aISO(x?.desde).slice(0, 7);
		if (!/^\d{4}-\d{2}$/.test(mes)) e[`coparticipesCambios[${i}].desde`] = "Ingresá el primer mes con el porcentaje nuevo";
		else if (meses.has(mes)) e[`coparticipesCambios[${i}].desde`] = "Ya hay un cambio cargado en ese mes";
		else meses.add(mes);
		if (!pctValido(x?.porcentaje)) e[`coparticipesCambios[${i}].porcentaje`] = "Ingresá un porcentaje entre 0 y 100";
	});
	if (alguno && !pctValido(values.coparticipesInicial))
		e.coparticipesInicial = "Ingresá el porcentaje de los haberes cargados (entre 0 y 100)";
	return e;
}

/** Arma el input del motor a partir de los valores del wizard. */
export function armarInputRetroactivo(values: any): RetroactivoInput {
	const fechaPercibido = aISO(values.haberPagadoAl);
	const pct = numero(values.pensionPorcentaje);
	const topePct = numero(values.topePorcentaje);
	const origen = values.cadenaOrigen && !values.cadenaOrigen.origenBorrado ? values.cadenaOrigen : null;
	return {
		...(origen?.caso ? { casoOrigen: origen.caso } : {}),
		...(origen?.calculatorId ? { origenRef: String(origen.calculatorId) } : {}),
		desde: aISO(values.fechaDesdeReclamado),
		hasta: aISO(values.fechaHastaReclamado) || undefined,
		consolidacion: aISO(values.fechaCierre || values.fechaHastaReclamado),
		percibido: values.percibidoManual
			? {
					importe: Number(values.haberPagadoAnses),
					fecha: fechaPercibido,
					modo: "manual",
					manual: percibidosDelPeriodo(values),
			  }
			: {
					importe: Number(values.haberPagadoAnses),
					fecha: fechaPercibido,
					moneda: monedaMotor(values.monedaHaberPagado),
					reajustes: values.tieneReajuste ? reajustesDe(values) : [],
					piso: pisoNormalizado(values.pisoPercibido),
			  },
		reclamado: {
			importe: Number(values.haberReclamado),
			fecha: aISO(values.haberReclamadoAl) || fechaPercibido,
			moneda: monedaMotor(values.monedaReclamado),
			criterios: (values.criteriosMovilidad || [])
				.filter((c: CriterioMovilidad) => c && c.indiceMovilidad && c.fechaDesde)
				.map((c: CriterioMovilidad) => ({
					indiceMovilidad: c.indiceMovilidad,
					fechaDesde: aISO(c.fechaDesde),
					...(c.porcentaje !== undefined && c.porcentaje !== null ? { porcentaje: Number(c.porcentaje) } : {}),
				})),
			pension: values.pensionFecha && pct > 0 ? { fecha: aISO(values.pensionFecha), porcentaje: pct } : null,
			piso: pisoNormalizado(values.pisoReclamado),
			// saltos del haber reajustado que vienen del cálculo encadenado (PAP al 1,5 % en 7/2007, zona austral en 10/2008)
			...(Array.isArray(values.reclamadoPasos) && values.reclamadoPasos.length ? { pasos: values.reclamadoPasos } : {}),
		},
		// confiscatoriedad admitida (criterio del catálogo del haber reajustado)
		...(values.confiscatoriedad ? { confiscatoriedad: { criterio: String(values.confiscatoriedad) } } : {}),
		...(coparticipesDe(values) ? { coparticipes: coparticipesDe(values) } : {}),
		zonaAustral: !!values.zonaAustral,
		tope: {
			tipo: values.tipoTope || "no",
			evaluacion: values.topeEvaluacion || "cadaPeriodo",
			porcentaje: Number.isFinite(topePct) && topePct > 0 ? topePct : null,
			desde: aISO(values.topeDesde) || undefined,
			hasta: aISO(values.topeHasta) || undefined,
			...(values.topeEvaluacion === "mes" && aISO(values.topeMes) ? { mes: aISO(values.topeMes).slice(0, 7) } : {}),
			...(periodosExtra(values).length
				? {
						periodos: [
							{ desde: aISO(values.topeDesde) || undefined, hasta: aISO(values.topeHasta) || undefined },
							...periodosExtra(values),
						],
				  }
				: {}),
			maximoBadaro:
				values.tipoTope && values.tipoTope !== "no" && values.topeMaximoBadaro
					? { desde: aISO(values.topeMaximoBadaroDesde) || "2002-01-01" }
					: null,
			...(values.zonaAustral && values.tipoTope && values.tipoTope !== "no" && values.topeZonaDesdeInicio ? { zonaDesdeInicio: true } : {}),
		},
		sac: values.sac !== false,
		obraSocialPct: values.obraSocial === "inssjyp_pami" ? 6 : 0,
		// INSSJyP como la ley 19.032 y BlueCorp: 3 % hasta el haber mínimo y 6 % sobre el resto
		...(values.obraSocial === "inssjyp_pami" ? { obraSocialRegla: "inssjp" as const } : {}),
		tasa: values.tasaInteresSentencia || "tasaPasivaBCRA",
		pagos: (values.pagosACuenta || [])
			.filter((p: PagoACuenta) => p && p.fecha && Number(p.importe) > 0)
			.map((p: PagoACuenta) => ({ fecha: aISO(p.fecha), importe: Number(p.importe), tipo: p.tipo || "administrativo" })),
		capitalizarInteresImpago: values.capitalizarInteresImpago !== false,
		noInferiorAlPercibido: values.noInferiorAlPercibido === true,
		bono:
			values.bono && values.bono !== "no"
				? {
						percibido: values.bono === "percibido" || values.bono === "ambos",
						reclamado: values.bono === "reclamado" || values.bono === "ambos",
						tratamiento: values.bonoTratamiento === "integrado" ? "integrado" : "decreto",
						// subsidios de 12/2019, 4/2021, 5/2021 y 8/2021: por defecto se cuentan (BlueCorp no los suma)
						incluirSubsidios2019y2021: values.bonoSubsidios2019y2021 !== false,
				  }
				: "no",
		villanustre: villanustreDe(values),
	};
}

function villanustreDe(values: any): VillanustreInput | null {
	if (!values.villanustre) return null;
	const salarios = (values.villanustreSalarios || [])
		.filter((x: any) => x && x.fecha && Number(x.importe) > 0)
		.map((x: any) => ({ fecha: aISO(x.fecha), importe: Number(x.importe) }));
	if (!salarios.length) return null;
	const pct = numero(values.villanustrePorcentaje);
	return { porcentaje: Number.isFinite(pct) && pct > 0 ? pct : 70, salarios, pautaSalarial: !!values.villanustrePauta };
}

/**
 * Grilla sugerida para cargar los percibidos a mano: el haber percibido que calcula el motor (aumentos generales,
 * reajustes y piso) para cada mes del período de diferencias.
 */
export async function seriePercibidoSugerida(values: any): Promise<PercibidoMensual[]> {
	const input = armarInputRetroactivo({ ...values, percibidoManual: false });
	const { data } = await axios.post("/api/previsional/retroactivo/serie-percibido", {
		desde: input.desde,
		hasta: input.hasta,
		consolidacion: input.consolidacion,
		zonaAustral: input.zonaAustral,
		percibido: input.percibido,
		pension: input.reclamado.pension,
	});
	return data.serie || [];
}

export async function calcularRetroactivo(input: RetroactivoInput): Promise<RetroactivoResultado> {
	const { data } = await axios.post("/api/previsional/retroactivo/calcular", input);
	return data;
}

/**
 * Registra en el hub que el usuario chocó con el aviso de plan del retroactivo (alimenta
 * `customFields.retroactivoBloqueadoAt/Count` del contacto de marketing). Falla en silencio:
 * la medición nunca debe romper la UI.
 */
export async function registrarRetroactivoBloqueado(): Promise<void> {
	try {
		await axios.post("/api/previsional/retroactivo/bloqueado");
	} catch {
		// sin efecto en la UI
	}
}
