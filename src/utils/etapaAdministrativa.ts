// Etapa administrativa (29/12/2026): textos, filtros y filas de exportación de la lista de carpetas con trámites ante
// un organismo. Puro, sin React: lo usan la página, el Excel y el PDF.
import type { EtapaEtiqueta, EtapaFila, EtapaResultado } from "api/anses";

export const ORGANISMO: Record<string, string> = { anses: "ANSES" };

export const RESULTADO: Record<EtapaResultado, string> = {
	en_curso: "En curso",
	favorable: "Favorable",
	desfavorable: "Desfavorable",
	mixto: "Favorable y desfavorable",
	cerrado: "Cerrado",
	sin_expedientes: "Sin expedientes",
};

const MOTIVO: Record<string, string> = {
	clave_rechazada: "Clave rechazada: hay que actualizarla",
	segundo_factor: "ANSES pide un código adicional",
	validar_contacto: "El titular tiene que validar sus datos en Mi ANSES",
	carpeta_archivada: "En pausa: la carpeta está archivada",
	carpeta_en_papelera: "En pausa: la carpeta está en la papelera",
	sin_carpeta: "En pausa: la carpeta ya no existe",
	sin_pack: "En pausa: sin lugar en el Pack Previsional",
	excede_pack: "En pausa: supera los clientes del Pack Previsional",
};

/** Motivos de una última lectura que no se completó y se reintenta sola: no piden nada al estudio. */
const REINTENTO = new Set([
	"captcha_rechazado",
	"portal",
	"desconocido",
	"interrumpida",
	"freno",
	"proxy_sin_salida",
	"formulario",
	"incompleta",
	"captcha",
	"resolvedor",
]);

/** Qué hacer ante cada motivo que frena el seguimiento. */
const ACCION: Record<string, string> = {
	clave_rechazada: "Actualizá la Clave de la Seguridad Social desde la carpeta.",
	segundo_factor: "El titular tiene que quitar el código adicional o ingresar por su cuenta.",
	validar_contacto: "Cuando el titular valide sus datos, avisá desde la carpeta para retomar.",
	carpeta_archivada: "Se retoma sola al desarchivar la carpeta.",
	carpeta_en_papelera: "Se retoma sola al restaurar la carpeta.",
	sin_pack: "Se retoma sola cuando la cuenta tenga el Pack Previsional.",
	excede_pack: "Se retoma sola al sumar un bloque o liberar un lugar.",
};

export type SenalSeguimiento = "ok" | "esperando" | "aviso" | "error" | "ninguna";

/**
 * La señal que va sobre el ícono del organismo y su explicación:
 *   ok: se está siguiendo · esperando: todavía no hubo primera lectura · aviso: en pausa o la última lectura no se
 *   completó (no pide nada urgente) · error: el estudio o el titular tienen que hacer algo · ninguna: sin seguimiento.
 */
export function senalSeguimiento(f: EtapaFila): { senal: SenalSeguimiento; titulo: string; detalle: string } {
	const nombre = ORGANISMO[f.organismo] || f.organismo;
	const s = f.seguimiento;
	const lectura = fechaCorta(s?.ultimaLectura);
	const ultima = lectura ? `Última lectura: ${lectura}.` : "";
	if (!s)
		return { senal: "ninguna", titulo: `${nombre}: sin seguimiento automático`, detalle: "Los trámites de esta carpeta se cargan a mano." };
	if (s.estado === "desvinculado")
		return { senal: "ninguna", titulo: `${nombre}: desvinculado`, detalle: "Ya no se sigue; se conserva lo leído." };
	const motivo = s.motivo || "";
	if (s.estado === "atencion")
		return {
			senal: "error",
			titulo: `${nombre}: ${MOTIVO[motivo] || "hay que revisar la clave"}`,
			detalle: [ACCION[motivo], ultima].filter(Boolean).join(" "),
		};
	if (s.estado === "pausado" || motivo === "excede_pack")
		return {
			senal: "aviso",
			titulo: `${nombre}: ${MOTIVO[motivo] || "seguimiento en pausa"}`,
			detalle: [ACCION[motivo], ultima].filter(Boolean).join(" "),
		};
	if (s.estado === "pendiente")
		return {
			senal: "esperando",
			titulo: `${nombre}: esperando la primera lectura`,
			detalle: "Suele estar lista a los pocos minutos de vincular la clave.",
		};
	if (REINTENTO.has(motivo))
		return {
			senal: "aviso",
			titulo: `${nombre}: la última lectura no se completó`,
			detalle: ["Se reintenta sola; no hay que hacer nada.", ultima].filter(Boolean).join(" "),
		};
	if (s.estado === "leyendo") return { senal: "ok", titulo: `${nombre}: leyendo ahora`, detalle: ultima };
	return { senal: "ok", titulo: `${nombre}: seguimiento al día`, detalle: ultima };
}

