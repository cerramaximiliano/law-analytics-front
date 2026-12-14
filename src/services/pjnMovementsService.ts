// Service del viewer de movimientos PJN (Fase 7a).
//
// Wrappea los 2 endpoints de law-analytics-server:
//   GET /api/folders/:folderId/movimientos                 (listado paginado)
//   GET /api/folders/:folderId/movimientos/:movementId/pdf-url  (presigned URL)
//
// Coexiste con getMovementsByFolderId (action Redux) que sigue usando el
// endpoint viejo para la vista clásica del expediente.

import axios from "axios";
import type { PjnMovementsListParams, PjnMovementsListResponse, PjnMovementPdfUrlResponse } from "types/pjnMovement";
import type { PjnCedulasBandejaParams, PjnCedulasBandejaResponse, PjnCedulasResponse } from "types/pjnCedula";

function getBaseUrl(): string {
	// Mismo patrón que judicialMovementsService.ts
	if (process.env.NODE_ENV === "production" && typeof window !== "undefined" && window.location.hostname === "lawanalytics.app") {
		return "https://server.lawanalytics.app";
	}
	return "";
}

function buildQueryString(params?: PjnMovementsListParams): string {
	if (!params) return "";
	const sp = new URLSearchParams();
	if (params.page !== undefined) sp.append("page", String(params.page));
	if (params.limit !== undefined) sp.append("limit", String(params.limit));
	if (params.sort) sp.append("sort", params.sort);
	if (params.search) sp.append("search", params.search);
	if (params.pdfStatus) sp.append("filter[pdfStatus]", params.pdfStatus);
	if (params.hasUrl !== undefined) sp.append("filter[hasUrl]", String(params.hasUrl));
	if (params.dateFrom) sp.append("filter[dateFrom]", params.dateFrom);
	if (params.dateTo) sp.append("filter[dateTo]", params.dateTo);
	if (params.hasLinked) sp.append("filter[hasLinked]", "true");
	if (params.locate) sp.append("locate", params.locate);
	const s = sp.toString();
	return s ? `?${s}` : "";
}

// Lista paginada de movimientos del folder leídos desde pjn-movements.
export async function getPjnMovementsByFolder(folderId: string, params?: PjnMovementsListParams): Promise<PjnMovementsListResponse> {
	const url = `${getBaseUrl()}/api/folders/${folderId}/movimientos${buildQueryString(params)}`;
	const response = await axios.get<PjnMovementsListResponse>(url, {
		withCredentials: true,
	});
	return response.data;
}

// Presigned URL del PDF (5 min). Devuelve null en pdfUrl si no hay PDF disponible
// (en ese caso fallbackUrl puede traer el link original al PJN).
export async function getPjnMovementPdfUrl(folderId: string, movementId: string): Promise<PjnMovementPdfUrlResponse> {
	// movementId tiene formato "{causaId}:{sourceId}" — necesita encoding por los ":"
	const encoded = encodeURIComponent(movementId);
	const url = `${getBaseUrl()}/api/folders/${folderId}/movimientos/${encoded}/pdf-url`;
	try {
		const response = await axios.get<PjnMovementPdfUrlResponse>(url, {
			withCredentials: true,
		});
		return response.data;
	} catch (err: any) {
		// Casos esperados (no errores reales), el body trae fallbackUrl/requiresUpgrade:
		//   404 → PDF no disponible en nuestra plataforma
		//   403 → gate de plan (usuario free): cae al link original de PJN
		if (axios.isAxiosError(err) && (err.response?.status === 404 || err.response?.status === 403) && err.response.data) {
			return err.response.data as PjnMovementPdfUrlResponse;
		}
		throw err;
	}
}

// Marca un movimiento como leído / no leído para el usuario autenticado (per-viewer).
export async function setPjnMovementReadStatus(
	folderId: string,
	movementId: string,
	read: boolean,
): Promise<{ success: boolean; read: boolean }> {
	const encoded = encodeURIComponent(movementId);
	const url = `${getBaseUrl()}/api/folders/${folderId}/movimientos/${encoded}/read-status`;
	const response = await axios.put<{ success: boolean; read: boolean }>(url, { read }, { withCredentials: true });
	return response.data;
}

// Cédulas de la carpeta (movimientos CEDULA + bandeja del portal), 12/11/2026.
export async function getPjnCedulasByFolder(folderId: string): Promise<PjnCedulasResponse> {
	const url = `${getBaseUrl()}/api/folders/${folderId}/cedulas`;
	const response = await axios.get<PjnCedulasResponse>(url, { withCredentials: true });
	return response.data;
}

// Vista global «Notificaciones» (14/11/2026): cédulas de la bandeja de todas las carpetas que ve el usuario.
// En equipo va el header X-Group-Id (TeamContext.getRequestHeaders); el hub aplica la visibilidad.
export async function getPjnCedulasBandeja(
	params: PjnCedulasBandejaParams,
	headers: Record<string, string> = {},
): Promise<PjnCedulasBandejaResponse> {
	const url = `${getBaseUrl()}/api/folders/cedulas/bandeja`;
	// `tribunal` va repetido (?tribunal=A&tribunal=B): así lo lee el hub cualquiera sea su parser de query.
	const query = new URLSearchParams();
	Object.entries(params).forEach(([clave, valor]) => {
		if (valor === undefined || valor === null || valor === "") return;
		if (Array.isArray(valor)) valor.forEach((v) => query.append(clave, String(v)));
		else query.append(clave, String(valor));
	});
	const response = await axios.get<PjnCedulasBandejaResponse>(url, { params: query, headers, withCredentials: true });
	return response.data;
}

// URL firmada del PDF bajado de la bandeja (cédulas sin movimiento), 12/11/2026.
export async function getPjnCedulaPdfUrl(folderId: string, sourceId: number): Promise<PjnMovementPdfUrlResponse> {
	const url = `${getBaseUrl()}/api/folders/${folderId}/cedulas/${sourceId}/pdf-url`;
	try {
		const response = await axios.get<PjnMovementPdfUrlResponse>(url, { withCredentials: true });
		return response.data;
	} catch (err: any) {
		if (err?.response?.data) return err.response.data as PjnMovementPdfUrlResponse;
		throw err;
	}
}

// Historial de la situación del expediente (EN LETRA → EN DESPACHO…), 13/11/2026. El portal cambia la situación sin
// publicar una actuación; pjn-mis-causas registra cada cambio.
export interface SituacionCambio {
	situacion: string;
	anterior: string | null;
	desde: string | null;
	fuente: string | null;
}
export async function getSituacionesByFolder(folderId: string): Promise<{ success: boolean; count: number; data: SituacionCambio[] }> {
	const url = `${getBaseUrl()}/api/folders/${folderId}/situaciones`;
	const response = await axios.get<{ success: boolean; count: number; data: SituacionCambio[] }>(url, { withCredentials: true });
	return response.data;
}
