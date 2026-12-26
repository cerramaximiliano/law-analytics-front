/**
 * API de la credencial de SISFE (Poder Judicial de Santa Fe) — etapa 1 (26/12/2026).
 *
 * Por ahora solo se guarda (cifrada en el hub): no se valida contra el portal ni hay sincronización.
 * El hub la expone únicamente a las cuentas habilitadas (`access`); para el resto la vista no existe.
 */

import axios, { AxiosError } from "axios";
import { teamHeaders } from "api/teamHeaders";

const BASE_URL = import.meta.env.VITE_BASE_URL;

export interface SantaFeCatalogItem {
	id: number;
	nombre: string;
}

export interface SantaFeCredentialData {
	id: string;
	/** Usuario del portal; la clave nunca viaja. */
	username: string | null;
	idCircunscripcion: number;
	circunscripcion: string | null;
	idColegio: number;
	colegio: string | null;
	enabled: boolean;
	verified: boolean;
	/** `stored`: guardada, a la espera de que la integración se active. */
	status: "stored";
	createdAt: string;
	updatedAt: string;
}

export interface SantaFeStatusData {
	/** false → la cuenta no tiene la integración habilitada: no mostrar nada. */
	access: boolean;
	hasCredentials: boolean;
	credential: SantaFeCredentialData | null;
	circunscripciones?: SantaFeCatalogItem[];
	colegios?: SantaFeCatalogItem[];
}

export interface SantaFeResponse {
	success: boolean;
	message?: string;
	code?: string;
	data?: SantaFeStatusData;
	error?: string;
}

export interface SaveSantaFeBody {
	username: string;
	password: string;
	idCircunscripcion: number;
	idColegio: number;
}

const NETWORK_ERROR = "No se pudo conectar con el servidor. Verificá tu conexión e intentá de nuevo.";

const fail = (error: unknown, fallback: string): SantaFeResponse => {
	const e = error as AxiosError<any>;
	if (!e.response) return { success: false, error: NETWORK_ERROR };
	if (e.response.status === 401) return { success: false, error: "Sesión expirada. Iniciá sesión de nuevo." };
	return { success: false, code: e.response.data?.code, error: e.response.data?.error || fallback };
};

class SantaFeCredentialsService {
	async getStatus(): Promise<SantaFeResponse> {
		try {
			const response = await axios.get(`${BASE_URL}/api/santafe-credentials`, { withCredentials: true, headers: teamHeaders() });
			return response.data;
		} catch (error) {
			return fail(error, "Error al obtener el estado de la integración con Santa Fe");
		}
	}

	/** Crea o reemplaza la credencial de la cuenta (una por cuenta). */
	async save(body: SaveSantaFeBody): Promise<SantaFeResponse> {
		try {
			const response = await axios.post(`${BASE_URL}/api/santafe-credentials`, body, { withCredentials: true, headers: teamHeaders() });
			return response.data;
		} catch (error) {
			return fail(error, "No se pudo guardar la clave de SISFE");
		}
	}

	async remove(): Promise<SantaFeResponse> {
		try {
			const response = await axios.delete(`${BASE_URL}/api/santafe-credentials`, { withCredentials: true, headers: teamHeaders() });
			return response.data;
		} catch (error) {
			return fail(error, "No se pudo eliminar la clave de SISFE");
		}
	}
}

const santaFeCredentialsService = new SantaFeCredentialsService();
export default santaFeCredentialsService;
