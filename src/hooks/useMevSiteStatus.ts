/** Hook de acceso al estado del portal MEV (slice mevSiteStatus). */

import { useSelector } from "react-redux";
import type { MevSiteStatusState } from "store/reducers/mevSiteStatus";

interface RootStateLike {
	mevSiteStatus: MevSiteStatusState;
}

export function useMevSiteStatus(): { isDown: boolean; lastTransitionAt: string | null } {
	const state = useSelector((s: RootStateLike) => s.mevSiteStatus);
	return {
		isDown: state?.status === "down",
		lastTransitionAt: state?.lastTransitionAt ?? null,
	};
}
