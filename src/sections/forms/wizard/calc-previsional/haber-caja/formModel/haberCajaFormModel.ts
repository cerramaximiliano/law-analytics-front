// Formulario del haber de caja (Formik): valores, valores iniciales y armado de la entrada del motor.
// Las fechas van en AAAA-MM-DD (campos de fecha) y los períodos se escriben MM/AAAA o AAAA-MM.
import {
	aniosDeServicios,
	CatalogoHaberCaja,
	CriterioMonedasViejas,
	Excedente35,
	excedentesDe30,
	HaberCajaInput,
	leerImporte,
	monedaPorDefectoDelPeriodo,
	normalizarPeriodo,
	PbuAmpoAl,
	PrestacionHaberCaja,
	PrestacionSelector,
	ProgramaHaberCaja,
	TiempoAMD,
} from "services/haberCajaService";

export const FORM_ID = "haberCajaForm";
/** Marcador del titular cuando el cálculo está vinculado a una carpeta (mismo que el retroactivo). */
export const CAUSA_VINCULADA = "__CAUSA_VINCULADA__";

export interface TiempoTexto {
	a: string;
	m: string;
	d: string;
}
export type ClaseServicio = "n" | "m" | "p";
export type TramoServicio = "antes" | "despues";

export interface FilaRemuneracionForm {
	id: number;
	periodo: string;
	/** Último mes del renglón, si abarca varios. */
	hasta: string;
	importe: string;
	/** Vacío = automática (la moneda por defecto del período: convención de BlueCorp); con valor, la que corrigió el usuario. */
	moneda: string;
	/**
	 * Días con aportes del mes incompleto (1 a 30; vacío = mes entero). Solo se muestra y viaja en el retiro por invalidez y
	 * la pensión directa (art. 97), donde la ventana de 60 meses se cuenta de fecha a fecha.
	 */
	dias: string;
}
export interface FilaAutonomoForm {
	id: number;
	desde: string;
	hasta: string;
	categoria: string;
	/** Aporte pagado con moratoria: no cambia el haber de caja; el haber reajustado lo calcula aparte. */
	moratoria: boolean;
}

