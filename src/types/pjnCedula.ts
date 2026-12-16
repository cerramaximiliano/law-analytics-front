// Notificaciones de la bandeja del PJN de una carpeta (12/11/2026): GET /api/folders/:folderId/cedulas.
// Fuente única: pjn-notifications (bandeja RECIBIDAS de notif.pjn.gov.ar, sincronizada por credencial).

import type { PjnMovement } from "types/pjnMovement";

export interface PjnCedula {
	/** "bandeja:{sourceId}" */
	id: string;
	sourceId: number;
	/** ISO exacto: fecha y hora de la notificación en el portal. */
	fecha: string | null;
	numeroCedula: string | null;
	oficina: string | null;
	autor: string | null;
	destinatarios: string[];
	expediente: { numero: number | null; anio: number | null; numeracion: string | null; caratula: string | null };
	/** vinculada | sin_movimiento | sin_causa | fuero_desconocido | datos_incompletos */
	vinculo: string | null;
	/** Movimiento CEDULA del espejo ya vinculado ("{causaId}:{sourceId}"), si lo hay. */
	movementId: string | null;
	movimientoTipo: string | null;
	/** El movimiento vinculado con el shape del viewer, para abrir la cédula en PjnPdfViewer. */
	movimiento: PjnMovement | null;
	hasPdf: boolean;
	/** PDF bajado de la bandeja por pjn-mis-causas (para las cédulas sin movimiento). */
	pdf: { status: "downloaded" | "pending" | "failed" | "not_available"; bytes: number | null };
	/** YYYY-MM-DD calculado por plazos automáticos, si existe. */
	vencimiento: string | null;
	plazoEstado: string | null;
}

export interface PjnCedulasResponse {
	success: boolean;
	count: number;
	data: PjnCedula[];
	message?: string;
}

// Vista global «Notificaciones» (14/11/2026): GET /api/folders/cedulas/bandeja. Cada fila trae su carpeta.
export interface PjnCedulaGlobal extends PjnCedula {
	folder: { _id: string; folderName: string; numero: string | null };
}

export interface PjnCedulasBandejaParams {
	q?: string;
	/** YYYY-MM-DD (hora argentina). */
	from?: string;
	to?: string;
	/** Instancias elegidas: juzgado (1ª), sala (cámara) , corte, otro; vacío = todas. */
	instancia?: PjnCedulaTribunal["tipo"][];
	/** Juzgados, salas o Corte elegidos (nombres de `tribunales`); vacío = todos. */
	tribunal?: string[];
	page?: number;
	limit?: number;
}

/** Tribunal de la oficina que notificó, sin la secretaría o vocalía (14/12/2026). */
export interface PjnCedulaTribunal {
	nombre: string;
	tipo: "juzgado" | "sala" | "corte" | "otro";
	count: number;
}

export interface PjnCedulasBandejaResponse {
	success: boolean;
	total: number;
	page: number;
	limit: number;
	/** Carpetas PJN activas en el alcance (equipo + visibilidad, o propias). */
	carpetas: number;
	enEquipo: boolean;
	/** Cuentas de Mis Causas activas entre los usuarios del alcance; 0 = nada se sincroniza, hay que vincular. */
	credencialesActivas: number;
	/** Cédulas por instancia sobre la búsqueda y las fechas (sin los filtros de instancia ni de tribunal). */
	instancias?: { tipo: PjnCedulaTribunal["tipo"]; count: number }[];
	/** Opciones del filtro por juzgado, sala o Corte, contadas sobre la búsqueda y las fechas (sin ese filtro). */
	tribunales?: PjnCedulaTribunal[];
	data: PjnCedulaGlobal[];
	message?: string;
}
