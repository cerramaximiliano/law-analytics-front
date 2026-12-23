/**
 * «Pack Previsional» en la página pública de planes (/plans), para visitantes y usuarios.
 *
 * Se muestra solo si el hub lo informa disponible: interruptor de venta encendido (panel admin → Credenciales →
 * Mi ANSES → Configuración) y precio en Stripe. Con la venta cerrada no aparece para nadie en esta página; quien ya
 * tiene el pack lo gestiona desde Cuenta → Suscripción (PrevisionalPackSection).
 */

import { useNavigate } from "react-router-dom";
import { Box, Button, Typography } from "@mui/material";
import { SecurityUser } from "iconsax-react";

import useAuth from "hooks/useAuth";
import { usePublicAddons } from "hooks/usePublicAddons";
import AddonStripCard from "sections/plans/AddonStripCard";
import type { Plan } from "store/reducers/ApiService";
import { formatMonthlyPrice } from "utils/mcpBannerCopy";
import { planNamesList } from "utils/planNames";

export const PREVISIONAL_PACK_ANCHOR = "pack-previsional";
const RUTA_SUSCRIPCION = "/apps/profiles/account/subscription";

// Respaldo si el hub no manda el contenido del pack (se edita en el panel admin: Credenciales → Mi ANSES → Oferta del pack).
const SUBTITULO_RESPALDO = "Mi ANSES de tus clientes y cálculos previsionales";
const BENEFICIOS = [
	"Cálculos de haber de caja, haber reajustado y retroactivo",
	"Expedientes administrativos de ANSES con sus archivos digitales",
	"Historia laboral y beneficios de cada cliente",
	"Recibos de haberes mes a mes, con su PDF",
	"Seguimiento automático y aviso por correo ante novedades",
];

const PrevisionalPackPublicCard = ({ plans }: { plans?: Plan[] }) => {
	const navigate = useNavigate();
	const { isLoggedIn } = useAuth();
	const { addons } = usePublicAddons();

	const pack = addons.find((a) => String(a.key) === "previsional_pack");
	if (!pack || pack.available !== true || pack.priceMonthly == null) return null;

	const precio = formatMonthlyPrice(pack.priceMonthly, pack.currency);
	const bloque = pack.block as { clientesAnses?: number; casosPorMes?: number; calculosGuardados?: number } | undefined;
	const porBloque = bloque?.clientesAnses;
	const SUBTITULO = pack.subtitle || SUBTITULO_RESPALDO;
	const incluye = pack.incluye?.length ? pack.incluye : BENEFICIOS;

	return (
		<Box id={PREVISIONAL_PACK_ANCHOR} data-testid="previsional-pack-publico" sx={{ scrollMarginTop: 96, minWidth: 0, height: "100%" }}>
			<AddonStripCard
				icon={<SecurityUser size={20} variant="Bulk" />}
				title={pack.displayName || "Pack Previsional"}
				price={precio}
				description={SUBTITULO}
				actions={
					<Button
						size="small"
						variant="contained"
						disableElevation
						data-testid="previsional-pack-publico-cta"
						onClick={() =>
							navigate(
								isLoggedIn
									? RUTA_SUSCRIPCION
									: `/register?source=previsional_pack&plan=${encodeURIComponent(pack.requiredPlans[0] || "standard")}`,
							)
						}
						sx={{ textTransform: "none", fontWeight: 600, whiteSpace: "nowrap" }}
					>
						{isLoggedIn ? "Ver el pack en mi suscripción" : "Crear cuenta"}
					</Button>
				}
				details={incluye}
				detailsExtra={
					<>
						<Typography variant="caption" color="text.secondary" component="div">
							{porBloque ? `${porBloque} clientes por bloque · ` : ""}con la Clave de la Seguridad Social de cada cliente
						</Typography>
						{bloque?.casosPorMes ? (
							<Typography variant="caption" color="text.secondary" component="div" data-testid="previsional-pack-publico-calculos">
								Cálculos: {bloque.casosPorMes} casos por mes y {bloque.calculosGuardados ?? 10} guardados más por bloque
							</Typography>
						) : null}
						<Typography variant="caption" color="text.secondary" component="div">
							Se suma al plan {planNamesList(pack.requiredPlans, plans)}. Podés agregar o quitar bloques cuando quieras.
						</Typography>
					</>
				}
			/>
		</Box>
	);
};

export default PrevisionalPackPublicCard;
