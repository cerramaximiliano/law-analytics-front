// Datos del caso de una carpeta (17/12/2026, pedido de Estudio FS Abogados): tipo de proceso, referente, ley aplicable,
// DNI y CUIL. Se cargan en Etapa previa → «ANSES carga manual» y filtran el listado de Mis Carpetas.
import { claveFiltro, type CampoFiltro } from "utils/filtrosPorCampo";

export interface DatosCaso {
	proceso?: string;
	referente?: string;
	ley?: string;
	dni?: string;
	cuil?: string;
}

/** Sugerencias de la ley aplicable (se puede escribir otra). */
export const LEYES_PREVISIONALES = [
	"Ley 24.241 (SIPA)",
	"Ley 18.037 (dependientes, régimen anterior)",
	"Ley 18.038 (autónomos, régimen anterior)",
	"Ley 26.425 (régimen previsional público único)",
	"Ley 27.260 (Reparación Histórica)",
	"Ley 24.476 (moratoria)",
	"Ley 25.994 (moratoria)",
	"Ley 26.970 (moratoria)",
	"Ley 27.705 (plan de pago de deuda previsional)",
	"Ley 24.018 (magistrados y funcionarios)",
	"Ley 22.929 (investigadores científicos)",
	"Ley 24.016 (docentes)",
	"Ley 26.508 (docentes universitarios)",
	"Ley 22.431 (discapacidad)",
	"Ley 20.475 (discapacidad)",
	"Ley 24.463 (solidaridad previsional)",
	"Ley 26.417 (movilidad)",
	"Ley 27.426 (movilidad)",
	"Ley 27.609 (movilidad)",
	"DNU 274/2024 (movilidad)",
];

/** Sugerencias del tipo de proceso (se puede escribir otro). */
export const PROCESOS_PREVISIONALES = [
	"Reajuste de haberes",
	"Jubilación ordinaria",
	"Jubilación por invalidez",
	"Retiro por invalidez",
	"Pensión por fallecimiento",
	"Pensión no contributiva",
	"PUAM",
	"Reconocimiento de servicios",
	"Reparación Histórica",
	"Amparo por mora",
	"Ejecución de sentencia",
];

/** «Ley 24.241 (SIPA)», «ley 24241» y «24.241» son la misma opción del filtro. */
export const claveLey = (clave: string): string => {
	if (/\b(dnu|decreto)\b/.test(clave)) {
		const d = clave.match(/(\d+)\s*\/\s*(\d{2,4})/);
		return d ? `decreto ${d[1]}/${d[2]}` : clave;
	}
	const m = clave.match(/\b(\d{1,2})\.?(\d{3})\b/);
	return m ? `ley ${m[1]}${m[2]}` : clave;
};

/** La ley como figura en el listado si es una de las sugeridas («ley 24241» → «Ley 24.241 (SIPA)»); si no, tal cual. */
export const leyCanonica = (v?: string): string => {
	const t = String(v || "").trim();
	if (!t) return "";
	const k = claveLey(claveFiltro(t));
	return LEYES_PREVISIONALES.find((l) => claveLey(claveFiltro(l)) === k) || t;
};

/** 20123456786 → 20-12345678-6. Lo que no tenga 11 números queda como está. */
export const formatoCuil = (v?: string): string => {
	const d = String(v || "").replace(/\D/g, "");
	return d.length === 11 ? `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}` : String(v || "");
};

export type ConCaso = { datosCaso?: DatosCaso | null };

/** Campos de los datos del caso que filtran Mis Carpetas. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const CAMPOS_FILTRO_CASO: CampoFiltro<any>[] = [
	{ id: "proceso", label: "Tipo de proceso", valores: (f) => [f.datosCaso?.proceso || ""], orden: PROCESOS_PREVISIONALES },
	{ id: "ley", label: "Ley aplicable", valores: (f) => [leyCanonica(f.datosCaso?.ley)], equivalencia: claveLey },
	{ id: "referente", label: "Referente", valores: (f) => [f.datosCaso?.referente || ""] },
];

const FUERO_PREVISIONAL = /seguridad social|^css\b/i;
const MATERIA_PREVISIONAL = /reajust|jubil|pensi[oó]n|previsional|movilidad|anses|retiro por invalidez|puam/i;

/**
 * La cuenta trabaja previsional: alguna carpeta es del fuero Seguridad Social, tiene materia previsional o ya tiene datos
 * del caso. Solo entonces Mis Carpetas muestra los filtros de datos del caso (siempre, aunque todavía no den resultados).
 */
export const esCuentaPrevisional = (folders: (ConCaso & { folderFuero?: string | null; materia?: string | null })[]): boolean =>
	folders.some(
		(f) => Boolean(f.datosCaso) || FUERO_PREVISIONAL.test(String(f.folderFuero || "")) || MATERIA_PREVISIONAL.test(String(f.materia || "")),
	);