export interface HaberCajaValues {
	reclamante: string;
	folderId: string;
	folderName: string;
	/** Prestación del selector («anticipada» = jubilación con la reducción de la anticipada). */
	prestacion: PrestacionSelector;
	/** Guardados anteriores: la anticipada era una casilla sobre la jubilación. Hoy es una prestación del selector. */
	anticipada: boolean;
	anticipadaPorcentaje: number | string;
	/** Anticipada: mes en que el titular cumple la edad (MM/AAAA); desde ahí el haber se paga entero. */
	anticipadaConversion: string;
	porcentajePension: number | string;
	/** «¿Es pensión derivada?»: sobre la prestación del causante, con su porcentaje y la fecha del fallecimiento. */
	pensionDerivada: boolean;
	pensionDerivadaPorcentaje: number | string;
	pensionDerivadaFallecimiento: string;
	/** Retiro por invalidez y pensión directa: aportante regular (70 %) o irregular con derecho (50 %). */
	tipoAfiliado: "regular" | "irregular";
	/**
	 * Pensión directa, como las pide BlueCorp: datos del causante y de los derechohabientes. El nacimiento y el sexo del
	 * causante quedan visibles y deshabilitados (el cálculo no los usa). Las cantidades de derechohabientes arman la tabla del
	 * reparto del art. 98, que va aparte: el haber de la pensión (70 % de la prestación de referencia) no depende de ellas.
	 */
	causanteNacimiento: string;
	causanteSexo: "" | "F" | "M";
	conyuges: string;
	hijosMenores: string;
	hijosIncapacitados: string;
	/** Último mes con derecho de cada hijo menor que lo pierde (MM/AAAA, separados por coma); vacío = lo conservan todos. */
	hijosHasta: string;
	programa: ProgramaHaberCaja;
	fad: string;
	cese: string;
	solicitud: string;
	alta: string;
	acuerdo: string;
	/** Visible y deshabilitada: el motor todavía no la usa. */
	inicioPago: string;
	promedioDesde: string;
	promedioHasta: string;
	zonaAustral: boolean;
	reciprocidad: number | string;
	reciprocidadAlcance: "pbu" | "todas";
	servicios: Record<ClaseServicio, Record<TramoServicio, TiempoTexto>>;
	/**
	 * Años de servicios excedentes de 30 que bonifican la PBU (Ley 24.241 art. 20). Vacío = los que salen de los servicios
	 * cargados; con valor (0 a 15), los corrige a mano.
	 */
	excedentesPBU: string;
	/** Opción de cálculo: de qué clase se quitan los meses anteriores a 7/1994 que pasan de 35 años (PC). */
	excedente35: "" | Excedente35;
	/** En qué moneda están los importes anteriores al peso (cambia la moneda de todas esas filas de una vez). Por defecto, como BlueCorp. */
	monedasViejas: CriterioMonedasViejas;
	remuneraciones: FilaRemuneracionForm[];
	autonomos: FilaAutonomoForm[];
	/** Computar la categoría efectivamente aportada (sin la equiparación del Dec. 1361/80). */
	sinEquiparacion: boolean;
	mesActualizacion: "cesacion" | "acuerdo";
	/** Mes desde el que la PAP al 0,85 % pasa al 1,5 % (ver `admitePapRecalculo`). La norma: 7/2007; ANSES lo liquidó desde 9/2007. */
	papRecalculoDesde: "2007-07" | "2007-09";
	topeArt9: boolean;
	topeArt14: boolean;
	divisorW: "" | "120" | "meses";
	aplicarMaximo: boolean;
	/** «¿Considera el haber mínimo garantizado?»: el haber de caja no baja del haber mínimo. Por defecto sí. */
	aplicarMinimo: boolean;
	/**
	 * «¿Aplica el mínimo del 82 % del SMVyM?» (Ley 24.241 art. 125 bis; Res. SSS 25-E/2017), para la serie mensual. Vacío: lo
	 * decide el cálculo (sí, salvo moratoria o afiliado irregular del art. 97); «si» / «no»: lo que respondió el usuario.
	 */
	minimo82: "" | "si" | "no";
	/** El beneficio se obtuvo con moratoria: al marcarlo, la pregunta del 82 % queda en «no» (BlueCorp: «en los casos de moratoria, indicar NO»). */
	moratoria: boolean;
	/**
	 * Módulo de la PBU anterior a 3/2009 cuando el cese es anterior a la adquisición (ver `admitePbuAmpoAl`). Vacío: el del
	 * criterio de cálculo (ANSES: AMPO del mes de cese en las adquisiciones hasta 10/2006); con valor, lo que eligió el usuario.
	 */
	pbuAmpoAl: "" | PbuAmpoAl;
	/** Vínculo de la cadena previsional guardado con el cálculo (no se edita en la pantalla). */
	[clave: string]: any;
}

const TIEMPO_VACIO: TiempoTexto = { a: "", m: "", d: "" };
const tramoVacio = () => ({ antes: { ...TIEMPO_VACIO }, despues: { ...TIEMPO_VACIO } });
export const FILAS_INICIALES = 3;

let siguienteId = 1;
export const nuevaFilaRemuneracion = (periodo = "", importe = "", hasta = "", moneda = "", dias = ""): FilaRemuneracionForm => ({
	id: siguienteId++,
	periodo,
	hasta,
	importe,
	moneda,
	dias,
});
export const nuevaFilaAutonomo = (desde = "", hasta = "", categoria = ""): FilaAutonomoForm => ({
	id: siguienteId++,
	desde,
	hasta,
	categoria,
	moratoria: false,
});

