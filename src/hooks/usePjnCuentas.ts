import { useMemo } from "react";
import { useSelector } from "react-redux";

import { useTeam } from "contexts/TeamContext";
import { usePjnCredentialError } from "hooks/usePjnCredentialError";
import { CuentaPjn, nombrarCuentasPjn } from "utils/pjnCuentas";

/**
 * Cuentas del PJN vigentes de la cuenta (o del equipo), con su nombre visible: abogado titular y etiqueta. Usa el
 * mismo pedido cacheado que `usePjnCredentialError`, así que no suma llamadas al hub.
 */
export function usePjnCuentas(): CuentaPjn[] {
	const { cuentas } = usePjnCredentialError();
	const { activeTeam } = useTeam();
	const authUser = useSelector((state: any) => state.auth?.user);

	return useMemo(() => {
		const nombres = new Map<string, string>();
		const nombre = (o?: { firstName?: string; lastName?: string; name?: string; email?: string } | null) =>
			o ? [o.firstName, o.lastName].filter(Boolean).join(" ") || o.name || o.email || "" : "";
		const add = (id?: string | null, label?: string) => {
			if (id && label && !nombres.has(String(id))) nombres.set(String(id), label);
		};
		if (activeTeam) {
			const owner = (activeTeam as any).owner;
			add(
				typeof owner === "object" ? owner?._id : owner,
				nombre((activeTeam as any).ownerInfo) || nombre(typeof owner === "object" ? owner : null),
			);
			for (const m of activeTeam.members || []) {
				const poblado = typeof (m as any).userId === "object" ? (m as any).userId : null;
				add(poblado?._id || (m.userId as string), nombre(poblado) || nombre(m as any));
			}
		}
		add(authUser?._id || authUser?.id, nombre(authUser));
		return nombrarCuentasPjn(cuentas, (id) => (id ? nombres.get(String(id)) || null : null));
	}, [cuentas, activeTeam, authUser]);
}
