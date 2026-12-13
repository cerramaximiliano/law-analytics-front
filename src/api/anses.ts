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

/** Lo leído de Mi ANSES para la carpeta, o null si la carpeta no tiene Mi ANSES asociado. */
export async function getAnsesCarpeta(folderId: string): Promise<AnsesCarpeta | null> {
	const res = await axios.get(`${API}/api/previsional/anses/folder/${folderId}`);
	return res.data?.data || null;
}

/** Enlace temporal (5 minutos) a un archivo digital del expediente. */
export async function getAnsesArchivoUrl(folderId: string, idPortal: string): Promise<string> {
	const res = await axios.get(`${API}/api/previsional/anses/folder/${folderId}/archivos/${encodeURIComponent(idPortal)}`);
	return res.data.url;
}
