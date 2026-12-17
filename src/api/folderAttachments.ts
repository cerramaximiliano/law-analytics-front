import axios from "axios";

// Adjuntos de las anotaciones del seguimiento y Recursos → Documentación (9/12/2026, pedido de Estudio FS Abogados).
// El hub valida tipo (PDF, JPG, PNG por la firma del archivo), 10 MB por archivo y el almacenamiento del plan.

const API = import.meta.env.VITE_BASE_URL;

export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
export const ATTACHMENT_ACCEPT = "application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png";
const TIPOS = ["application/pdf", "image/jpeg", "image/png"];

export interface NoteAttachment {
	_id: string;
	fileName: string;
	contentType: string;
	size: number;
	uploadedAt?: string;
	uploadedBy?: string | null;
}

export interface DocumentacionItem extends NoteAttachment {
	uploadedByName?: string;
	/** null cuando el documento no cuelga de una anotación (p. ej. un trámite de ANSES cargado a mano). */
	noteId: string | null;
	noteText: string;
	noteDate: string;
	tipoId?: string | null;
	origen?: "anses";
	tramiteId?: string;
}

/** Control previo en el navegador (el hub vuelve a validar). Devuelve el motivo o null. */
export function attachmentProblem(file: File): string | null {
	const ext = file.name.toLowerCase().split(".").pop() || "";
	if (!TIPOS.includes(file.type) && !["pdf", "jpg", "jpeg", "png"].includes(ext)) return `«${file.name}»: subí un PDF, JPG o PNG`;
	if (file.size > ATTACHMENT_MAX_BYTES) return `«${file.name}» supera los 10 MB`;
	if (file.size === 0) return `«${file.name}» está vacío`;
	return null;
}

export function formatBytes(n: number): string {
	if (n < 1024) return `${n} B`;
	if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
	return `${(n / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

function errorMessage(err: unknown, fallback: string): string {
	if (axios.isAxiosError(err)) return (err.response?.data as any)?.message || fallback;
	return fallback;
}

export async function uploadNoteAttachment(
	folderId: string,
	noteId: string,
	file: File,
	headers?: Record<string, string>,
): Promise<{ success: true; attachment: NoteAttachment } | { success: false; error: string; code?: string }> {
	const form = new FormData();
	form.append("file", file);
	try {
		const res = await axios.post(`${API}/api/folders/${folderId}/notes/${noteId}/attachments`, form, { headers, withCredentials: true });
		return { success: true, attachment: res.data.attachment };
	} catch (err) {
		const code = axios.isAxiosError(err) ? (err.response?.data as any)?.code : undefined;
		return { success: false, error: errorMessage(err, `No pudimos subir «${file.name}»`), code };
	}
}

export async function deleteNoteAttachment(folderId: string, noteId: string, attachmentId: string, headers?: Record<string, string>) {
	try {
		await axios.delete(`${API}/api/folders/${folderId}/notes/${noteId}/attachments/${attachmentId}`, { headers, withCredentials: true });
		return { success: true as const };
	} catch (err) {
		return { success: false as const, error: errorMessage(err, "No pudimos borrar el archivo") };
	}
}

/** Fija o desfija una anotación: las fijadas quedan arriba en Seguimiento, para todo el equipo. */
export async function setNoteFijada(folderId: string, noteId: string, fijada: boolean, headers?: Record<string, string>) {
	try {
		await axios.put(`${API}/api/folders/${folderId}/notes/${noteId}/fijar`, { fijada }, { headers, withCredentials: true });
		return { success: true as const };
	} catch (err) {
		return {
			success: false as const,
			error: errorMessage(err, fijada ? "No pudimos fijar la anotación" : "No pudimos desfijar la anotación"),
		};
	}
}

/** Ruta relativa del archivo servido por el hub: el visor de PDF de la app la carga con la sesión (la URL firmada
 *  de S3 no le sirve porque antes hace HEAD). */
export const attachmentFilePath = (folderId: string, attachmentId: string) => `/api/folders/${folderId}/attachments/${attachmentId}/file`;

/** URL para mostrar un adjunto: los PDF por el hub; las imágenes con la URL firmada (un <img> la carga sin más). */
export async function getAttachmentViewUrl(folderId: string, a: NoteAttachment, headers?: Record<string, string>): Promise<string> {
	if (a.contentType === "application/pdf") return attachmentFilePath(folderId, a._id);
	return getAttachmentUrl(folderId, a._id, false, headers);
}

export async function getAttachmentUrl(
	folderId: string,
	attachmentId: string,
	download = false,
	headers?: Record<string, string>,
): Promise<string> {
	const res = await axios.get(`${API}/api/folders/${folderId}/attachments/${attachmentId}/url`, {
		params: download ? { download: 1 } : undefined,
		headers,
		withCredentials: true,
	});
	return res.data.url;
}

export async function listDocumentacion(folderId: string, headers?: Record<string, string>) {
	const res = await axios.get(`${API}/api/folders/${folderId}/documentacion`, { headers, withCredentials: true });
	return res.data as { items: DocumentacionItem[]; total: number; totalBytes: number };
}
