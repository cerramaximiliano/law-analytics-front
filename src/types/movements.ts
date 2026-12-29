import { Dispatch, SetStateAction } from "react";

export type Movement = {
	_id?: string;
	userId: string;
	groupId?: string;
	folderId: string;
	time: string;
	dateExpiration?: string;
	movement: string;
	title: string;
	description?: string;
	link?: string;
	texto?: string; // Contenido de texto del escrito (MEV únicamente)
	source?: "pjn" | "mev" | "scba" | "eje" | "pjsalta" | "pjcatamarca" | "pjmendoza"; // Origen del movimiento sincronizado
	completed?: boolean; // Nueva propiedad para indicar si el movimiento está completado
	attachments?: Array<{
		// Arreglo de adjuntos del movimiento (MEV/SCBA: múltiples, PJN: típicamente 1).
		// Resolución al hacer click:
		//   - Si tiene s3Key → endpoint proxy /api/movements/:movId/attachments/:idx/download
		//     (presigned URL S3, 5 min, controlado por nosotros).
		//   - Si no, `url` legacy (puede requerir login del portal de origen).
		name: string;
		url?: string;
		s3Bucket?: string;
		s3Key?: string;
		type?: string;
		size?: number;
	}>;
	// Cómo renderizar el "Documento" del movimiento.
	//   - 'pdf': PDFViewer (link directo embedable, caso PJN).
	//   - 'text': MovementTextViewer (texto extraído + lista de adjuntos,
	//     caso SCBA/MEV donde no hay PDF público accesible sin login).
	documentType?: "pdf" | "text";
};

// Tipos para paginación
export interface PaginationInfo {
	total: number;
	page: number;
	limit: number;
	pages: number;
	hasNext: boolean;
	hasPrev: boolean;
	totalAvailable?: number; // Total de movimientos sin filtros
}

export interface PjnAccess {
	hasAccess: boolean;
	message: string;
	requiresUpgrade: boolean;
	currentPlan: string;
	requiredPlans: string[];
	availableMovements?: number;
	totalMovements?: number; // Total de movimientos en la causa
	previewCount?: number; // Cantidad de movimientos de preview mostrados (para usuarios free)
	// Corte de acceso por caída de credencial (2026-09-28): el hub sirvió solo los
	// movimientos hasta esta fecha (ISO). Ausente/null sin corte.
	accessCutoffAt?: string | null;
	// 'CAUSA_RESERVED' cuando la causa es reservada sin credencial que la cubra.
	code?: string;
}

// Mismo shape que PjnAccess — el server devuelve idéntico contrato para SCBA.
export interface ScbaAccess {
	hasAccess: boolean;
	message: string | null;
	requiresUpgrade: boolean;
	currentPlan?: string;
	requiredPlans?: string[];
	availableMovements?: number;
	totalMovements?: number;
	previewCount?: number;
}

// Mismo shape que ScbaAccess — contrato idéntico para MEV.
export interface MevAccess {
	hasAccess: boolean;
	message?: string | null;
	requiresUpgrade?: boolean;
	currentPlan?: string;
	requiredPlans?: string[];
	availableMovements?: number;
	totalMovements?: number;
	previewCount?: number;
}

// EJE gatea igual que SCBA/MEV (free = últimos 5 + upgrade info).
export interface EjeAccess {
	hasAccess: boolean;
	message?: string | null;
	requiresUpgrade?: boolean;
	currentPlan?: string;
	requiredPlans?: string[];
	availableMovements?: number;
	totalMovements?: number;
	previewCount?: number;
}

// PJ Salta comparte el shape de gating de EJE/SCBA (feature "movements":
// los planes free ven un preview de los últimos 5).
export type PjCatamarcaAccess = EjeAccess;
export type PjMendozaAccess = EjeAccess;

export interface PjSaltaAccess extends EjeAccess {
	/** Último scrapeo de la causa. Se muestra como "Última actualización". */
	lastUpdate?: string | null;
}

export interface ScrapingProgress {
	status: string;
	isComplete: boolean;
	totalExpected: number;
	totalProcessed: number;
	startedAt?: string;
}

export interface PaginatedMovementsResponse {
	movements: Movement[];
	pagination: PaginationInfo;
	totalWithLinks?: number;
	documentsBeforeThisPage?: number;
	documentsInThisPage?: number;
	pjnAccess?: PjnAccess;
	mevAccess?: MevAccess;
	scbaAccess?: ScbaAccess;
	ejeAccess?: EjeAccess;
	pjsaltaAccess?: PjSaltaAccess;
	pjcatamarcaAccess?: PjCatamarcaAccess;
	pjmendozaAccess?: PjMendozaAccess;
	scrapingProgress?: ScrapingProgress;
}

export interface MovementState {
	movements: Movement[];
	pagination?: PaginationInfo; // Información de paginación
	totalWithLinks?: number;
	documentsBeforeThisPage?: number;
	documentsInThisPage?: number;
	pjnAccess?: PjnAccess;
	mevAccess?: MevAccess;
	scbaAccess?: ScbaAccess;
	ejeAccess?: EjeAccess;
	pjsaltaAccess?: PjSaltaAccess;
	pjcatamarcaAccess?: PjCatamarcaAccess;
	pjmendozaAccess?: PjMendozaAccess;
	scrapingProgress?: ScrapingProgress;
	causaLastSyncDate?: string | null;
	isLoading: boolean;
	error?: string;
}

export interface Contact {
	_id: string;
	name: string;
	lastName?: string;
	email: string;
	phone: string;
	phoneCodArea?: string;
	phoneCelular?: string;
	address?: string;
}

export type MembersModalType = {
	open: boolean;
	setOpen: Dispatch<SetStateAction<boolean>>;
	handlerAddress: (address: Contact) => void;
	folderId: string;
	membersData: Contact[];
};

export interface MovementsModalType {
	open: boolean;
	setOpen: Dispatch<SetStateAction<boolean>>;
	folderId: any;
	folderName: string;
	editMode?: boolean;
	movementData?: Movement | null;
	onSuccess?: () => void;
	dialogSx?: Record<string, any>;
}