export const valoresIniciales = (): HaberCajaValues => ({
	reclamante: "",
	folderId: "",
	folderName: "",
	prestacion: "jubilacion",
	anticipada: false,
	anticipadaPorcentaje: "",
	anticipadaConversion: "",
	porcentajePension: "",
	pensionDerivada: false,
	pensionDerivadaPorcentaje: "",
	pensionDerivadaFallecimiento: "",
	tipoAfiliado: "regular",
	causanteNacimiento: "",
	causanteSexo: "",
	conyuges: "",
	hijosMenores: "",
	hijosIncapacitados: "",
	hijosHasta: "",
	programa: "ansesPrpa",
	fad: "",
	cese: "",
	solicitud: "",
	alta: "",
	acuerdo: "",
	inicioPago: "",
	promedioDesde: "",
	promedioHasta: "",
	zonaAustral: false,
	reciprocidad: "",
	reciprocidadAlcance: "pbu",
	servicios: { n: tramoVacio(), m: tramoVacio(), p: tramoVacio() },
	excedentesPBU: "",
	excedente35: "",
	monedasViejas: "bluecorp",
	remuneraciones: Array.from({ length: FILAS_INICIALES }, () => nuevaFilaRemuneracion()),
	autonomos: [],
	sinEquiparacion: false,
	mesActualizacion: "cesacion",
	papRecalculoDesde: "2007-07",
	topeArt9: true,
	topeArt14: true,
	divisorW: "",
	aplicarMaximo: true,
	aplicarMinimo: true,
	minimo82: "",
	moratoria: false,
	pbuAmpoAl: "",
});

// ---- lectura de los campos ----

const texto = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const entero = (t: string) => {
	const n = Number(texto(t));
	return Number.isInteger(n) && n >= 0 ? n : NaN;
};

/** Años, meses y días del formulario → { a, m, d }; null si hay un valor inválido (meses 0 a 11, días 0 a 30). */
export function tiempoDe(t: TiempoTexto | undefined): TiempoAMD | null {
	const a = texto(t?.a) ? entero(t!.a) : 0;
	const m = texto(t?.m) ? entero(t!.m) : 0;
	const d = texto(t?.d) ? entero(t!.d) : 0;
	if ([a, m, d].some(Number.isNaN) || a > 80 || m > 11 || d > 30) return null;
	return { a, m, d };
}
export const tiempoVacio = (t: TiempoAMD | null) => !t || !(t.a || t.m || t.d);

export const filaRemuneracionVacia = (f: FilaRemuneracionForm) => !texto(f.periodo) && !texto(f.importe) && !texto(f.hasta);
export const filaAutonomoVacia = (f: FilaAutonomoForm) => !texto(f.desde) && !texto(f.hasta) && !texto(f.categoria);

/** Número de un campo de porcentaje (NumberField guarda número; al reabrir puede venir texto). undefined si está vacío. */
export function porcentajeDe(v: unknown): number | undefined {
	if (v === "" || v === null || v === undefined) return undefined;
	const n = typeof v === "number" ? v : leerImporte(String(v));
	return n === null || !Number.isFinite(n) ? NaN : n;
}

/** Titular que se muestra y se guarda (la carpeta vinculada manda sobre el marcador interno). */
export const titularDe = (values: Pick<HaberCajaValues, "reclamante" | "folderName">) =>
	texto(values.reclamante).startsWith(CAUSA_VINCULADA) ? values.folderName || "" : texto(values.reclamante);

/** Prestación del selector → la que recibe el motor (la anticipada es una jubilación con reducción). */
export const prestacionDelMotor = (p: PrestacionSelector): PrestacionHaberCaja =>
	p === "pensionJubilacion" ? "pension" : p === "pension" || p === "edadAvanzada" || p === "retiroInvalidez" ? p : "jubilacion";
/** Las dos pensiones directas: la del art. 97 (ingreso base) y la del afiliado con derecho a jubilación (PBU, PC y PAP). */
export const esPensionDirecta = (p: PrestacionSelector) => p === "pension" || p === "pensionJubilacion";
/** Prestaciones que no usan los servicios: salen del ingreso base (art. 97). */
export const sinServicios = (p: PrestacionSelector) => p === "pension" || p === "retiroInvalidez";
/**
 * Prestaciones que admiten renglones parciales («Días»): las del art. 97, cuya ventana de 60 meses se cuenta de fecha a
 * fecha (retiro por invalidez y pensión directa por el ingreso base).
 */
