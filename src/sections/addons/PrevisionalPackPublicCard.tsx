/**
 * «Pack Previsional» en la página pública de planes (/plans), para visitantes y usuarios.
 *
 * Se muestra solo si el hub lo informa disponible: interruptor de venta encendido (panel admin → Credenciales →
 * Mi ANSES → Configuración) y precio en Stripe. Con la venta cerrada no aparece para nadie en esta página; quien ya
 * tiene el pack lo gestiona desde Cuenta → Suscripción (PrevisionalPackSection).
 */

import { useNavigate } from "react-router-dom";
import { Box, Button, Stack, Typography } from "@mui/material";
import { SecurityUser, TickCircle } from "iconsax-react";

import useAuth from "hooks/useAuth";
import { usePublicAddons } from "hooks/usePublicAddons";
import McpSectionShell from "sections/mcp/McpSectionShell";
import { formatMonthlyPrice } from "utils/mcpBannerCopy";

const BRAND_BLUE = "#3A7BFF";
export const PREVISIONAL_PACK_ANCHOR = "pack-previsional";
const RUTA_SUSCRIPCION = "/apps/profiles/account/subscription";

// Respaldo si el hub no manda el contenido del pack (se edita en el panel admin: Credenciales → Mi ANSES → Oferta del pack).
const SUBTITULO_RESPALDO = "Mi ANSES de tus clientes y cálculos previsionales";
const BENEFICIOS = [
	"Cálculos de haber de caja, haber reajustado y retroactivo: 30 casos por mes y 10 cálculos guardados más por bloque",
	"Expedientes administrativos de ANSES con sus archivos digitales",
	"Historia laboral y beneficios de cada cliente",
	"Recibos de haberes mes a mes, con su PDF",
	"Seguimiento automático y aviso por correo ante novedades",
];

const PrevisionalPackPublicCard = () => {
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
		<Box id={PREVISIONAL_PACK_ANCHOR} data-testid="previsional-pack-publico" sx={{ scrollMarginTop: 96, minWidth: 0 }}>
			<McpSectionShell eyebrow="Add-on" title="Pack Previsional" subtitle={SUBTITULO} icon={<SecurityUser size={18} variant="Bulk" />}>
				<Stack spacing={1.75}>
					<Stack direction="row" spacing={1.5} alignItems="center">
						<Box sx={{ minWidth: 0, flex: 1 }}>
							<Typography variant="body2" sx={{ fontWeight: 600 }}>
								Mi ANSES en cada carpeta
							</Typography>
							<Typography variant="caption" color="text.secondary">
								{porBloque ? `${porBloque} clientes por bloque · ` : ""}con la Clave de la Seguridad Social de cada cliente
							</Typography>
							{bloque?.casosPorMes ? (
								<Typography variant="caption" color="text.secondary" component="div" data-testid="previsional-pack-publico-calculos">
									Cálculos: {bloque.casosPorMes} casos por mes y {bloque.calculosGuardados ?? 10} guardados más por bloque
								</Typography>
							) : null}
						</Box>
						<Typography sx={{ fontWeight: 700, color: BRAND_BLUE, whiteSpace: "nowrap" }}>{precio}</Typography>
					</Stack>

					<Box
						component="ul"
						sx={{
							m: 0,
							p: 0,
							listStyle: "none",
							display: "grid",
							gap: 0.75,
							columnGap: 2,
							gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
						}}
					>
						{incluye.map((t) => (
							<Stack key={t} component="li" direction="row" spacing={0.75} alignItems="flex-start">
								<TickCircle size={15} variant="Bulk" color={BRAND_BLUE} style={{ flexShrink: 0, marginTop: 2 }} />
								<Typography variant="body2" color="text.secondary">
									{t}
								</Typography>
							</Stack>
						))}
					</Box>

					<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ xs: "stretch", sm: "center" }}>
						<Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
							Se suma a los planes Estándar, Pro o Premium. Podés agregar o quitar bloques cuando quieras.
						</Typography>
						<Button
							variant="contained"
							disableElevation
							data-testid="previsional-pack-publico-cta"
							onClick={() => navigate(isLoggedIn ? RUTA_SUSCRIPCION : "/register?source=previsional_pack&plan=standard")}
							sx={{ textTransform: "none", fontWeight: 600, whiteSpace: "nowrap" }}
						>
							{isLoggedIn ? "Ver el pack en mi suscripción" : "Crear cuenta"}
						</Button>
					</Stack>
				</Stack>
			</McpSectionShell>
		</Box>
	);
};

export default PrevisionalPackPublicCard;
