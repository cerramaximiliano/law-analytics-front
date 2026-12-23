// Búsqueda del listado público de agendas (/booking).
// El hub manda `hostName` y solo incluye `description` cuando la agenda la tiene:
// cualquier campo puede faltar, y antes una sola agenda sin descripción rompía la pantalla entera.

export interface BookingSearchable {
	title?: string | null;
	description?: string | null;
	hostName?: string | null;
	host?: { name?: string | null } | null;
}

export const bookingHostName = (availability: BookingSearchable): string => availability.host?.name || availability.hostName || "";

export const matchesBookingSearch = (availability: BookingSearchable, query: string): boolean => {
	const search = (query || "").trim().toLowerCase();
	if (!search) return true;
	return [bookingHostName(availability), availability.title, availability.description].some((value) =>
		(value || "").toLowerCase().includes(search),
	);
};