export const admiteDiasParciales = sinServicios;
/** Días de un renglón: entero de 1 a 30; undefined si está vacío y NaN si no es válido. */
export function diasDe(v: unknown): number | undefined {
	const t = texto(v);
	if (!t) return undefined;
	if (!/^\d{1,2}$/.test(t)) return NaN;
	const n = Number(t);
	return n >= 1 && n <= 30 ? n : NaN;
}
/** Porcentaje de la pensión directa cuando el campo queda vacío (el que liquida BlueCorp). */
export const PORCENTAJE_PENSION_DIRECTA = 70;
/** ¿La prestación elegida es la anticipada? (también los guardados anteriores: jubilación con la casilla marcada). */
export const esAnticipada = (values: Pick<HaberCajaValues, "prestacion" | "anticipada">) =>
	values.prestacion === "anticipada" || (values.prestacion === "jubilacion" && !!values.anticipada);
/** Prestaciones sobre las que se puede preguntar «¿Es pensión derivada?» (la del causante). */
export const admiteDerivada = (p: PrestacionSelector) =>
	p === "jubilacion" || p === "retiroInvalidez" || p === "edadAvanzada" || p === "anticipada";

const FECHA_ISO = /^\d{4}-(0[1-9]|1[0-2])-\d{2}$/;
const mesDe = (fecha: unknown) => (FECHA_ISO.test(texto(fecha)) ? texto(fecha).slice(0, 7) : "");

/**
 * La PBU puede calcularse con el AMPO del mes de cese o con el de la adquisición: solo en las prestaciones con PBU, con
 * adquisición anterior a 11/2006 y cese en un mes anterior al de los parámetros del cálculo (la adquisición o, si es
 * posterior, la solicitud), que a su vez es anterior a 3/2009 (desde entonces la PBU no depende del AMPO).
 */
export function admitePbuAmpoAl(values: Pick<HaberCajaValues, "prestacion" | "fad" | "cese" | "solicitud">): boolean {
	if (sinServicios(values.prestacion)) return false;
	const fad = mesDe(values.fad);
	const cese = mesDe(values.cese);
	if (!fad || !cese || fad >= "2006-11") return false;
	const solicitud = mesDe(values.solicitud);
	const parametros = solicitud > fad ? solicitud : fad;
	return parametros < "2009-03" && cese < parametros;
}

/**
 * La opción del mes en que la PAP pasa al 1,5 % solo tiene efecto si la PAP nació al 0,85 %: solicitud (o, sin ella,
 * adquisición) anterior a 7/2007.
 */
export function admitePapRecalculo(values: Pick<HaberCajaValues, "prestacion" | "fad" | "solicitud">): boolean {
	if (sinServicios(values.prestacion)) return false;
	const desde = mesDe(values.solicitud) || mesDe(values.fad);
	return !!desde && desde < "2007-07";
}

/** El módulo de la PBU que rige si el usuario no elige: el perfil BlueCorp toma el de la adquisición; el de ANSES, el del cese. */
export const pbuAmpoAlPorDefecto = (programa: unknown): PbuAmpoAl => (programa === "bluecorp" ? "adquisicion" : "cese");

/** Años de servicios de la PBU que salen de los tiempos cargados (lo que calcularía el motor); null si hay un tiempo inválido. */
export function aniosPBUCalculados(servicios: HaberCajaValues["servicios"] | undefined): number | null {
	const tiempos = (["n", "m", "p"] as const).flatMap((c) => [tiempoDe(servicios?.[c]?.antes), tiempoDe(servicios?.[c]?.despues)]);
	return tiempos.some((t) => t === null) ? null : aniosDeServicios(tiempos);
}
/** Cantidad de derechohabientes (entero de 0 a 20); undefined si el campo está vacío, NaN si no es válido. */
export function cantidadDerechohabientes(v: unknown): number | undefined {
	if (!texto(v)) return undefined;
	const n = entero(String(v));
	return Number.isNaN(n) || n > 20 ? NaN : n;
}
/**
 * Últimos meses con derecho de los hijos menores que lo pierden: «08/2018, 03/2021» → ["2018-08", "2021-03"].
 * [] si el campo está vacío; null si algún mes no se entiende.
 */
