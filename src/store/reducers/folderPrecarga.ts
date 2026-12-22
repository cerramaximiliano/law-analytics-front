// Pedido temprano del listado de carpetas del equipo.
//
// Al abrir «Mis carpetas» la app esperaba en cadena la sesión (/auth/me) y los equipos (/groups) antes de pedir
// el listado: unos 0,35 s de espera sobre una carga de 1 a 2 s (medido el 22/12/2026). El equipo activo ya está
// guardado en el navegador, así que el pedido sale apenas arranca la app, en paralelo, y el thunk del listado
// lo recoge en vez de hacer otro. Si falla, venció o era de otro equipo, el thunk pide el listado como siempre.

/** Pasado este tiempo la respuesta se descarta: el listado puede haber cambiado. */
export const PRECARGA_VIGENCIA_MS = 15_000;

type Listado = { success: true; folders: unknown[] };

let pendiente: { groupId: string; inicio: number; promesa: Promise<Listado | null> } | null = null;

/** Lanza el pedido con la cookie de sesión. No pasa por axios: un 401 acá no debe abrir el aviso de sesión vencida. */
export const iniciarPrecargaListado = (groupId: string, url: string, ahora: number = Date.now()): void => {
	const promesa = fetch(url, { credentials: "include", headers: { Accept: "application/json" } })
		.then((r) => (r.ok ? r.json() : null))
		.then((data) => (data?.success && Array.isArray(data.folders) ? (data as Listado) : null))
		.catch(() => null);
	pendiente = { groupId, inicio: ahora, promesa };
};

/** Entrega la precarga una sola vez, y solo si es de ese equipo y sigue vigente. */
export const tomarPrecargaListado = (groupId: string, ahora: number = Date.now()): Promise<Listado | null> | null => {
	const p = pendiente;
	pendiente = null;
	if (!p || p.groupId !== groupId || ahora - p.inicio > PRECARGA_VIGENCIA_MS) return null;
	return p.promesa;
};
