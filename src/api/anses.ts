import axios from "axios";
import type { DatosCaso } from "utils/datosCaso";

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
	/** Código del tipo de trámite en ANSES. */
	tipoTramite?: string | null;
	/** Beneficio al que corresponde el trámite; null si no se pudo deducir y el estudio no lo asignó. */
	nroBenef?: string | null;
	beneficioOrigen?: "deducido" | "manual" | null;
	estadoTexto: string | null;
	oficina: string | null;
	fechaAlta: string | null;
	fechaEstado: string | null;
	fechaResolucion: string | null;
	favorable: boolean | null;
	archivos: AnsesArchivo[];
	/** Lo que dice Mi ANSES cuando no hay archivos para bajar (expediente en una oficina de archivo, etc.). */
	documentosNota?: string | null;
}

/** Un beneficio (jubilación, pensión…) con sus trámites y el resumen de sus recibos. */
export interface AnsesBeneficio {
	nroBenef: string;
	tipo: string | null;
	titular: string | null;
	cuilMasked: string | null;
	apoderado: string | null;
	/** Números de expediente de los trámites de este beneficio. */
	expedientes: string[];
	recibos: { cantidad: number; desde: string | null; hasta: string | null; completos: boolean };
}

/** Recibo de haberes de un período («aaaa-mm»). Los conceptos y el PDF se piden con getAnsesRecibo. */
export interface AnsesRecibo {
	nroBenef: string;
	periodo: string;
	haberes: number | null;
	deducciones: number | null;
	neto: number | null;
	disponible: boolean;
	/** Detectado en ese recibo por su concepto: pago de retroactivo de sentencia o primer mes con el haber reajustado. */
	hitos?: Array<"retroactivo_sentencia" | "reajuste_sentencia" | "variacion_haber">;
	/** Componentes del haber (códigos de concepto) que cambiaron fuera de la movilidad en ese recibo, y cuáles bajaron. */
	variacion?: { codigos: string[]; bajan: string[] };
}

export interface AnsesReciboDetalle {
	conceptos: { codigo: string; subcodigo: string; descripcion: string; haber: number | null; deduccion: number | null }[];
	haberes: number | null;
	deducciones: number | null;
	neto: number | null;
	/** Enlace temporal al PDF; null si todavía no se descargó de Mi ANSES. */
	url: string | null;
}

export interface AnsesCarpeta {
	/** Lo que puede hacer quien mira: `administrar` = cambiar la clave y desvincular (titular o administrador del equipo). */
	permisos?: { administrar: boolean };
	estado: {
		etiqueta: string;
		cuilMasked: string;
		enabled: boolean;
		syncStatus: "idle" | "syncing" | "completed" | "error";
		statusReason: string | null;
		seguimientoAuto: boolean;
		frecuenciaDias: 7 | 15;
		lastSync: string | null;
		/** Último intento de lectura (haya salido bien o no). */
		lastSyncAttempt?: string | null;
		/** Desvinculado conservando lo leído: sin clave ni seguimiento; `conservadoBytes` cuenta contra el plan. */
		desvinculada?: boolean;
		desvinculadaEl?: string | null;
		conservadoBytes?: number | null;
		/**
		 * Próxima lectura. `cuando`: "ahora" (el worker la toma en minutos), "proxima_pasada" (pasada diaria) o una fecha.
		 * `reintento`: la lectura anterior falló y se vuelve a intentar en esa fecha.
		 */
		proxima: { tipo?: "alta" | "reconsulta" | "seguimiento"; cuando?: string; motivo?: string; reintento?: boolean };
	};
	leidoEl: string | null;
	expedientes: AnsesExpediente[];
	historiaLaboral: {
		periodos: { razonSocial: string | null; cuit: string | null; desde: string | null; hasta: string | null }[];
		total: { anios: number; meses: number } | null;
		leidaEl: string | null;
	} | null;
	prestaciones: { nroBenef: string | null; tipo: string | null }[];
	beneficios?: AnsesBeneficio[];
	recibos?: AnsesRecibo[];
	novedades: {
		tipo: string;
		numero: string | null;
		antes: string | null;
		despues: string | null;
		detalle?: string | null;
		detectadaEl: string | null;
	}[];
}

