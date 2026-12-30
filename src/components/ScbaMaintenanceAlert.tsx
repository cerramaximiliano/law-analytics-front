/**
 * Banner contextual que avisa al usuario que el portal SCBA no responde, o que responde pero está rechazando buena
 * parte de los ingresos. Se monta en páginas/modales donde el usuario podría intentar conectar credenciales o
 * sincronizar — fuera de esos contextos no aparece. La caída manda: si hay las dos cosas, se muestra la caída.
 */

import PortalStatusAlert from "components/PortalStatusAlert";
import { useScbaSiteStatus } from "hooks/useScbaSiteStatus";

interface ScbaMaintenanceAlertProps {
	compact?: boolean;
	/** Qué acción está bloqueada en este contexto con el portal caído. */
	contextHint?: string;
	/** Texto cuando el portal responde pero falla el ingreso (en ese caso no hay acciones bloqueadas). */
	incidentHint?: string;
	defaultExpanded?: boolean;
	sx?: object;
}

const INCIDENT_HINT =
	"El ingreso al portal de la SCBA está fallando de a ratos. Tus causas se van a actualizar solas cuando se normalice; no hace falta que hagas nada.";

const ScbaMaintenanceAlert = ({ contextHint, incidentHint = INCIDENT_HINT, ...rest }: ScbaMaintenanceAlertProps) => {
	const { isDown, lastTransitionAt, message, hasPortalIncident, portalIncidentSince } = useScbaSiteStatus();

	if (isDown) {
		return (
			<PortalStatusAlert
				title="Portal de la SCBA no disponible"
				sinceLabel="Caído desde"
				since={lastTransitionAt}
				message={message}
				contextHint={contextHint}
				{...rest}
			/>
		);
	}
	if (hasPortalIncident) {
		return (
			<PortalStatusAlert
				title="Portal de la SCBA con problemas de acceso"
				sinceLabel="Desde"
				since={portalIncidentSince}
				contextHint={incidentHint}
				{...rest}
			/>
		);
	}
	return null;
};

export default ScbaMaintenanceAlert;
