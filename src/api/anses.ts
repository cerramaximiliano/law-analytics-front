import axios from "axios";

// Mi ANSES en la carpeta: lo que leyó el worker con la Clave de la Seguridad Social del cliente
// (expedientes administrativos, historia laboral, prestaciones). Solo lectura.

const API = import.meta.env.VITE_BASE_URL;

export interface AnsesArchivo {
	nombre: string;
	idPortal: string;
	disponible: boolean;
	bytes: number | null;
}

export interface AnsesExpediente {
	numero: string | null;
	solapa: "encurso" | "cerrados" | null;
	tramite: string | null;
	estadoTexto: string | null;
	oficina: string | null;
	fechaAlta: string | null;
	fechaEstado: string | null;
	fechaResolucion: string | null;
	favorable: boolean | null;
	archivos: AnsesArchivo[];
}

export interface AnsesCarpeta {
	estado: {
		etiqueta: string;
		cuilMasked: string;
		enabled: boolean;
		syncStatus: "idle" | "syncing" | "completed" | "error";
		statusReason: string | null;
		seguimientoAuto: boolean;
		frecuenciaDias: 7 | 15;
		lastSync: string | null;
		proxima: { tipo?: "alta" | "reconsulta" | "seguimiento"; cuando?: string; motivo?: string };
	};
	leidoEl: string | null;
	expedientes: AnsesExpediente[];
	historiaLaboral: {
		periodos: { razonSocial: string | null; cuit: string | null; desde: string | null; hasta: string | null }[];
		total: { anios: number; meses: number } | null;
		leidaEl: string | null;
	} | null;
	prestaciones: { nroBenef: string | null; tipo: string | null }[];
	novedades: { tipo: string; numero: string | null; antes: string | null; despues: string | null; detectadaEl: string | null }[];
}

/**
 * Pack Previsional del dueño de la carpeta (adicional `previsional_pack`): habilita vincular Mi ANSES,
 * con un cupo de clientes. `enVenta` dice si se ofrece a quien no lo tiene.
 */
export interface AnsesPack {
	activo: boolean;
	maxClientes: number;
	usados: number;
	disponibles: number;
	clientesPorBloque: number;
	enVenta: boolean;
}

export interface AnsesDeLaCarpeta {
	/** null si la carpeta no tiene Mi ANSES vinculado. */
	data: AnsesCarpeta | null;
	pack: AnsesPack | null;
}

/** Lo leído de Mi ANSES para la carpeta y el pack del dueño. */
export async function getAnsesCarpeta(folderId: string): Promise<AnsesDeLaCarpeta> {
	const res = await axios.get(`${API}/api/previsional/anses/folder/${folderId}`);
	return { data: res.data?.data || null, pack: res.data?.pack || null };
}

export interface AnsesAlta {
	cuil: string;
	clave: string;
	etiqueta?: string;
	frecuenciaDias: 7 | 15;
	consentimiento: boolean;
}

/** Vincula Mi ANSES a la carpeta. Exige el Pack Previsional y cupo libre. */
export async function vincularAnses(folderId: string, alta: AnsesAlta): Promise<AnsesCarpeta> {
	const res = await axios.post(`${API}/api/previsional/anses/folder/${folderId}`, alta);
	return res.data.data;
}

/** Pausa o reanuda el seguimiento, o cambia la frecuencia. */
export async function actualizarAnses(folderId: string, cambios: { enabled?: boolean; frecuenciaDias?: 7 | 15 }): Promise<AnsesCarpeta> {
	const res = await axios.patch(`${API}/api/previsional/anses/folder/${folderId}`, cambios);
	return res.data.data;
}

/** Reemplaza la clave (por ejemplo, después de que ANSES la rechazó). */
export async function actualizarClaveAnses(folderId: string, clave: string): Promise<AnsesCarpeta> {
	const res = await axios.put(`${API}/api/previsional/anses/folder/${folderId}/clave`, { clave });
	return res.data.data;
}

/** Pide una lectura completa (expedientes, archivos, historia laboral). Tiene un tope por carpeta. */
export async function pedirLecturaAnses(folderId: string): Promise<AnsesCarpeta> {
	const res = await axios.post(`${API}/api/previsional/anses/folder/${folderId}/reconsulta`);
	return res.data.data;
}

/** Enlace temporal (5 minutos) a un archivo digital del expediente. */
export async function getAnsesArchivoUrl(folderId: string, idPortal: string): Promise<string> {
	const res = await axios.get(`${API}/api/previsional/anses/folder/${folderId}/archivos/${encodeURIComponent(idPortal)}`);
	return res.data.url;
}