/**
 * Pack Previsional del dueño de la carpeta (adicional `previsional_pack`): habilita vincular Mi ANSES,
 * con un cupo de clientes. `enVenta` dice si se ofrece a quien no lo tiene.
 */
/** Un lugar ocupado del Pack Previsional: un cliente vinculado a Mi ANSES o uno ya desvinculado que todavía lo ocupa. */
export interface PackCliente {
	tipo: "vinculado" | "retenido";
	folderId: string | null;
	carpeta: string | null;
	estado: "atencion" | "pausado" | "leyendo" | "pendiente" | "al_dia" | "desvinculado";
	motivo: string | null;
	ultimaLectura: string | null;
	vinculadoEl: string | null;
	/** Hasta cuándo ocupa su lugar aunque se desvincule (null si ya pasó el mínimo). */
	lugarHasta: string | null;
}

export interface AnsesPack {
	activo: boolean;
	/** Quiénes ocupan los lugares (solo para el titular del pack; un integrante del equipo recibe null). */
	clientes?: PackCliente[] | null;
	/** El pack es del dueño del equipo del que la cuenta es integrante (los cálculos lo comparten). */
	deEquipo?: boolean;
	maxClientes: number;
	usados: number;
	disponibles: number;
	clientesPorBloque: number;
	enVenta: boolean;
	/** Lugares que siguen ocupados por clientes ya desvinculados: cada uno ocupa su lugar al menos `diasMinimosPorLugar` días desde el alta. */
	retenidos?: number;
	/** Cuándo se libera el primero de esos lugares (ISO), o null. */
	proximaLiberacion?: string | null;
	diasMinimosPorLugar?: number;
	/**
	 * Cupos sobre los cálculos (solo en el estado de la cuenta, con el pack activo): casos distintos por período y guardados
	 * extra. El período es mensual y arranca el día en que se contrató el pack (`desde`); `casos.desde` es el inicio del actual.
	 */
	calculos?: {
		desde?: string | null;
		casos: { limite: number; usados: number; disponibles: number; desde?: string; renuevaEl: string };
		guardadosExtra: number;
		casosPorBloque: number;
		guardadosPorBloque?: number;
	} | null;
	/** Bloques contratados en la suscripción y otorgados por habilitación manual (solo en el estado de la cuenta). */
	bloques?: { comprados: number; otorgados: number; total: number };
	/** Casos de liquidación previsional sueltos de la cuenta (venta por caso, sin suscripción). */
	creditos?: CasosSueltos;
}

/** Un paquete de casos a la venta: cantidad y precio en USD (el precio lo define el hub, por defecto o por plan). */
export interface PaqueteCasos {
	casos: number;
	precioUsd: number;
}

/**
 * Casos sueltos: `saldo` disponibles, `venceEl` el vencimiento más próximo, `diasVariantes` los días en que un caso pagado
 * se recalcula sin costo, `acceso` si la cuenta puede calcular con ellos (saldo, o un caso pagado todavía en ese plazo),
 * `vender` + `paquetes` la oferta de compra vigente para la cuenta.
 */
export interface CasosSueltos {
	saldo: number;
	venceEl: string | null;
	diasVariantes: number;
	acceso?: boolean;
	vender?: boolean;
	paquetes?: PaqueteCasos[];
	ref?: string;
}

/** Abre la página de pago de un paquete de casos: el hub la arma con el precio vigente y devuelve su dirección. */
export async function comprarCasos(casos: number): Promise<string> {
	const r = await axios.post(`${API}/api/previsional/casos/comprar`, { casos }, { withCredentials: true });
	return r.data.data.url;
}