/** «2026-12-01» o una fecha ISO → «1/12/2026» (sin correr el día por la zona horaria). */
export function fechaCorta(v?: string | null): string {
	if (!v) return "";
	const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
	if (m && v.length === 10) return `${Number(m[3])}/${Number(m[2])}/${m[1]}`;
	const d = new Date(v);
	return isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-AR", { day: "numeric", month: "numeric", year: "numeric" });
}

/** Cómo llega la información de la carpeta. */
export function origenTexto(f: EtapaFila): string {
	if (f.origen === "manual") return "Carga manual";
	if (f.origen === "ambos") return "Automático y carga manual";
	return "Seguimiento automático";
}

/** Estado del seguimiento automático en una línea. */
export function seguimientoTexto(f: EtapaFila): string {
	const s = f.seguimiento;
	if (!s) return "Sin seguimiento automático";
	if (s.estado === "desvinculado") return "Desvinculado: se conserva lo leído";
	if (s.motivo && MOTIVO[s.motivo]) return MOTIVO[s.motivo];
	if (s.estado === "leyendo") return "Leyendo ahora";
	if (s.estado === "pendiente") return "Esperando la primera lectura";
	return "Al día";
}

/** «1 en curso · 2 favorables · 1 desfavorable»; vacío si la carpeta no tiene expedientes. */
export function expedientesTexto(f: EtapaFila): string {
	const e = f.expedientes;
	const partes: string[] = [];
	if (e.enCurso) partes.push(`${e.enCurso} en curso`);
	if (e.favorables) partes.push(`${e.favorables} ${e.favorables === 1 ? "favorable" : "favorables"}`);
	if (e.desfavorables) partes.push(`${e.desfavorables} ${e.desfavorables === 1 ? "desfavorable" : "desfavorables"}`);
	if (e.cerrados) partes.push(`${e.cerrados} ${e.cerrados === 1 ? "cerrado" : "cerrados"}`);
	return partes.join(" · ");
}

/** «2026-01» → «01/2026». */
export const periodoCorto = (p?: string | null): string => (p && /^\d{4}-\d{2}$/.test(p) ? `${p.slice(5)}/${p.slice(0, 4)}` : "");

/** «Haber reajustado desde 01/2026 · Retroactivo cobrado en 09/2020»; vacío si los recibos no muestran nada. */
export function recibosTexto(f: EtapaFila): string {
	const partes: string[] = [];
	if (f.recibos?.reajuste) partes.push(`Haber reajustado desde ${periodoCorto(f.recibos.reajuste)}`);
	if (f.recibos?.retroactivo) partes.push(`Retroactivo cobrado en ${periodoCorto(f.recibos.retroactivo)}`);
	if (f.recibos?.variacion) partes.push(`Cambio del haber fuera de la movilidad en ${periodoCorto(f.recibos.variacion)}`);
	return partes.join(" · ");
}

export type FiltroRecibos = "todos" | "reajuste" | "retroactivo" | "variacion";
export type FiltroResultado = "todos" | "en_curso" | "favorable" | "desfavorable";
export type FiltroSeguimiento = "todos" | "automatico" | "manual" | "revisar";
/** Días hacia atrás en los que tuvo que haber un movimiento. */
export type FiltroMovimiento = "todos" | "7" | "30" | "90";
export type OrdenEtapa = "nombre" | "movimiento" | "lectura" | "expedientes" | "seguimiento";

/** Criterios de orden, con el título que se muestra. */
export const ORDEN: Record<OrdenEtapa, string> = {
	nombre: "Carpeta",
	seguimiento: "Seguimiento",
	expedientes: "Expedientes",
	lectura: "Última lectura",
	movimiento: "Último movimiento",
};

/** Las fechas arrancan de lo más reciente a lo más antiguo; el resto, ascendente. */
export const ordenDescInicial = (o: OrdenEtapa): boolean => o === "movimiento" || o === "lectura" || o === "expedientes";

const PESO_SENAL: Record<SenalSeguimiento, number> = { error: 0, aviso: 1, esperando: 2, ok: 3, ninguna: 4 };
const totalExpedientes = (f: EtapaFila): number =>
	f.expedientes.enCurso + f.expedientes.favorables + f.expedientes.desfavorables + f.expedientes.cerrados;

/**
 * Ordena sin tocar la lista original. Las filas sin dato (sin lectura, sin movimiento) quedan siempre al final,
 * en cualquier dirección; a igual valor se conserva el orden por nombre que trae la lista.
 */
