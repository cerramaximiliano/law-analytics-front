/**
 * «Visto» de la lista de carpetas (10/12/2026, pedido de Silvia): al recorrer las carpetas con
 * movimientos recientes hay que distinguir las que ya se abrieron de las que faltan.
 * Una carpeta figura como vista si se abrió después de su último movimiento, no le quedan
 * movimientos sin ver y ese movimiento es reciente (misma ventana de 7 días que usa el hub para
 * el «N sin ver»; más atrás la marca sería ruido en toda la lista).
 */
export const VENTANA_VISTO_MS = 7 * 24 * 60 * 60 * 1000;

type CarpetaVisto = {
	lastViewedAt?: string | Date | null;
	lastMovementDate?: string | Date | null;
	unseenCount?: number;
	unseenOcultos?: number;
};

const ms = (v?: string | Date | null): number | null => {
	if (!v) return null;
	const t = new Date(v).getTime();
	return Number.isFinite(t) ? t : null;
};

export const tieneSinVer = (f?: CarpetaVisto | null): boolean => (f?.unseenCount || 0) > 0 || (f?.unseenOcultos || 0) > 0;

/** Fecha en que se abrió la carpeta, si corresponde mostrarla como vista; si no, null. */
export function vistoDesde(f?: CarpetaVisto | null, now: number = Date.now()): Date | null {
	if (!f || tieneSinVer(f)) return null;
	const visto = ms(f.lastViewedAt);
	const mov = ms(f.lastMovementDate);
	if (visto === null || mov === null) return null;
	if (mov < now - VENTANA_VISTO_MS) return null;
	return visto >= mov ? new Date(visto) : null;
}
