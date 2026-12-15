// Aviso al hub cuando una pantalla se rompe («¡Ups! Algo salió mal»), para que quede como incidente en el
// panel admin y no dependamos de que el usuario mande una captura (15/12/2026).
//
//   POST /api/activity/client-error  { message, stack, componentStack, path, host, version, commit }  → 204
//
// Reglas: solo el build de producción; sin query string (puede llevar filtros o datos de la carpeta);
// como mucho 5 avisos por pestaña y uno por error repetido; nunca tira una excepción.

const MAX_POR_PESTANA = 5;
const enviados = new Set<string>();
let version: { version?: string; git_commit?: string } | null | undefined;

const getBaseURL = (): string => (import.meta.env.VITE_BASE_URL as string | undefined) || "";

const leerVersion = async (): Promise<{ version?: string; git_commit?: string } | null> => {
	if (version !== undefined) return version;
	try {
		const r = await fetch("/version.json", { cache: "no-store" });
		version = r.ok ? await r.json() : null;
	} catch {
		version = null;
	}
	return version ?? null;
};

export interface ClientErrorPayload {
	message: string;
	stack: string;
	componentStack: string;
	path: string;
	host: string;
	version: string | null;
	commit: string | null;
}

/** Arma el cuerpo del aviso. Exportada para las pruebas. */
export const buildClientErrorPayload = (
	error: unknown,
	componentStack: string | null | undefined,
	loc: { pathname: string; hostname: string },
	v: { version?: string; git_commit?: string } | null,
): ClientErrorPayload => {
	const e = error as { message?: unknown; stack?: unknown } | null;
	return {
		message: String(e?.message ?? error ?? "Error sin mensaje").slice(0, 300),
		stack: typeof e?.stack === "string" ? e.stack.slice(0, 2500) : "",
		componentStack: (componentStack || "").slice(0, 2500),
		path: loc.pathname,
		host: loc.hostname,
		version: v?.version ?? null,
		commit: v?.git_commit ?? null,
	};
};

/** Decide si este error ya se avisó o si se llegó al tope. Exportada para las pruebas. */
export const debeReportar = (clave: string, yaEnviados: Set<string>, max = MAX_POR_PESTANA): boolean => {
	if (yaEnviados.has(clave) || yaEnviados.size >= max) return false;
	yaEnviados.add(clave);
	return true;
};

export const reportClientError = (error: unknown, componentStack?: string | null): void => {
	try {
		if (!import.meta.env.PROD || typeof window === "undefined") return;
		const mensaje = String((error as { message?: unknown } | null)?.message ?? error ?? "");
		if (!debeReportar(`${window.location.pathname}|${mensaje}`, enviados)) return;
		void leerVersion().then((v) => {
			const body = JSON.stringify(buildClientErrorPayload(error, componentStack, window.location, v));
			// text/plain: no dispara preflight y el hub lo acepta igual que los eventos de uso.
			return fetch(`${getBaseURL()}/api/activity/client-error`, {
				method: "POST",
				body,
				headers: { "Content-Type": "text/plain" },
				credentials: "include",
				keepalive: true,
			}).catch(() => undefined);
		});
	} catch {
		// El aviso nunca puede generar otro error.
	}
};
