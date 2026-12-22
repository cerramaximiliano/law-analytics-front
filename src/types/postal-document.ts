export interface PdfTemplateField {
	pdfFieldName?: string;
	name: string;
	label: string;
	type: "text" | "multiline" | "date" | "radio" | "checkbox" | "select" | "flow-section" | "ai-prompt";
	docxField?: string;
	aiPrompt?: string;
	group: string;
	required: boolean;
	placeholder?: string;
	options?: string[];
	order: number;
	// Overlay positioning (fillMethod: 'overlay')
	x?: number;
	y?: number;
	maxWidth?: number;
	minY?: number;
	// Límites del valor (los valida el hub; el formulario los muestra)
	maxLines?: number;
	maxLength?: number;
	pattern?: string;
	patternMessage?: string;
	noOverflow?: boolean;
	overflowPage?: boolean;
	fontSize?: number;
	// Flow section
	inFlowSection?: boolean;
	wrapX?: number;
	wrapMaxWidth?: number;
	whiteOut?: { x: number; y: number; w: number; h: number };
	segments?: Array<{ text?: string; field?: string; newLine?: boolean; concat?: any[] }>;
}

export interface PdfTemplate {
	_id: string;
	name: string;
	slug: string;
	description: string;
	category: string;
	// Etiquetas de clasificación data-driven (jurisdicción, fuero, ley) que la card muestra como pills.
	tags?: string[];
	s3Key: string;
	fields: PdfTemplateField[];
	isActive: boolean;
	isPublic: boolean;
	source?: "system" | "user";
	modelType?: "static" | "dynamic";
	supportsTracking?: boolean;
	fillMethod?: "acroform" | "overlay" | "docx-merge";
	userId?: string;
	visibility?: "all" | "development" | "production" | "none";
	generates?: Array<{ slug: string; name: string; kind: string; s3Key?: string; docxPlaceholders?: string[] }>;
	docxPlaceholders?: string[];
	fillConfig: { flatten: boolean };
	previewUrl?: string;
	createdAt?: string;
	updatedAt?: string;
}

export interface PostalDocumentType {
	_id: string;
	userId: string;
	pdfTemplateId: string;
	templateSlug: string;
	templateName: string;
	templateCategory: string;
	supportsTracking?: boolean;
	title: string;
	description?: string;
	formData: Record<string, string>;
	s3Key?: string | null;
	status: "draft" | "generated" | "sent" | "archived";
	generatedAt?: string | null;
	linkedTrackingId?: string | null;
	linkedFolderId?: string | null;
	linkedContactId?: string | null;
	docKind?: "formulario" | "documento";
	linkedDocumentId?: string | null;
	tags?: string[];
	sentAt?: string | null;
	sentVia?: string | null;
	documentUrl?: string;
	createdAt?: string;
	updatedAt?: string;
}