/** Lleva a la página de pago (función aparte: los tests la reemplazan). */
export const irAlPago = (url: string) => window.location.assign(url);

/** Al volver del pago: acredita la compra. `acreditada` dice si se acreditó recién ahora. */
export async function confirmarCompraCasos(
	sessionId: string,
): Promise<{ estado: string; casos: number; acreditada: boolean; saldo: number }> {
	const r = await axios.post(`${API}/api/previsional/casos/confirmar`, { sessionId }, { withCredentials: true });
	return r.data.data;
}

/** Pack Previsional de la cuenta (o del dueño del equipo): estado, cupo de clientes y si se ofrece a la venta. */
export async function getPrevisionalPack(): Promise<AnsesPack> {
	const r = await axios.get(`${API}/api/previsional/pack`, { withCredentials: true });
	return r.data.data;
}

/** Estado del pack para comprarlo o cambiar bloques (hub: GET /api/subscriptions/previsional-pack). */
export interface PackCompra {
	key: string;
	block: { clientesAnses: number; casosPorMes?: number; calculosGuardados?: number };
	maxBlocks: number;
	price: { amount: number; currency: string; interval?: string } | null;
	plan: string;
	blocks: {
		purchased: number;
		scheduled: number | null;
		scheduledAt: string | null;
		granted: number;
		counted: number;
		minPurchased: number;
	};
	clientes: { usados: number; max: number; disponibles: number };
	eligible: boolean;
	eligibilityReason: "trial" | "paid_plan_required" | "subscription_inactive" | "subscription_canceling" | "plan_change_scheduled" | null;
	publicAvailable: boolean;
	maintenanceMessage: string | null;
	purchaseBypass: { reason: string } | null;
	canIncrease: boolean;
	canDecrease: boolean;
	nextBillingDate: string | null;
}

export interface PackCambio {
	success: boolean;
	code?: string;
	message?: string;
	result?: "increased" | "reduction_scheduled" | "reduction_cancelled" | "unchanged";
	blocks?: number;
}

export async function getPackCompra(): Promise<PackCompra> {
	const r = await axios.get(`${API}/api/subscriptions/previsional-pack`, { withCredentials: true });
	return r.data.addon;
}

/**
 * Cambia los bloques comprados del pack. Subir cobra el proporcional en el momento; bajar rige al fin del período.
 * Los rechazos del hub (tarjeta, cupo de clientes, venta cerrada) vuelven con `success: false` y su mensaje.
 */
export async function setPackBloques(blocks: number): Promise<PackCambio> {
	try {
		const r = await axios.put(`${API}/api/subscriptions/previsional-pack`, { blocks }, { withCredentials: true });
		return r.data;
	} catch (error: any) {
		const data = error?.response?.data;
		if (data && typeof data === "object" && (data.code || data.message)) return { ...data, success: false };
		throw error;
	}
}

/**
 * ¿Hay una lectura en curso o por empezar en minutos? Mientras sea así la carpeta se vuelve a consultar sola
 * (alta recién vinculada o lectura completa pedida).
 */