/** Materia previsional (reajuste, jubilación, pensión, ANSES…): con esto el alta manual ofrece el paso previsional. */
export const esMateriaPrevisional = (materia?: string | null): boolean => MATERIA_PREVISIONAL.test(String(materia || ""));

// ── Datos previsionales en el alta de una carpeta (17/12/2026) ────────────────────────────────────────────────
// Lo que el paso «Etapa previa» de Nueva carpeta manda al hub en `previsional`. El hub lo guarda en los mismos
// lugares que la carga posterior: datos del caso y «ANSES carga manual» (expediente y beneficio).

export interface AltaPrevisional {
	caso?: Partial<Record<"proceso" | "ley" | "referente" | "dni" | "cuil", string>>;
	expediente?: Partial<Record<"numero" | "tramite" | "estadoTexto" | "fechaAlta", string>>;
	beneficio?: Partial<Record<"nroBenef" | "tipo", string>>;
}

const soloConTexto = <T extends Record<string, string | undefined>>(o?: T): Partial<T> | null => {
	if (!o) return null;
	const out: Record<string, string> = {};
	for (const [k, v] of Object.entries(o)) {
		const t = String(v ?? "").trim();
		if (t) out[k] = t;
	}
	return Object.keys(out).length ? (out as Partial<T>) : null;
};

/** El bloque a mandar, sin campos vacíos; null si no se cargó nada. */
export const payloadAltaPrevisional = (p?: AltaPrevisional | null): AltaPrevisional | null => {
	const caso = soloConTexto(p?.caso);
	const expediente = soloConTexto(p?.expediente);
	const beneficio = soloConTexto(p?.beneficio);
	if (caso?.cuil) caso.cuil = caso.cuil.replace(/\D/g, "");
	if (caso?.dni) caso.dni = caso.dni.replace(/\D/g, "");
	if (!caso && !expediente && !beneficio) return null;
	return { ...(caso && { caso }), ...(expediente && { expediente }), ...(beneficio && { beneficio }) };
};

/** Dígito verificador del CUIL (módulo 11), igual que el hub. */
export const cuilValido = (cuil: string): boolean => {
	const c = String(cuil || "").replace(/\D/g, "");
	if (c.length !== 11) return false;
	const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
	const suma = pesos.reduce((acc, p, i) => acc + p * Number(c[i]), 0);
	let dv = 11 - (suma % 11);
	if (dv === 11) dv = 0;
	if (dv === 10) return false;
	return dv === Number(c[10]);
};

/** Los mismos controles que hace el hub, para avisar en el paso y no perder el alta. Devuelve el campo y el texto. */
export const errorAltaPrevisional = (p?: AltaPrevisional | null): { campo: string; mensaje: string } | null => {
	const b = payloadAltaPrevisional(p);
	if (!b) return null;
	const cuil = b.caso?.cuil || "";
	const dni = (b.caso?.dni || "").replace(/^0+/, "");
	if (cuil && !cuilValido(cuil)) return { campo: "previsional.caso.cuil", mensaje: "El CUIL no es válido: revisá los 11 números" };
	if (dni && (dni.length < 6 || dni.length > 8))
		return { campo: "previsional.caso.dni", mensaje: "El DNI tiene que tener entre 6 y 8 números" };
	if (cuil && dni && /^(20|23|24|27)/.test(cuil) && Number(cuil.slice(2, 10)) !== Number(dni))
		return { campo: "previsional.caso.dni", mensaje: "El DNI no coincide con el del CUIL" };
	if (b.expediente && !b.expediente.numero && !b.expediente.tramite) {
		return { campo: "previsional.expediente.numero", mensaje: "Cargá al menos el número de expediente o el tipo de trámite" };
	}
	if (b.beneficio && !b.beneficio.nroBenef && !b.beneficio.tipo) {
		return { campo: "previsional.beneficio.nroBenef", mensaje: "Cargá al menos el número de beneficio o el tipo" };
	}
	return null;
};

// ── Datos básicos del alta manual (22/12/2026) ────────────────────────────────────────────────────────────────
// En «Nueva carpeta» solo la carátula es obligatoria. Lo que queda vacío se guarda con los mismos valores que
// usan las carpetas sincronizadas: estado «Nueva», parte y materia «Sin definir».
export const BASICOS_POR_DEFECTO = { status: "Nueva", orderStatus: "Sin definir", materia: "Sin definir" } as const;

export const completarBasicosDeCarpeta = <T extends Record<string, any>>(values: T): T => {
	const out: Record<string, any> = { ...values };
	for (const [campo, valor] of Object.entries(BASICOS_POR_DEFECTO)) {
		if (typeof out[campo] !== "string" || !out[campo].trim()) out[campo] = valor;
	}
	return out as T;
};
