/**
 * Banner contextual que avisa al usuario que el portal de la MEV no responde. Se monta donde se conecta la cuenta MEV o
 * se agrega una causa de Buenos Aires — fuera de esos contextos no aparece.
 *
 * No bloquea nada: con el portal caído la credencial se guarda igual y se valida cuando vuelve.
 */

import PortalStatusAlert from "components/PortalStatusAlert";
import { useMevSiteStatus } from "hooks/useMevSiteStatus";

/** Al agregar una causa de Buenos Aires. */
export const MEV_CAIDA_HINT = "Podés agregar la causa igual: la vamos a consultar cuando el portal vuelva.";

interface MevMaintenanceAlertProps {
	compact?: boolean;
	contextHint?: string;
	sx?: object;
}

const MevMaintenanceAlert = (props: MevMaintenanceAlertProps) => {
	const { isDown, lastTransitionAt } = useMevSiteStatus();
	if (!isDown) return null;
	return <PortalStatusAlert title="Portal de la MEV no disponible" sinceLabel="Caído desde" since={lastTransitionAt} {...props} />;
};

export default MevMaintenanceAlert;
