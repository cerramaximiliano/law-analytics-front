// types/folder.ts
import type { TipoProcesoFolder } from "utils/tipoProceso";

export type JurisdictionData = {
	item: string;
	label: string;
};

export type JuzgadoData = {
	_id: string;
	organismo: string;
	jurisdiccion?: string;
	codigo?: number;
	ciudad?: string;
	[key: string]: any;
};

export type PreFolderData = {
	initialDatePreFolder: string;
	finalDatePreFolder: string;
	memberPreFolder: string;
	amountPreFolder: number;
	statusPreFolder: string;
	descriptionPreFolder: string;
};

export type JudFolderData = {
	initialDateJudFolder: string;
	finalDateJudFolder: string;
	numberJudFolder: string;
	statusJudFolder: string;
	amountJudFolder: string;
	/* Texto libre: vocabulario propio de cada portal ("En letra", "En despacho", "Inicio / demanda", "Remitido"…) — ver data/folder.json situacion */
	descriptionJudFolder: string;
	courtNumber?: string;
	secretaryNumber?: string;
	salaNumber?: string;
	vocaliaNumber?: string;
	// Ubicación ACTUAL del expediente (dónde está hoy), distinta del juzgado de
	// origen en courtNumber. Sólo presente en folders de causas PJN.
	currentLocation?: {
		text?: string;
		tipo?: string;
		updatedAt?: string;
	};
	// Tipo de proceso de la causa (plazos automáticos). Sólo en folders PJN.
	tipoProceso?: TipoProcesoFolder | null;
};

