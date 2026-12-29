// Etapa administrativa sin ninguna carpeta todavía (29/12/2026): en lugar de un vacío, las dos formas de empezar.
// El seguimiento automático es el Pack Previsional (se ofrece con su precio si está a la venta); la carga manual está
// en cualquier plan. Las dos terminan en una carpeta.
import React from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Button, Chip, Stack, Typography, useTheme } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { DocumentText1, SecurityUser, TickCircle } from "iconsax-react";

import { usePublicAddons } from "hooks/usePublicAddons";
import { BRAND_BLUE } from "themes/dashboardTokens";
import { formatMonthlyPrice } from "utils/mcpBannerCopy";
import type { AnsesPack } from "api/anses";

const RUTA_SUSCRIPCION = "/apps/profiles/account/subscription";

const AUTOMATICO = [
	"Expedientes administrativos con sus archivos",
	"Beneficios, historia laboral y recibos de haberes",
	"Revisión semanal y aviso por correo ante novedades",
];
const MANUAL = [
	"Expedientes y beneficios con sus datos y fechas",
	"Documentos adjuntos en la carpeta",
	"Resultado favorable o desfavorable",
];

const Lista = ({ items }: { items: string[] }) => (
	<Stack component="ul" spacing={0.75} sx={{ listStyle: "none", p: 0, m: 0 }}>
		{items.map((t) => (
			<Stack component="li" key={t} direction="row" spacing={1} alignItems="flex-start">
				<Box sx={{ color: "success.main", mt: "2px", flexShrink: 0, display: "flex" }}>
					<TickCircle size={16} variant="Bold" />
				</Box>
				<Typography variant="body2" color="text.secondary">
					{t}
				</Typography>
			</Stack>
		))}
	</Stack>
);

interface Props {
	pack: AnsesPack | null;
	onAgregar: (tipo: "manual" | "anses") => void;
}

const EtapaVacia = ({ pack, onAgregar }: Props) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const { addons } = usePublicAddons();
	const oferta = addons.find((a) => String(a.key) === "previsional_pack");
	const enVenta = oferta?.available === true && oferta.priceMonthly != null;
	const precio = enVenta ? formatMonthlyPrice(oferta!.priceMonthly as number, oferta!.currency) : null;
	const porBloque = (oferta?.block as { clientesAnses?: number } | undefined)?.clientesAnses || pack?.clientesPorBloque;
	const conPack = !!pack?.activo;

	const tarjeta = {
		flex: 1,
		minWidth: 0,
		p: 2.5,
		borderRadius: 2,
		border: `1px solid ${theme.palette.divider}`,
		display: "flex",
		flexDirection: "column",
		gap: 1.5,
	} as const;

	return (
		<Box sx={{ p: { xs: 2, md: 3 } }} data-testid="etapa-vacia">
			<Box sx={{ maxWidth: 560, mb: 2.5 }}>
				<Typography sx={{ fontWeight: 600, fontSize: "1.05rem" }}>Todavía no hay trámites administrativos</Typography>
				<Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
					Acá vas a ver juntas todas las carpetas con un trámite ante ANSES. Cada trámite queda en una carpeta, nueva o que ya tengas.
				</Typography>
			</Box>
			<Stack direction={{ xs: "column", md: "row" }} spacing={2} alignItems="stretch">
				<Box
					sx={{ ...tarjeta, borderColor: alpha(BRAND_BLUE, isDark ? 0.4 : 0.25), bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.03) }}
					data-testid="etapa-vacia-pack"
				>
					<Stack direction="row" spacing={1.25} alignItems="center">
						<Box sx={{ color: BRAND_BLUE, display: "flex" }}>
							<SecurityUser size={24} variant="Bulk" />
						</Box>
						<Typography sx={{ fontWeight: 600, flex: 1, minWidth: 0 }}>Seguimiento automático de Mi ANSES</Typography>
						<Chip size="small" label="Pack Previsional" sx={{ fontWeight: 600, flexShrink: 0 }} />
					</Stack>
					<Typography variant="body2" color="text.secondary">
						Vinculás la Clave de la Seguridad Social de cada cliente y lo leemos por vos.
					</Typography>
					<Lista items={AUTOMATICO} />
					<Box sx={{ mt: "auto", pt: 1 }}>
						{conPack ? (
							<>
								<Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
									{pack!.deEquipo ? "Tu equipo tiene el pack" : "Ya tenés el pack"} · {pack!.disponibles}{" "}
									{pack!.disponibles === 1 ? "lugar disponible" : "lugares disponibles"}
								</Typography>
								<Button variant="contained" disableElevation onClick={() => onAgregar("anses")} data-testid="etapa-vacia-vincular">
									Vincular un cliente
								</Button>
							</>
						) : enVenta ? (
							<>
								<Typography variant="body2" sx={{ mb: 1 }}>
									<strong>{precio}</strong>
									{porBloque ? ` · ${porBloque} clientes por bloque, sobre cualquier plan pago` : " · sobre cualquier plan pago"}
								</Typography>
								<Button
									variant="contained"
									disableElevation
									component={RouterLink}
									to={RUTA_SUSCRIPCION}
									data-testid="etapa-vacia-ver-pack"
								>
									Ver el Pack Previsional
								</Button>
							</>
						) : (
							<Typography variant="caption" color="text.secondary">
								Va a estar disponible pronto. Si te interesa, escribinos a soporte@lawanalytics.app.
							</Typography>
						)}
					</Box>
				</Box>

				<Box sx={tarjeta} data-testid="etapa-vacia-manual">
					<Stack direction="row" spacing={1.25} alignItems="center">
						<Box sx={{ color: "text.secondary", display: "flex" }}>
							<DocumentText1 size={24} variant="Bulk" />
						</Box>
						<Typography sx={{ fontWeight: 600, flex: 1, minWidth: 0 }}>Carga manual</Typography>
						<Chip size="small" variant="outlined" label="En cualquier plan" sx={{ flexShrink: 0 }} />
					</Stack>
					<Typography variant="body2" color="text.secondary">
						Cargás vos el expediente o el beneficio de ANSES en la carpeta.
					</Typography>
					<Lista items={MANUAL} />
					<Box sx={{ mt: "auto", pt: 1 }}>
						<Button variant="outlined" onClick={() => onAgregar("manual")} data-testid="etapa-vacia-cargar">
							Cargar un trámite
						</Button>
					</Box>
				</Box>
			</Stack>
		</Box>
	);
};

export default EtapaVacia;