export function ansesEnEspera(data: AnsesCarpeta | null | undefined): boolean {
	if (!data || !data.estado.enabled) return false;
	return data.estado.syncStatus === "syncing" || data.estado.proxima?.cuando === "ahora";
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

/** Un CUIL que ya está vinculado a Mi ANSES en la cuenta o el equipo: en qué carpeta (si se puede ver) y el aviso para mostrar. */
export interface AnsesCuilVinculado {
	vinculado: boolean;
	desvinculada?: boolean;
	carpeta?: { folderId: string; folderName: string } | null;
	message?: string;
}

/** ¿Este CUIL ya está vinculado? Lo consulta el alta de carpeta antes de crearla. El CUIL va en el cuerpo, no en la URL. */
export async function consultarCuilAnses(cuil: string): Promise<AnsesCuilVinculado> {
	const res = await axios.post(`${API}/api/previsional/anses/cuil`, { cuil });
	return res.data.data;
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

/** Cuánto ocupa lo leído y si entra en el almacenamiento del plan (`limiteBytes` null = sin límite). */
export interface AnsesDesvincularPrevia {
	bytes: number;
	archivos: number;
	usadoBytes: number;
	limiteBytes: number | null;
	entra: boolean;
	/** Hasta cuándo este cliente sigue ocupando su lugar del pack aunque se desvincule (ISO), o null si ya no ocupa. */
	liberaEl?: string | null;
}

export async function getAnsesDesvincularPrevia(folderId: string): Promise<AnsesDesvincularPrevia> {
	const res = await axios.get(`${API}/api/previsional/anses/folder/${folderId}/desvincular`);
	return res.data.data;
}

/**
 * Desvincula Mi ANSES: borra la clave y corta el seguimiento. Con `conservar` lo leído queda en la carpeta y cuenta
 * contra el almacenamiento del plan (devuelve la carpeta en modo desvinculado); sin él se borra todo (devuelve null).
 */
export async function desvincularAnses(folderId: string, conservar: boolean): Promise<AnsesCarpeta | null> {
	const res = await axios.post(`${API}/api/previsional/anses/folder/${folderId}/desvincular`, { conservar });
	return res.data.data || null;
}

/** Enlace temporal (5 minutos) a un archivo digital del expediente. */
export async function getAnsesArchivoUrl(folderId: string, idPortal: string): Promise<string> {
	const res = await axios.get(`${API}/api/previsional/anses/folder/${folderId}/archivos/${encodeURIComponent(idPortal)}`);
	return res.data.url;
}

/** Un recibo: conceptos, totales y enlace temporal (5 minutos) a su PDF. */
export async function getAnsesRecibo(folderId: string, nroBenef: string, periodo: string): Promise<AnsesReciboDetalle> {
	const res = await axios.get(`${API}/api/previsional/anses/folder/${folderId}/recibos/${encodeURIComponent(nroBenef)}/${periodo}`);
	return { ...res.data.data, url: res.data.url || null };
}

// ── Trámites de ANSES cargados a mano (cualquier plan; conviven con lo leído de Mi ANSES) ──────────────────────

export type AnsesSituacion = "en_curso" | "favorable" | "desfavorable" | "cerrado";

export interface AnsesManualArchivo {
	_id: string;
	fileName: string;
	contentType: string;
	size: number;
	uploadedAt?: string;
}

export interface AnsesManualTramite {
	_id: string;
	clase: "expediente" | "beneficio";
	nroBenef: string;
	notas: string;
	archivos: AnsesManualArchivo[];
	// Expediente
	numero?: string;
	tramite?: string;
	estadoTexto?: string;
	oficina?: string;
	fechaAlta?: string | null;
	fechaEstado?: string | null;
	fechaResolucion?: string | null;
	situacion?: AnsesSituacion;
	// Beneficio
	tipo?: string;
	titular?: string;
	apoderado?: string;
}

export interface AnsesManualDatos {
	expedientes: AnsesManualTramite[];
	beneficios: AnsesManualTramite[];
	/** Datos del caso de la carpeta (tipo de proceso, referente, ley, DNI, CUIL). null si no hay nada cargado. */
	caso?: DatosCaso | null;
}

export type AnsesManualCampos = Partial<Omit<AnsesManualTramite, "_id" | "archivos">> & { clase: "expediente" | "beneficio" };

const manualUrl = (folderId: string) => `${API}/api/previsional/anses/folder/${folderId}/manual`;

export async function getAnsesManual(folderId: string): Promise<AnsesManualDatos> {
	const res = await axios.get(manualUrl(folderId));
	return res.data?.data || { expedientes: [], beneficios: [] };
}

/** Guarda los datos del caso; los campos vacíos se borran. Devuelve lo guardado (null si quedó vacío). */
export async function guardarDatosCaso(folderId: string, datos: DatosCaso): Promise<DatosCaso | null> {
	return (await axios.put(`${API}/api/previsional/anses/folder/${folderId}/caso`, datos)).data.caso ?? null;
}

export async function crearAnsesManual(folderId: string, campos: AnsesManualCampos): Promise<AnsesManualTramite> {
	return (await axios.post(manualUrl(folderId), campos)).data.tramite;
}

export async function editarAnsesManual(folderId: string, tramiteId: string, campos: AnsesManualCampos): Promise<AnsesManualTramite> {
	return (await axios.put(`${manualUrl(folderId)}/${tramiteId}`, campos)).data.tramite;
}

export async function borrarAnsesManual(folderId: string, tramiteId: string): Promise<void> {
	await axios.delete(`${manualUrl(folderId)}/${tramiteId}`);
}

export async function subirArchivoAnsesManual(folderId: string, tramiteId: string, file: File): Promise<AnsesManualArchivo> {
	const form = new FormData();
	form.append("file", file);
	return (await axios.post(`${manualUrl(folderId)}/${tramiteId}/archivos`, form)).data.archivo;
}

export async function borrarArchivoAnsesManual(folderId: string, tramiteId: string, archivoId: string): Promise<void> {
	await axios.delete(`${manualUrl(folderId)}/${tramiteId}/archivos/${archivoId}`);
}

// ---------- Etapa administrativa: todas las carpetas con trámites ante un organismo (hoy ANSES) ----------

export type EtapaResultado = "en_curso" | "favorable" | "desfavorable" | "mixto" | "cerrado" | "sin_expedientes";

export interface EtapaEtiqueta {
	id: string;
	nombre: string;
	color: string;
}

export interface EtapaFila {
	folderId: string;
	carpeta: string | null;
	archivada: boolean;
	/** Etiquetas que el estudio le puso a la carpeta («Etiquetas y categorías»), en el orden en que las definió. */
	etiquetas?: EtapaEtiqueta[];
	/** Hoy solo «anses»; queda abierto para sumar otros organismos. */
	organismo: string;
	/** automatico: seguimiento de Mi ANSES con clave · manual: trámites cargados a mano · ambos */
	origen: "automatico" | "manual" | "ambos";
	seguimiento: {
		estado: "atencion" | "pausado" | "leyendo" | "pendiente" | "al_dia" | "desvinculado";
		motivo: string | null;
		ultimaLectura: string | null;
	} | null;
	expedientes: { enCurso: number; favorables: number; desfavorables: number; cerrados: number };
	resultado: EtapaResultado;
	beneficios: number;
	/** Números de los beneficios de la carpeta (los cargados a mano sin número no figuran). */
	beneficiosNumeros?: string[];
	/** Último período («aaaa-mm») con haber reajustado por sentencia y con pago de retroactivo, según los recibos leídos. */
	/** `variacion`: último recibo en que la PBU, la PC o la PAP cambiaron distinto que la movilidad general. */
	recibos?: { reajuste: string | null; retroactivo: string | null; variacion?: string | null };
	/** «aaaa-mm-dd» del último cambio de estado de un expediente. */
	ultimoMovimiento: string | null;
	ultimaNovedad: string | null;
}

export interface EtapaAdministrativa {
	filas: EtapaFila[];
	resumen: { carpetas: number; conSeguimiento: number; paraRevisar: number; enCurso: number; favorables: number; desfavorables: number };
}

/** Carpetas propias y del equipo con trámites ante un organismo (hub: GET /api/previsional/etapa-administrativa). */
export async function getEtapaAdministrativa(): Promise<EtapaAdministrativa> {
	const r = await axios.get(`${API}/api/previsional/etapa-administrativa`, { withCredentials: true });
	return r.data.data;
}
