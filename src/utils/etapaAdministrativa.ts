// Etapa administrativa (29/12/2026): textos, filtros y filas de exportación de la lista de carpetas con trámites ante
// un organismo. Puro, sin React: lo usan la página, el Excel y el PDF.
import type { EtapaFila, EtapaResultado } from "api/anses";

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
};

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

export type FiltroResultado = "todos" | "en_curso" | "favorable" | "desfavorable";
export type FiltroSeguimiento = "todos" | "automatico" | "manual" | "revisar";

export interface FiltrosEtapa {
	q: string;
	resultado: FiltroResultado;
	seguimiento: FiltroSeguimiento;
	archivadas: boolean;
}

export const FILTROS_INICIALES: FiltrosEtapa = { q: "", resultado: "todos", seguimiento: "todos", archivadas: false };

const plano = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * Filtra las filas. El nombre se busca sin acentos ni mayúsculas y por palabras sueltas («perez juan» encuentra
 * «Pérez, Juan Carlos»). Por resultado se mira si la carpeta tiene algún expediente así, no solo el resumen.
 */
export function filtrar(filas: EtapaFila[], f: FiltrosEtapa): EtapaFila[] {
	const palabras = plano(f.q).split(/\s+/).filter(Boolean);
	return filas.filter((x) => {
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
		return true;
	});
}

export const hayFiltros = (f: FiltrosEtapa) => Boolean(f.q.trim() || f.resultado !== "todos" || f.seguimiento !== "todos");

/** Una fila ya en texto, para el PDF y el Excel. */
export interface FilaExportable {
	carpeta: string;
	organismo: string;
	origen: string;
	seguimiento: string;
	ultimaLectura: string;
	resultado: string;
	expedientes: string;
	beneficios: number;
	ultimoMovimiento: string;
}

export function aExportable(f: EtapaFila): FilaExportable {
	return {
		carpeta: (f.carpeta || "Carpeta sin nombre") + (f.archivada ? " (archivada)" : ""),
		organismo: ORGANISMO[f.organismo] || f.organismo,
		origen: origenTexto(f),
		seguimiento: seguimientoTexto(f),
		ultimaLectura: fechaCorta(f.seguimiento?.ultimaLectura),
		resultado: RESULTADO[f.resultado],
		expedientes: expedientesTexto(f),
		beneficios: f.beneficios,
		ultimoMovimiento: fechaCorta(f.ultimoMovimiento),
	};
}

/** Qué se exportó, en una línea, para el encabezado del PDF. */
export function describirFiltros(f: FiltrosEtapa): string {
	const partes: string[] = [];
	if (f.q.trim()) partes.push(`nombre «${f.q.trim()}»`);
	if (f.resultado !== "todos")
		partes.push(`con expedientes ${RESULTADO[f.resultado].toLowerCase()}${f.resultado === "en_curso" ? "" : "s"}`);
	if (f.seguimiento === "automatico") partes.push("con seguimiento automático");
	if (f.seguimiento === "manual") partes.push("con carga manual");
	if (f.seguimiento === "revisar") partes.push("para revisar");
	if (f.archivadas) partes.push("incluye archivadas");
	return partes.length ? `Filtro: ${partes.join(", ")}` : "Todas las carpetas";
}