export function ordenar(filas: EtapaFila[], orden: OrdenEtapa, desc: boolean): EtapaFila[] {
	// La lista llega del hub ordenada por nombre: ese es el orden base y el desempate.
	const base = [...filas];
	if (orden === "nombre") return desc ? base.reverse() : base;
	const clave = (f: EtapaFila): string | number | null =>
		orden === "movimiento"
			? ultimaActividad(f) || null
			: orden === "lectura"
			? (f.seguimiento?.ultimaLectura || "").slice(0, 10) || null
			: orden === "expedientes"
			? totalExpedientes(f)
			: PESO_SENAL[senalSeguimiento(f).senal];
	return base.sort((a, b) => {
		const x = clave(a);
		const y = clave(b);
		if (x === y) return 0;
		if (x === null) return 1;
		if (y === null) return -1;
		return (x < y ? -1 : 1) * (desc ? -1 : 1);
	});
}

export interface FiltrosEtapa {
	q: string;
	resultado: FiltroResultado;
	seguimiento: FiltroSeguimiento;
	/** Ids de etiquetas del estudio: pasa la carpeta que tenga cualquiera de las elegidas. Vacío = todas. */
	etiquetas: string[];
	movimiento: FiltroMovimiento;
	/** Lo detectado en los recibos de haberes. */
	recibos: FiltroRecibos;
	/** «todos» o el código del organismo. */
	organismo: string;
	orden: OrdenEtapa;
	/** Dirección del orden. */
	desc: boolean;
	archivadas: boolean;
}

export const FILTROS_INICIALES: FiltrosEtapa = {
	q: "",
	resultado: "todos",
	seguimiento: "todos",
	etiquetas: [],
	movimiento: "todos",
	recibos: "todos",
	organismo: "todos",
	orden: "nombre",
	desc: false,
	archivadas: false,
};

export const MOVIMIENTO: Record<Exclude<FiltroMovimiento, "todos">, string> = {
	"7": "Últimos 7 días",
	"30": "Últimos 30 días",
	"90": "Últimos 90 días",
};

/**
 * «aaaa-mm-dd» del último movimiento de la carpeta: el cambio de estado más reciente de un expediente o la última
 * novedad que detectó el seguimiento automático, lo que sea posterior. Vacío si no hubo ninguno.
 */
export function ultimaActividad(f: EtapaFila): string {
	const mov = (f.ultimoMovimiento || "").slice(0, 10);
	let nov = "";
	if (f.ultimaNovedad) {
		const d = new Date(f.ultimaNovedad);
		if (!isNaN(d.getTime())) nov = aDia(d);
	}
	return mov > nov ? mov : nov;
}

const aDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Etiquetas presentes en la lista, sin repetir, por nombre, con cuántas carpetas tiene cada una. */
export function etiquetasDisponibles(filas: EtapaFila[]): Array<EtapaEtiqueta & { carpetas: number }> {
	const porId = new Map<string, EtapaEtiqueta & { carpetas: number }>();
	for (const f of filas) {
		for (const e of f.etiquetas || []) {
			const x = porId.get(e.id);
			if (x) x.carpetas += 1;
			else porId.set(e.id, { ...e, carpetas: 1 });
		}
	}
	return [...porId.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }));
}

/** Organismos presentes en la lista (el filtro solo se ofrece cuando hay más de uno). */
export const organismosDisponibles = (filas: EtapaFila[]): string[] => [...new Set(filas.map((f) => f.organismo))].sort();

const plano = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * Filtra las filas. El nombre se busca sin acentos ni mayúsculas y por palabras sueltas («perez juan» encuentra
 * «Pérez, Juan Carlos»). Por resultado se mira si la carpeta tiene algún expediente así, no solo el resumen.
 */
