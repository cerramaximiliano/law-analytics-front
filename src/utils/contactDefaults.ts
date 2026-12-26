// Carga libre de contactos (pedido 12/2026): lo único obligatorio es el nombre (o la razón social).
// El servidor igual exige apellido y categoría con algún valor, así que lo que el usuario deja
// vacío se completa acá con valores neutros.

export const CONTACT_DEFAULT_TYPE = "Humana";
export const CONTACT_NO_ROLE = "Sin categoría";
export const CONTACT_NO_LASTNAME = "-";

export const contactRoleOrDefault = (role: string | string[] | null | undefined): string | string[] => {
	if (Array.isArray(role)) {
		const limpias = role.map((r) => (r || "").trim()).filter(Boolean);
		return limpias.length ? limpias : CONTACT_NO_ROLE;
	}
	return (role || "").trim() || CONTACT_NO_ROLE;
};

export const contactLastNameOrDefault = (lastName: string | null | undefined, isJuridica: boolean): string =>
	isJuridica ? CONTACT_NO_LASTNAME : (lastName || "").trim() || CONTACT_NO_LASTNAME;

// Carpetas a vincular al crear: la de origen (si el alta se abrió desde una carpeta) más las elegidas, sin repetir.
export const contactFolderIds = (fromFolder: string | undefined, selected: string[] | undefined): string[] =>
	Array.from(new Set([fromFolder, ...(selected || [])].filter((id): id is string => Boolean(id))));

/** Un campo «tenía valor» si no era vacío: al editar, vaciarlo tiene que llegar al servidor. */
export const contactFieldWasFilled = (previous: unknown): boolean =>
	previous !== undefined && previous !== null && String(previous).trim() !== "";
