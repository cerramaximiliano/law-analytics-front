// Estado del portal MEV (compartido por todos los usuarios).
//
// El valor canónico vive en `mev-system-state` (doc portal-health), escrito por mev-workers. Se hidrata vía REST
// (GET /api/mev-site-status) al bootear la app y en cada reconexión del socket, y se actualiza en tiempo real con el
// evento `system_status` de type='MEV_SITE_STATUS'. Lo consume <MevMaintenanceAlert />.

import axios from "axios";
import { Dispatch } from "redux";

export type MevSiteStatusValue = "healthy" | "down" | "unknown";

export interface MevSiteStatusState {
	status: MevSiteStatusValue;
	lastTransitionAt: string | null;
}

export const MEV_SITE_STATUS_SET = "mevSiteStatus/SET";

const initialState: MevSiteStatusState = { status: "unknown", lastTransitionAt: null };

export const mevSiteStatusSet = (payload: Partial<MevSiteStatusState>) => ({
	type: MEV_SITE_STATUS_SET as typeof MEV_SITE_STATUS_SET,
	payload,
});

const API_BASE_URL = import.meta.env.VITE_BASE_URL;

export const fetchMevSiteStatus = () => async (dispatch: Dispatch) => {
	try {
		const res = await axios.get(`${API_BASE_URL}/api/mev-site-status`, { withCredentials: true });
		dispatch(mevSiteStatusSet(res.data?.data || {}));
	} catch {
		// Sin dato no se muestra el cartel; no hay nada que informarle al usuario.
	}
};

const mevSiteStatusReducer = (state = initialState, action: any): MevSiteStatusState => {
	if (action.type !== MEV_SITE_STATUS_SET) return state;
	return {
		status: action.payload?.status ?? "unknown",
		lastTransitionAt: action.payload?.lastTransitionAt ?? null,
	};
};

export default mevSiteStatusReducer;
