import { Alert, Link, Typography } from "@mui/material";

// Aviso sobre las condiciones de uso de la MEV (2/12/2026). La ayuda oficial del portal
// (mev.scba.gov.ar/Ayuda.asp) dice que los usuarios son para personas y no para sistemas
// informáticos ni agentes de IA, y que el mal uso genera el bloqueo del usuario. Nuestra
// integración consulta la MEV automáticamente con el usuario del abogado, así que el aviso
// va en todo formulario donde se carga esa credencial: Perfil → Integraciones (cuenta única
// y cuentas del estudio), vincular una causa y el asistente de alta de carpetas.

export const MEV_HELP_URL = "https://mev.scba.gov.ar/Ayuda.asp";

interface MevUsageNoticeProps {
	compact?: boolean;
}

const MevUsageNotice = ({ compact = false }: MevUsageNoticeProps) => (
	<Alert severity="warning" sx={{ "& .MuiAlert-message": { fontSize: compact ? "0.74rem" : "0.78rem" } }}>
		<Typography component="span" sx={{ fontSize: "inherit", fontWeight: 600, display: "block", mb: 0.25 }}>
			Antes de conectar tu usuario de la MEV
		</Typography>
		La{" "}
		<Link href={MEV_HELP_URL} target="_blank" rel="noopener noreferrer" sx={{ fontSize: "inherit" }}>
			ayuda del portal MEV
		</Link>{" "}
		indica que sus usuarios son para uso de personas y no de sistemas informáticos, y que el mal uso puede generar el bloqueo del usuario.
		Esta integración consulta la MEV automáticamente con tu usuario, así que al conectarlo asumís ese riesgo. Si preferís no conectarlo,
		podés cargar tus causas de Provincia a mano o traerlas desde el portal de Notificaciones de la SCBA (Integraciones → SCBA).
	</Alert>
);

export default MevUsageNotice;
