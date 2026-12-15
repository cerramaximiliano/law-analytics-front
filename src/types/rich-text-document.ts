// ==============================|| RICH TEXT TEMPLATES & DOCUMENTS ||============================== //

export type RichTextTemplateCategory = "laboral" | "civil" | "penal" | "societario" | "familia" | "otro";
export type RichTextTemplateSource = "system" | "user";
export type RichTextDocumentStatus = "draft" | "final";

// ── Templates ──────────────────────────────────────────────────────────────────

export interface RichTextTemplate {
	_id: string;
	userId: string;
	groupId?: string | null;
	name: string;
	description: string;
	category: RichTextTemplateCategory;
	content: Record<string, unknown>; // TipTap JSON
	mergeFields: string[]; // keys used: ['cliente.nombre', ...]
	isPublic: boolean;
	isActive: boolean;
	source: RichTextTemplateSource;
	createdAt?: string;
	updatedAt?: string;
	// Equipos (16/11/2026). `scope` y los permisos solo vienen en el listado del equipo; en la cuenta individual
	// faltan y el modelo es propio (se puede editar y borrar).
	createdBy?: string | null;
	createdByName?: string;
	/** «Solo para mí»: no lo ve nadie más, aunque quien lo creó esté en un equipo. */
	personal?: boolean;
	scope?: "team" | "personal" | "system";
	canEdit?: boolean;
	canDelete?: boolean;
}

export interface CreateRichTextTemplatePayload {
	name: string;
	description?: string;
	category?: RichTextTemplateCategory;
	content?: Record<string, unknown>;
	mergeFields?: string[];
	isPublic?: boolean;
	/** «Solo para mí» (en equipo): el modelo no se comparte. */
	personal?: boolean;
}

export interface UpdateRichTextTemplatePayload extends Partial<CreateRichTextTemplatePayload> {}

export interface RichTextTemplatesQueryParams {
	page?: number;
	limit?: number;
	search?: string;
	category?: RichTextTemplateCategory;
	source?: "system" | "user" | "all";
}

// ── Documents ──────────────────────────────────────────────────────────────────

export interface RichTextDocument {
	_id: string;
	userId: string;
	groupId?: string | null;
	/** Quién lo creó cuando es del equipo (userId = titular) o cuando es «Solo yo». */
	createdBy?: string | null;
	/** «Solo yo»: a nombre de quien lo creó, sin groupId; nadie más del equipo lo ve. */
	personal?: boolean;
	templateId?: string | null;
	templateName: string;
	templateCategory: string;
	title: string;
	content: Record<string, unknown>; // TipTap JSON (resolved)
	formData: Record<string, string>; // merge field values used
	status: RichTextDocumentStatus;
	linkedFolderId?: string | null;
	linkedContactId?: string | null;
	tags?: string[];
	createdAt?: string;
	updatedAt?: string;
}

export interface CreateRichTextDocumentPayload {
	templateId?: string;
	title: string;
	content: Record<string, unknown>;
	formData?: Record<string, string>;
	status?: RichTextDocumentStatus;
	linkedFolderId?: string;
	linkedContactId?: string;
	tags?: string[];
	/** Solo en equipo: true = «Solo yo», false = «Todo el equipo». */
	personal?: boolean;
}

export interface UpdateRichTextDocumentPayload extends Partial<CreateRichTextDocumentPayload> {}

export interface RichTextDocumentsQueryParams {
	page?: number;
	limit?: number;
	search?: string;
	status?: RichTextDocumentStatus;
	templateId?: string;
	folderId?: string;
}

// ── Merge field resolution ────────────────────────────────────────────────────

export interface ResolveFieldsPayload {
	folderId?: string;
	contactId?: string; // cliente
	contraparteId?: string;
}

export type ResolvedFields = Record<string, string>;
