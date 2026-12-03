import dayjs, { Dayjs } from "dayjs";

// Controles del estudio sobre el listado (6/11/2026, pedido de Estudio FS Abogados): situación
// procesal del expediente PJN (la trae el hub desde la causa: EN LETRA, EN DESPACHO, GIRO…) y
// carpetas sin movimiento hace más de N días.

/** «EN LETRA» → «En letra»; vacío → «Sin dato». */
export const situacionLabel = (raw: string | undefined | null): string => {
	const s = String(raw || "")
		.trim()
		.replace(/\s+/g, " ");
	if (!s) return "Sin dato";
	const lower = s.toLocaleLowerCase("es");
	return lower.charAt(0).toLocaleUpperCase("es") + lower.slice(1);
};

/** Valor normalizado para comparar y agrupar: mayúsculas, sin espacios dobles; '' si no hay. */
export const situacionKey = (raw: string | undefined | null): string =>
	String(raw || "")
		.trim()
		.replace(/\s+/g, " ")
		.toUpperCase();

export interface SituacionOption {
	value: string;
	label: string;
	count: number;
}

/** Opciones del filtro «Situación» con conteo; «Sin dato» al final. */
export const situacionOptions = (folders: any[]): SituacionOption[] => {
	const map = new Map<string, number>();
	folders.forEach((f) => {
		const k = situacionKey(f?.situacion);
		map.set(k, (map.get(k) || 0) + 1);
	});
	return Array.from(map.entries())
		.map(([value, count]) => ({ value, label: situacionLabel(value), count }))
		.sort((a, b) => (a.value === "" ? 1 : b.value === "" ? -1 : b.count - a.count || a.label.localeCompare(b.label, "es")));
};

/** Días de inactividad que ofrece el filtro «Sin movimiento hace más de…». */
export const INACTIVIDAD_FILTROS = {
	inactive30: { days: 30, label: "Sin movimiento hace más de 1 mes" },
	inactive90: { days: 90, label: "Sin movimiento hace más de 3 meses" },
	inactive180: { days: 180, label: "Sin movimiento hace más de 6 meses" },
	inactive365: { days: 365, label: "Sin movimiento hace más de 1 año" },
} as const;
export type InactividadFiltro = keyof typeof INACTIVIDAD_FILTROS;

export const isInactividadFiltro = (v: string | null | undefined): v is InactividadFiltro =>
	Object.prototype.hasOwnProperty.call(INACTIVIDAD_FILTROS, v || "");

/**
 * Días entre el último movimiento y hoy, contando por día calendario. El hub guarda la fecha del
 * movimiento a medianoche UTC: se toma el día UTC, no el local (en Argentina «6/11 00:00 UTC» es
 * el 5/11 a las 21:00 y el filtro «Hoy» no mostraba nada, 6/11/2026). null sin fecha válida.
 */
export const diasDesdeUltimoMovimiento = (folder: any, hoy: Dayjs = dayjs()): number | null => {
	if (!folder?.lastMovementDate) return null;
	const last = new Date(folder.lastMovementDate);
	if (Number.isNaN(last.getTime())) return null;
	const dia = last.toISOString().slice(0, 10);
	return dayjs(hoy.format("YYYY-MM-DD")).diff(dayjs(dia), "day");
};

/**
 * Carpeta con último movimiento conocido y anterior a `today - days`. Sin fecha de movimiento no
 * cuenta: eso ya lo cubre «Sin movimientos».
 */
export const sinMovimientoHace = (folder: any, days: number, today: Dayjs = dayjs().startOf("day")): boolean => {
	const dias = diasDesdeUltimoMovimiento(folder, today);
	return dias !== null && dias > days;
};

/** Fecha «YYYY-MM-DD» válida (la que entrega un `<input type="date">`). */
export const isIsoDay = (s: string | null | undefined): s is string => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));

export interface PeriodoMovimientos {
	desde: string;
	hasta: string;
}

/**
 * Último movimiento dentro del período (ambos extremos inclusive, por día). Un extremo vacío
 * no limita; con los dos vacíos no filtra. Sin fecha de movimiento no entra.
 */
export const enPeriodo = (folder: any, periodo: PeriodoMovimientos | null | undefined): boolean => {
	const desde = isIsoDay(periodo?.desde) ? periodo!.desde : "";
	const hasta = isIsoDay(periodo?.hasta) ? periodo!.hasta : "";
	if (!desde && !hasta) return true;
	if (!folder?.lastMovementDate) return false;
	const last = new Date(folder.lastMovementDate);
	if (Number.isNaN(last.getTime())) return false;
	// El hub guarda la fecha del movimiento a medianoche UTC: se compara el día UTC, no el local,
	// para que el 1/9 no caiga en el 31/8 por la zona horaria.
	const dia = last.toISOString().slice(0, 10);
	if (desde && dia < desde) return false;
	if (hasta && dia > hasta) return false;
	return true;
};

/**
 * Vista de la carpeta con el cambio de situación contado como novedad (13/11/2026, preferencia
 * `uiPreferences.situacionComoNovedad`): como el «Últ. Act.» del PJN, que se mueve cuando el expediente pasa a despacho
 * aunque no haya una actuación. Si `situacionDesde` es posterior al último movimiento, `lastMovementDate` pasa a ser el
 * día del cambio (medianoche UTC del día en Argentina, igual que guarda el hub las fechas de movimiento) y la carpeta
 * queda marcada con `novedadSituacion`; el último movimiento real queda en `lastMovementDateReal`.
 */
export const conSituacionComoNovedad = <T extends Record<string, any>>(folder: T): T => {
	const sit = folder?.situacionDesde ? new Date(folder.situacionDesde) : null;
	if (!sit || Number.isNaN(sit.getTime())) return folder;
	const diaSit = sit.toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
	const mov = folder.lastMovementDate ? new Date(folder.lastMovementDate) : null;
	const diaMov = mov && !Number.isNaN(mov.getTime()) ? mov.toISOString().slice(0, 10) : "";
	if (diaSit <= diaMov) return folder;
	return {
		...folder,
		lastMovementDate: `${diaSit}T00:00:00.000Z`,
		lastMovementDateReal: folder.lastMovementDate ?? null,
		// La hora de detección es la del movimiento, no la del cambio de situación: no desempata ese día.
		lastMovementSeenAt: null,
		novedadSituacion: true,
	};
};

const ms = (v: unknown): number | null => {
	if (!v) return null;
	const t = new Date(v as any).getTime();
	return Number.isNaN(t) ? null : t;
};

/**
 * Orden de la columna «Último movimiento» (3/12/2026, pedido de Silvia). El PJN da el movimiento solo con día, así que
 * las carpetas movidas el mismo día empataban y quedaban en orden alfabético: si una tenía un segundo movimiento en el
 * día no subía. Dentro del mismo día manda la hora en que detectamos el movimiento (`lastMovementSeenAt`); sin ese dato,
 * al final del día. Sin fecha, por debajo de todas. Ascendente (react-table invierte para el descendente).
 */
export const compararUltimoMovimiento = (a: Record<string, any> | undefined, b: Record<string, any> | undefined): number => {
	const fa = ms(a?.lastMovementDate);
	const fb = ms(b?.lastMovementDate);
	if (fa !== fb) {
		if (fa === null) return -1;
		if (fb === null) return 1;
		return fa - fb;
	}
	const sa = ms(a?.lastMovementSeenAt);
	const sb = ms(b?.lastMovementSeenAt);
	if (sa === sb) return 0;
	if (sa === null) return -1;
	if (sb === null) return 1;
	return sa - sb;
};
