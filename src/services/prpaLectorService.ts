// Lectura automática de la constancia PRPA («Detalle del beneficio» de ANSES) para precargar el haber de caja.
// El archivo se sube, se lee en el servidor (de decenas de segundos a un par de minutos) y se borra; se consulta el resultado.
import axios from "utils/axios";

export interface TiempoLeido {
	a: number;
	m: number;
	d: number;
}
export interface ControlPrpa {
	control: string;
	cierra: boolean;
	impreso?: number;
	suma?: number;
	calculado?: number;
	diferencia?: number;
}
export interface FilaRemuneracionLeida {
	periodo: string; // AAAA-MM
	importe: number | null;
	moneda: string; // clave del catálogo o «auto»
	hasta?: string;
	meses?: number;
	revisar?: boolean;
}
export interface FilaAutonomoLeida {
	desde: string;
	hasta: string | null;
	categoria: string | null;
	meses: number | null;
	renta: number | null;
	revisar?: boolean;
}
export interface HojaPrpa {
	estado: "completa" | "revisar" | "ilegible";
	prestacion: string;
	tipoPrestacionImpreso: string | null;
	moratoria: boolean;
	fechas: {
		fad: string | null;
		cese: string | null;
		solicitud: string | null;
		alta: string | null;
		acuerdo: string | null;
		fechaInicialPago: string | null;
	};
	periodoPromedio: { desde: string; hasta: string } | null;
	remuneraciones: FilaRemuneracionLeida[];
	autonomos: FilaAutonomoLeida[];
	servicios: Record<"n" | "m" | "p", Record<"antes" | "despues", TiempoLeido>> | null;
	impresos: Record<string, number | null>;
	controles: ControlPrpa[];
	filas: { leidas: number; esperadas: number | null; cubiertas: number | null; aRevisar: number; mesesSinLeer: string[] };
	faltantes: string[];
}
export interface LecturaPrpa {
	id: string;
	estado: "en_espera" | "leyendo" | "lista" | "error";
	paginas?: number;
	posicion?: number;
	encontrada?: boolean;
	hojas?: HojaPrpa[];
	error?: string;
	message?: string;
}

export const TIPOS_ACEPTADOS = "application/pdf,image/jpeg,image/png,image/webp";

/** Mensaje para el usuario de un error del servidor (el hub ya los manda redactados). */
export const mensajeDeError = (e: any, porDefecto = "No se pudo leer la constancia. Podés cargar los datos a mano."): string =>
	e?.response?.data?.message || e?.message || porDefecto;

export async function lectorPrpaDisponible(): Promise<{ disponible: boolean; maxArchivos: number; maxMB: number }> {
	const { data } = await axios.get("/api/previsional/haber-caja/prpa/disponible");
	return { disponible: !!data?.disponible, maxArchivos: Number(data?.maxArchivos) || 12, maxMB: Number(data?.maxMB) || 30 };
}

export async function iniciarLecturaPrpa(archivos: File[]): Promise<LecturaPrpa> {
	const form = new FormData();
	archivos.forEach((a) => form.append("archivos", a, a.name));
	const { data } = await axios.post("/api/previsional/haber-caja/prpa/lecturas", form, {
		headers: { "Content-Type": "multipart/form-data" },
		timeout: 120000,
	});
	return data;
}

export async function consultarLecturaPrpa(id: string): Promise<LecturaPrpa> {
	const { data } = await axios.get(`/api/previsional/haber-caja/prpa/lecturas/${encodeURIComponent(id)}`);
	return data;
}