export function hijosHastaDe(v: unknown): string[] | null {
	if (!texto(v)) return [];
	const meses = String(v)
		.split(/[,;]/)
		.map((x) => x.trim())
		.filter(Boolean)
		.map((x) => normalizarPeriodo(x));
	return meses.some((x) => !x) ? null : (meses as string[]);
}
/** Derechohabientes de la pensión directa para la entrada del motor; undefined si no se cargó ninguno. */
export function derechohabientesDe(
	values: Pick<HaberCajaValues, "conyuges" | "hijosMenores" | "hijosIncapacitados"> & Partial<Pick<HaberCajaValues, "hijosHasta">>,
): HaberCajaInput["derechohabientes"] {
	const c = cantidadDerechohabientes(values.conyuges) || 0;
	const m = cantidadDerechohabientes(values.hijosMenores) || 0;
	const i = cantidadDerechohabientes(values.hijosIncapacitados) || 0;
	const hasta = m > 0 ? hijosHastaDe(values.hijosHasta) || [] : [];
	return c + m + i > 0
		? { conyuges: c, hijosMenores: m, hijosIncapacitados: i, ...(hasta.length ? { hijosHasta: hasta } : {}) }
		: undefined;
}
/** Años excedentes de 30 corregidos a mano (0 a 15); undefined si el campo está vacío, NaN si no es válido. */
export function excedentesCargados(v: unknown): number | undefined {
	if (!texto(v)) return undefined;
	const n = entero(String(v));
	return Number.isNaN(n) || n > 15 ? NaN : n;
}
export { excedentesDe30 };

/**
 * Entrada del motor a partir de los valores ya validados del formulario. La moneda de cada fila es la que corrigió el
 * usuario o, si quedó en automática, la moneda por defecto del período según el catálogo (convención de BlueCorp); sin
 * catálogo va sin moneda y la pone el hub con la misma tabla.
 */