export type FolderData = {
	_id: string;
	folderId: string;
	folderName: string;
	materia: string;
	orderStatus: string;
	/* | "Actor"
		| "Demandado"
		| "Requirente"
		| "Requerido"
		| "Acreedor"
		| "Deudor"
		| "Denunciante"
		| "Denunciado"
		| "Beneficiario"
		| "Concursado"
		| "Síndico"
		| "Querellante"
		| "Pres. Fallido"
		| "Part. Damnificado"
		| "Imputado"
		| "Incidentista"
		| "Heredero/os"; */
	status: string;
	//"Nueva" | "En Proceso" | "Cerrada" | "Pendiente";
	description: string;
	initialDateFolder: string;
	finalDateFolder: string;
	amount: number;
	folderJuris: string | JurisdictionData;
	folderFuero: string;
	juzgado?: JuzgadoData | null;
	/* 		| "Civil"
		| "Laboral"
		| "Previsional"
		| "Comercial"
		| "Aduanero"
		| "Tributario"
		| "Comercial"
		| "Penal"
		| "Administrativo"
		| "Constitucional"
		| "Ambiental"
		| "Familia"; */
	preFolder: PreFolderData;
	judFolder: JudFolderData;
	isLoader?: boolean;
	error?: string | null;
	source?: string; // Fuente de los datos (manual o auto)
	pjn?: boolean; // Indica si los datos provienen del Poder Judicial de la Nación
	mev?: boolean; // Indica si los datos provienen del MEV (Buenos Aires)
	causaId?: string; // ID de la causa vinculada
	causaType?: string; // Tipo de causa (CausasCivil, CausasTrabajo, CausasSegSocial)
	causaVerified?: boolean; // Indica si la causa ha sido verificada
	causaIsValid?: boolean; // Indica si la causa es válida
	causaUpdateEnabled?: boolean; // Indica si las actualizaciones están habilitadas
	causaAssociationStatus?: string; // Estado de asociación (success, pending, pending_selection, failed)
	/** PJN: movimientos del espejo vistos por primera vez desde la última visita a Actividad (lo calcula el hub en el listado). */
	unseenCount?: number;
	unseenOcultos?: number; // plan free: nuevos fuera de los 5 visibles (upgrade)
	/** Última visita a la pestaña Actividad (POST /api/folders/:id/visto). */
	lastViewedAt?: string | null;
	/** PJN: resumen de relaciones para el ícono de la lista (acumulación, acumuladas, incidentes). */
	relaciones?: { tipo: "acumulada" | "relacionada"; texto: string; total: number } | null;
	/** @deprecated usar listRemoved + listRemovedSource='pjn'. Se mantiene temporalmente por compat. */
	pjnNotFound?: boolean;
	/** Carpeta archivada: no aparece en el listado principal pero sigue accesible por URL directa. */
	archived?: boolean;
	/** Contexto del último archivado: 'user' (a mano), 'plan_limit' (creada archivada por tope del plan), 'plan_downgrade' (automático al bajar de plan). */
	archivedReason?: "user" | "plan_limit" | "plan_downgrade" | string | null;
	archivedAt?: string | null;
	archivedBy?: string | null;
	unarchivedAt?: string | null;
	/** La causa ya no aparece en el listado del portal origen. Generalizado para PJN/SCBA/MEV/EJE. */
	listRemoved?: boolean;
	listRemovedAt?: string;
	listRemovedSource?: "pjn" | "scba" | "mev" | "eje";
	causaLastSyncDate?: string; // Fecha de última sincronización
	lastMovementDate?: string; // Fecha del último movimiento
	/** Hora en que se detectó el último movimiento: desempata el orden dentro del mismo día. Lo escribe pjn-mis-causas (3/12/2026). */
	lastMovementSeenAt?: string | null;
	/** Último acto procesal propio (escrito, cédula o DEOX del letrado de la credencial PJN). Lo escribe pjn-mis-causas (10/11/2026). */
	ultimaActividadLetrado?: UltimaActividadLetrado | null;
	/** Situación procesal del expediente PJN, desde la causa (EN LETRA, EN DESPACHO, GIRO…). La agrega el hub al listar (6/11/2026). */
	situacion?: string;
	// Desde cuándo está en esa situación (ISO), la registra pjn-mis-causas al detectar el cambio (13/11/2026).
	situacionDesde?: string | null;
	// Campos para selección múltiple de causas (EJE/MEV)
	pendingCausaIds?: string[]; // IDs de causas pendientes de selección
	/** IOL-1: la búsqueda superó el tope de resultados; pendingCausaIds es un sample de searchTotalResults. */
	tooManyResults?: boolean;
	searchTotalResults?: number | null;
	pendingCausaType?: string; // Tipo de causas pendientes ('CausasEje' | 'MEV' | 'CausasPjSalta' | 'CausasPjCatamarca' | 'CausasPjMendoza' | un causaType PJN: ahí las candidatas son filas de la causa pivote y pendingCausaIds queda vacío)
	searchTerm?: string; // Término de búsqueda original
	eje?: boolean; // Indica si es una causa EJE (CABA)
	scba?: boolean; // Indica si es una causa SCBA (Provincia de Buenos Aires)
	pjsalta?: boolean; // Indica si es una causa del Poder Judicial de Salta (portal IOL)
	pjcatamarca?: boolean;
	pjmendoza?: boolean; // Indica si es una causa del Poder Judicial de Catamarca (portal IOL)
	/**
	 * Para causas PJN agregadas individualmente (source !== 'pjn-login'):
	 * la causa fue marcada como privada/reservada por el privacy-checker
	 * tras N fallos consecutivos al consultarla públicamente. Las causas
	 * pjn-login tienen otra ruta de acceso (Mis Causas autenticado) y NO
	 * usan este flag — el frontend lo ignora cuando source==='pjn-login'.
	 */
	causaIsPrivate?: boolean;
	// Visibilidad por credencial de causas reservadas (solo folders de causas
	// isPrivate:true): true = el usuario tiene credencial vigente que la cubre;
	// false = gate 'reserved'; ausente = causa pública.
	causaCredentialCovered?: boolean;
	// Corte de acceso (2026-09-28): la credencial del usuario cubría esta causa
	// reservada y cayó (requiere acción). Desde entonces el hub sirve solo los
	// movimientos que su credencial alcanzó a traer (firstSeenAt <= cutoff) en vez
	// de 403 CAUSA_RESERVED; el detalle no se bloquea y muestra un aviso con la
	// fecha. Se quita cuando la carpeta vuelve a estar cubierta. Ausente para
	// carpetas que nunca tuvieron cobertura (siguen con gate 'reserved').
	causaAccessCutoffAt?: string | null;
	causaPrivateDetectedAt?: string;
	/** Equipos: ids de los integrantes responsables de la carpeta (owner o miembros activos). */
	responsables?: string[];
	/** Equipos: a quién avisa la carpeta. 'equipo' sigue la regla por defecto del equipo. */
	notificationPolicy?: FolderNotificationPolicy;
	/** Seguimiento de expediente importante (6/11/2026): marca compartida, con quién y cuándo. */
	seguimiento?: { activo: boolean; por?: string; desde?: string; nota?: string };
	/** Equipos: quién creó la carpeta (el userId es siempre el del owner). */
	createdBy?: string | null;
};