export function filtrar(filas: EtapaFila[], f: FiltrosEtapa, hoy: Date = new Date()): EtapaFila[] {
	const palabras = plano(f.q).split(/\s+/).filter(Boolean);
	const elegidas = new Set(f.etiquetas);
	let desde = "";
	if (f.movimiento !== "todos") {
		const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - Number(f.movimiento));
		desde = aDia(d);
	}
	const pasan = filas.filter((x) => {
		if (x.archivada && !f.archivadas) return false;
		if (palabras.length) {
			const nombre = plano(x.carpeta || "");
			if (!palabras.every((p) => nombre.includes(p))) return false;
		}
		if (f.resultado === "en_curso" && !x.expedientes.enCurso) return false;
		if (f.resultado === "favorable" && !x.expedientes.favorables) return false;
		if (f.resultado === "desfavorable" && !x.expedientes.desfavorables) return false;
		if (f.seguimiento === "automatico" && !(x.seguimiento && x.seguimiento.estado !== "desvinculado")) return false;
		if (f.seguimiento === "manual" && x.origen === "automatico") return false;
		if (f.seguimiento === "revisar" && x.seguimiento?.estado !== "atencion") return false;
		if (elegidas.size && !(x.etiquetas || []).some((e) => elegidas.has(e.id))) return false;
		if (f.organismo !== "todos" && x.organismo !== f.organismo) return false;
		if (f.recibos === "reajuste" && !x.recibos?.reajuste) return false;
		if (f.recibos === "retroactivo" && !x.recibos?.retroactivo) return false;
		if (f.recibos === "variacion" && !x.recibos?.variacion) return false;
		if (desde && ultimaActividad(x) < desde) return false;
		return true;
	});
	return ordenar(pasan, f.orden, f.desc);
}

/** Hay algo que achica la lista (el orden no cuenta). */
export const hayFiltros = (f: FiltrosEtapa) =>
	Boolean(
		f.q.trim() ||
			f.resultado !== "todos" ||
			f.seguimiento !== "todos" ||
			f.etiquetas.length ||
			f.movimiento !== "todos" ||
			f.recibos !== "todos" ||
			f.organismo !== "todos",
	);

/** Una fila ya en texto, para el PDF y el Excel. */
export interface FilaExportable {
	carpeta: string;
	etiquetas: string;
	organismo: string;
	origen: string;
	seguimiento: string;
	ultimaLectura: string;
	resultado: string;
	expedientes: string;
	beneficios: string;
	recibos: string;
	ultimoMovimiento: string;
}

export function aExportable(f: EtapaFila): FilaExportable {
	return {
		carpeta: (f.carpeta || "Carpeta sin nombre") + (f.archivada ? " (archivada)" : ""),
		etiquetas: (f.etiquetas || []).map((e) => e.nombre).join(", "),
		organismo: ORGANISMO[f.organismo] || f.organismo,
		origen: origenTexto(f),
		seguimiento: seguimientoTexto(f),
		ultimaLectura: fechaCorta(f.seguimiento?.ultimaLectura),
		resultado: RESULTADO[f.resultado],
		expedientes: expedientesTexto(f),
		beneficios: beneficiosTexto(f),
		recibos: recibosTexto(f),
		ultimoMovimiento: fechaCorta(ultimaActividad(f)),
	};
}

/** Números de beneficio de la carpeta; si no hay ninguno con número, la cantidad («1 sin número»). */
export function beneficiosTexto(f: EtapaFila): string {
	const numeros = f.beneficiosNumeros || [];
	const sinNumero = Math.max(0, (f.beneficios || 0) - numeros.length);
	return [...numeros, sinNumero ? `${sinNumero} sin número` : ""].filter(Boolean).join(", ");
}

/** Qué se exportó, en una línea, para el encabezado del PDF. */
export function describirFiltros(f: FiltrosEtapa, etiquetas: EtapaEtiqueta[] = []): string {
	const partes: string[] = [];
	if (f.q.trim()) partes.push(`nombre «${f.q.trim()}»`);
	if (f.resultado !== "todos")
		partes.push(`con expedientes ${RESULTADO[f.resultado].toLowerCase()}${f.resultado === "en_curso" ? "" : "s"}`);
	if (f.seguimiento === "automatico") partes.push("con seguimiento automático");
	if (f.seguimiento === "manual") partes.push("con carga manual");
	if (f.seguimiento === "revisar") partes.push("para revisar");
	if (f.etiquetas.length) {
		const nombres = f.etiquetas.map((id) => etiquetas.find((e) => e.id === id)?.nombre).filter(Boolean);
		if (nombres.length) partes.push(`${nombres.length === 1 ? "etiqueta" : "etiquetas"} ${nombres.map((n) => `«${n}»`).join(" o ")}`);
	}
	if (f.recibos === "reajuste") partes.push("con haber reajustado por sentencia");
	if (f.recibos === "retroactivo") partes.push("con pago de retroactivo de sentencia");
	if (f.recibos === "variacion") partes.push("con cambio del haber fuera de la movilidad");
	if (f.organismo !== "todos") partes.push(`organismo ${ORGANISMO[f.organismo] || f.organismo}`);
	if (f.movimiento !== "todos") partes.push(`con movimiento en los ${MOVIMIENTO[f.movimiento].toLowerCase()}`);
	if (f.archivadas) partes.push("incluye archivadas");
	return partes.length ? `Filtro: ${partes.join(", ")}` : "Todas las carpetas";
}