export function armarEntradaHaberCaja(values: HaberCajaValues, catalogo?: CatalogoHaberCaja | null): HaberCajaInput {
	const servicios: HaberCajaInput["servicios"] = {};
	const esPensionArt97 = values.prestacion === "pension";
	const esPension = esPensionDirecta(values.prestacion);
	const esInvalidez = values.prestacion === "retiroInvalidez";
	const pideServicios = !sinServicios(values.prestacion);
	(["n", "m", "p"] as const).forEach((clase) => {
		if (!pideServicios) return;
		const antes = tiempoDe(values.servicios?.[clase]?.antes);
		const despues = tiempoDe(values.servicios?.[clase]?.despues);
		if (tiempoVacio(antes) && tiempoVacio(despues)) return;
		servicios[clase] = { antes: antes || { a: 0, m: 0, d: 0 }, despues: despues || { a: 0, m: 0, d: 0 } };
	});

	const conDias = admiteDiasParciales(values.prestacion);
	const remuneraciones = (values.remuneraciones || [])
		.filter((f) => !filaRemuneracionVacia(f))
		.map((f) => {
			// los días solo viajan en las prestaciones del art. 97 (en las demás el campo no se muestra)
			const dias = conDias ? diasDe(f.dias) : undefined;
			const periodo = normalizarPeriodo(f.periodo) as string;
			const hasta = texto(f.hasta) ? normalizarPeriodo(f.hasta) : null;
			const automatica = !texto(f.moneda);
			const moneda = texto(f.moneda) || monedaPorDefectoDelPeriodo(catalogo, periodo)?.clave;
			return {
				periodo,
				importe: leerImporte(f.importe) as number,
				...(moneda ? { moneda } : {}),
				// la moneda quedó en automática: se guarda la marca para que al reabrir la fila siga en automática
				...(automatica && moneda ? { monedaAutomatica: true } : {}),
				...(hasta && hasta > periodo ? { hasta } : {}),
				...(dias ? { dias } : {}),
			};
		})
		.sort((x, y) => x.periodo.localeCompare(y.periodo));

	const periodos = (values.autonomos || [])
		.filter((f) => !filaAutonomoVacia(f))
		.map((f) => ({
			desde: normalizarPeriodo(f.desde) as string,
			hasta: normalizarPeriodo(f.hasta) as string,
			categoria: texto(f.categoria),
			...(f.moratoria ? { moratoria: true } : {}),
		}))
		.sort((x, y) => x.desde.localeCompare(y.desde));

	const anticipada = esAnticipada(values);
	const derivada = !!values.pensionDerivada && admiteDerivada(values.prestacion);
	const pctDerivada = porcentajeDe(values.pensionDerivadaPorcentaje);
	const excedentes = excedentesCargados(values.excedentesPBU);
	const pctPension = porcentajeDe(values.porcentajePension);
	const derechohabientes = esPension ? derechohabientesDe(values) : undefined;
	const pctAnticipada = porcentajeDe(values.anticipadaPorcentaje);
	const conversionAnticipada = texto(values.anticipadaConversion) ? normalizarPeriodo(values.anticipadaConversion) : null;
	const reciprocidad = porcentajeDe(values.reciprocidad);
	const promedioDesde = texto(values.promedioDesde) ? normalizarPeriodo(values.promedioDesde) : null;
	const promedioHasta = texto(values.promedioHasta) ? normalizarPeriodo(values.promedioHasta) : null;

	return {
		programa: values.programa,
		prestacion: prestacionDelMotor(values.prestacion),
		...(values.prestacion === "pensionJubilacion" ? { viaPension: "pbu" as const } : {}),
		...(esPension && pctPension !== undefined ? { porcentajePension: pctPension } : {}),
		...(derechohabientes ? { derechohabientes } : {}),
		...(anticipada
			? {
					anticipada:
						pctAnticipada !== undefined || conversionAnticipada
							? {
									...(pctAnticipada !== undefined ? { porcentaje: pctAnticipada } : {}),
									...(conversionAnticipada ? { conversion: conversionAnticipada } : {}),
							  }
							: true,
			  }
			: {}),
		...(derivada && pctDerivada !== undefined
			? { pensionDerivada: { fallecimiento: values.pensionDerivadaFallecimiento, porcentaje: pctDerivada } }
			: {}),
		...((esInvalidez || esPensionArt97) && values.tipoAfiliado === "irregular" ? { tipoAfiliado: "irregular" as const } : {}),
		...(excedentes !== undefined && pideServicios ? { aniosPBU: 30 + excedentes } : {}),
		fechas: {
			fad: values.fad,
			...(values.cese ? { cese: values.cese } : {}),
			...(values.solicitud ? { solicitud: values.solicitud } : {}),
			...(values.alta ? { alta: values.alta } : {}),
			...(values.acuerdo ? { acuerdo: values.acuerdo } : {}),
			...(values.inicioPago ? { inicialPago: values.inicioPago } : {}),
		},
		...(promedioDesde && promedioHasta ? { periodoPromedio: { desde: promedioDesde, hasta: promedioHasta } } : {}),
		...(pideServicios ? { servicios } : {}),
		remuneraciones,
		...(periodos.length ? { autonomo: { periodos, ...(values.sinEquiparacion ? { equivalencia: false } : {}) } } : {}),
		...(values.zonaAustral ? { zonaAustral: true } : {}),
		...(reciprocidad !== undefined ? { prorrataReciprocidad: reciprocidad, reciprocidadAlcance: values.reciprocidadAlcance || "pbu" } : {}),
		...(values.excedente35 ? { excedente35: values.excedente35 } : {}),
		...(values.mesActualizacion === "acuerdo" ? { mesActualizacion: "acuerdo" as const } : {}),
		...(values.papRecalculoDesde === "2007-09" && admitePapRecalculo(values) ? { papRecalculoDesde: "2007-09" as const } : {}),
		...(values.topeArt9 === false ? { topeArt9: false } : {}),
		...(values.topeArt14 === false ? { topeArt14: false } : {}),
		...(values.divisorW === "120" ? { divisorW: 120 as const } : values.divisorW === "meses" ? { divisorW: "meses" as const } : {}),
		...(values.aplicarMaximo === false ? { aplicarMaximo: false } : {}),
		// las dos preguntas del mínimo: van explícitas (la del 82 %, solo si el usuario respondió; con moratoria queda en «no»)
		aplicarMinimo: !!values.aplicarMinimo,
		...(values.moratoria ? { moratoria: true } : {}),
		...(values.minimo82 ? { minimo82: values.minimo82 === "si" } : {}),
		// el módulo de la PBU viaja solo si el usuario lo eligió y el caso lo admite; sin el campo decide el motor
		...((values.pbuAmpoAl === "cese" || values.pbuAmpoAl === "adquisicion") && admitePbuAmpoAl(values)
			? { pbuAmpoAl: values.pbuAmpoAl }
			: {}),
	};
}
