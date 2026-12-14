/**
 * Add-on «Pack Previsional» (previsional_pack): seguimiento de Mi ANSES con cupo de clientes y cálculos
 * previsionales. Se muestra en Cuenta → Suscripción y en la página de planes.
 *
 * Aparece solo si hay algo que mostrar: la cuenta lo tiene activo (comprado u otorgado) o está a la venta.
 * La contratación desde la app todavía no existe: sin pack y con la venta abierta se informa el precio y
 * se deriva a soporte.
 */

import { useEffect, useState } from "react";
import { Box, Grid, LinearProgress, Stack, Typography } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import { SecurityUser } from "iconsax-react";

import { getPrevisionalPack, type AnsesPack } from "api/anses";
import { usePublicAddons } from "hooks/usePublicAddons";
import McpSectionShell from "sections/mcp/McpSectionShell";

const BRAND_BLUE = "#3A7BFF";
export const PREVISIONAL_PACK_NAME = "Pack Previsional";

export const isPrevisionalPackVisible = (pack: AnsesPack | null) => !!pack && (pack.activo || pack.enVenta);

const precioTexto = (monto: number | null | undefined, moneda: string | undefined) =>
	monto == null ? null : `${(moneda || "usd").toUpperCase()} ${monto.toLocaleString("es-AR")} por mes`;

interface Props {
	/** "cuenta": dentro de la grilla de Cuenta → Suscripción. "planes": bloque suelto en la página de planes. */
	variant?: "cuenta" | "planes";
}

const PrevisionalPackSection = ({ variant = "cuenta" }: Props) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const [pack, setPack] = useState<AnsesPack | null>(null);
	const { addons } = usePublicAddons();

	useEffect(() => {
		let vivo = true;
		(async () => {
			try {
				const p = await getPrevisionalPack();
				if (vivo) setPack(p);
			} catch {
				if (vivo) setPack(null); // fail-soft: la sección no se muestra
			}
		})();
		return () => {
			vivo = false;
		};
	}, []);

	if (!isPrevisionalPackVisible(pack) || !pack) return null;

	const publico = addons.find((a) => String(a.key) === "previsional_pack");
	const precio = precioTexto(publico?.priceMonthly, publico?.currency);
	const porBloque = pack.clientesPorBloque;
	const b = pack.bloques;
	const origen = !b
		? ""
		: b.comprados && b.otorgados
		? `${b.comprados} contratado(s) y ${b.otorgados} otorgado(s)`
		: b.otorgados
		? "otorgado por Law Analytics, sin cargo"
		: "en tu suscripción";
	const uso = pack.maxClientes ? Math.min(100, Math.round((pack.usados / pack.maxClientes) * 100)) : 0;

	const cuerpo = (
		<McpSectionShell
			eyebrow="Add-on"
			title={PREVISIONAL_PACK_NAME}
			subtitle={`Mi ANSES de tus clientes y cálculos previsionales · ${porBloque} clientes por bloque`}
			icon={<SecurityUser size={18} variant="Bulk" />}
			rightSlot={
				pack.activo ? (
					<Box
						sx={{
							display: "inline-flex",
							alignItems: "center",
							gap: 0.5,
							px: 0.75,
							py: 0.375,
							borderRadius: 0.625,
							bgcolor: alpha(theme.palette.success.main, isDark ? 0.16 : 0.1),
							border: `1px solid ${alpha(theme.palette.success.main, isDark ? 0.32 : 0.22)}`,
						}}
					>
						<Box sx={{ width: 5, height: 5, borderRadius: "50%", bgcolor: "success.main" }} />
						<Typography
							sx={{
								fontSize: "0.62rem",
								fontWeight: 600,
								color: "success.main",
								letterSpacing: "0.04em",
								textTransform: "uppercase",
								lineHeight: 1,
							}}
						>
							Activo
						</Typography>
					</Box>
				) : undefined
			}
		>
			<Stack spacing={1.5} data-testid="previsional-pack">
				{pack.activo ? (
					<>
						<Stack direction={{ xs: "column", sm: "row" }} spacing={{ xs: 1, sm: 4 }}>
							<Box>
								<Typography variant="caption" color="text.secondary">
									Bloques
								</Typography>
								<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
									{b?.total ?? Math.round(pack.maxClientes / (porBloque || 1))}
								</Typography>
								{origen && (
									<Typography variant="caption" color="text.secondary">
										{origen}
									</Typography>
								)}
							</Box>
							<Box sx={{ flex: 1, minWidth: 0 }}>
								<Typography variant="caption" color="text.secondary">
									Clientes con Mi ANSES vinculado
								</Typography>
								<Typography variant="subtitle1" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
									{pack.usados} de {pack.maxClientes}
								</Typography>
								<LinearProgress
									variant="determinate"
									value={uso}
									sx={{
										mt: 0.5,
										height: 6,
										borderRadius: 3,
										bgcolor: alpha(BRAND_BLUE, 0.12),
										"& .MuiLinearProgress-bar": { bgcolor: BRAND_BLUE },
									}}
								/>
							</Box>
						</Stack>
						<Typography variant="body2" color="text.secondary">
							La clave de cada cliente se vincula desde su carpeta, en Información General → Etapa previa.
							{pack.disponibles === 0 ? " Ya usaste todos los lugares: para sumar clientes hace falta otro bloque." : ""}
						</Typography>
					</>
				) : (
					<>
						<Typography variant="body2">
							Seguimiento de Mi ANSES de tus clientes (expedientes administrativos, historia laboral, beneficios y recibos de haberes) y
							cálculos previsionales. Cada bloque incluye {porBloque} clientes.
						</Typography>
						{precio && (
							<Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
								{precio} por bloque
							</Typography>
						)}
						<Typography variant="body2" color="text.secondary">
							Disponible sobre los planes Estándar, Pro y Premium. Para sumarlo, escribinos a soporte@lawanalytics.app.
						</Typography>
					</>
				)}
			</Stack>
		</McpSectionShell>
	);

	return variant === "cuenta" ? (
		<Grid item xs={12}>
			{cuerpo}
		</Grid>
	) : (
		<Box sx={{ mt: { xs: 2, md: 3 } }}>{cuerpo}</Box>
	);
};

export default PrevisionalPackSection;