export type FolderNotificationPolicy = "equipo" | "responsables" | "todos";

/** Filtro del listado por grupo (`?responsable=`). */
export type FolderResponsableFilter = "me" | "ninguno";

// Interfaz para una causa pendiente de selección
export interface PendingCausa {
	_id: string;
	cuij?: string;
	/** Identificador real de la jurisdicción: Salta "EXP 959839/26", Catamarca CUIJ completo, Mendoza CUIJ. */
	expedienteId?: string;
	numero: number;
	anio: number | null;
	caratula?: string;
	estado?: string;
	isPrivate?: boolean;
	fechaInicio?: string;
	juzgado?: string;
	ubicacionActual?: string;
	tribunalPrimera?: string;
}

export type PaginationInfo = {
	total: number;
	page: number;
	limit: number;
	totalPages: number;
};

export type FolderState = {
	folders: FolderData[];
	archivedFolders: FolderData[];
	archivedPagination: PaginationInfo;
	/** Conteo por juzgado de las archivadas (hub `facets.juzgados`), para el filtro del modal (6/11/2026). */
	archivedFacets?: {
		juzgados?: { fuero: string; court: string; count: number }[];
		/** Conteo por sala de Cámara de la radicación (hub `facets.salas`, 13/11/2026). */
		salas?: { fuero: string; sala: string; count: number }[];
		/** Conteo por instancia actual (hub `facets.ubicaciones`, 11/11/2026): Cámara·sala / Corte / Juzgado / otra. */
		ubicaciones?: { kind: string; sala: string; count: number }[];
	};
	selectedFolders: FolderData[];
	folder: FolderData | null;
	isLoader: boolean;
	isArchivedLoader: boolean;
	error?: string;
	isInitialized: boolean;
	lastFetchedUserId?: string;
	/** Equipo cuyo listado está en `folders`: al volver a «Mis carpetas» se muestra y se refresca sin spinner. */
	lastFetchedGroupId?: string;
	sortBy?: string;
	sortDesc?: boolean;
};

/** Estado visible de un acto propio: presentado (sin proveer), gestionado (proveído), en_expediente, enviado (cédula/DEOX), no_agregado. */
export type EstadoActoPropio = "presentado" | "gestionado" | "en_expediente" | "enviado" | "no_agregado";
export type TipoActoPropio = "escrito" | "cedula" | "deox";

export interface ActoSinConfirmar {
	fecha: string;
	tipo: TipoActoPropio;
	titulo?: string | null;
	estado: EstadoActoPropio;
}

/** Último acto del letrado que el expediente registra (movimiento confirmado). Sin ninguno confirmado, `fecha` es null. */
export interface UltimaActividadLetrado {
	fecha: string | null;
	tipo: TipoActoPropio | null;
	titulo?: string | null;
	estado: EstadoActoPropio | null;
	movimientoFecha?: string | null;
	porTipo?: Partial<Record<TipoActoPropio, { fecha: string; titulo?: string | null; estado: EstadoActoPropio }>>;
	/** Escritos presentados que el juzgado todavía no proveyó. */
	pendientes?: number;
	/** Acto más reciente todavía sin movimiento en el expediente: no corre el contador. */
	ultimoSinConfirmar?: ActoSinConfirmar | null;
	recalculadoAt?: string;
}
