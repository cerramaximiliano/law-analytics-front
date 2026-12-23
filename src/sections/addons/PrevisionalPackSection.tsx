/**
 * Add-on «Pack Previsional» (previsional_pack): seguimiento de Mi ANSES con cupo de clientes y cálculos
 * previsionales. Se muestra en Cuenta → Suscripción y en la página de planes.
 *
 * Aparece solo si hay algo que mostrar: la cuenta lo tiene activo (comprado u otorgado) o está a la venta.
 * La contratación desde la app todavía no existe: sin pack y con la venta abierta se informa el precio y
 * se deriva a soporte.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Box, LinearProgress, Stack, Typography } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import { InfoCircle, SecurityUser, TickCircle } from "iconsax-react";

import { getPackCompra, getPrevisionalPack, type AnsesPack, type PackCompra } from "api/anses";
import PrevisionalPackManager from "./PrevisionalPackManager";
import PackClientesLista from "./PackClientesLista";
import { usePublicAddons } from "hooks/usePublicAddons";
import McpSectionShell from "sections/mcp/McpSectionShell";
import { formatMonthlyPrice } from "utils/mcpBannerCopy";

const BRAND_BLUE = "#3A7BFF";
export const PREVISIONAL_PACK_NAME = "Pack Previsional";

export const isPrevisionalPackVisible = (pack: AnsesPack | null) => !!pack && (pack.activo || pack.enVenta);

// Respaldo si el hub no manda el contenido del pack (se edita en el panel admin: Credenciales → Mi ANSES → Oferta del pack).
const SUBTITULO_RESPALDO = "Mi ANSES de tus clientes y cálculos previsionales";
const BENEFICIOS = [
	"Cálculos de haber de caja, haber reajustado y retroactivo",
	"Expedientes administrativos de ANSES con sus archivos digitales",
	"Historia laboral y beneficios de cada cliente",
	"Recibos de haberes mes a mes, con su PDF",
	"Seguimiento automático y aviso por correo ante novedades",
];

const diaMes = (v: string) =>
	new Date(v).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });

const PrevisionalPackSection = () => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const [pack, setPack] = useState<AnsesPack | null>(null);
	const { addons } = usePublicAddons();

	const [compra, setCompra] = useState<PackCompra | null>(null);
	const vivo = useRef(true);

	const cargar = useCallback(async () => {
		// Estado del pack y datos de compra, cada uno fail-soft: sin el primero la sección no se muestra,
		// sin el segundo se muestra sin el selector de bloques.
		const [p, c] = await Promise.all([getPrevisionalPack().catch(() => null), getPackCompra().catch(() => null)]);
		if (!vivo.current) return;
		setPack(p);
		setCompra(c);
	}, []);

	useEffect(() => {
		vivo.current = true;
		cargar();
		return () => {
			vivo.current = false;
		};
	}, [cargar]);

	// Visible con el pack activo, en venta, o para quien puede comprarlo con la venta cerrada (admin o cuenta de prueba).
	if (!pack || !(isPrevisionalPackVisible(pack) || !!compra?.purchaseBypass)) return null;
	const gestionable =
		!!compra && (compra.canIncrease || compra.canDecrease || !!compra.eligibilityReason || compra.blocks.scheduled !== null);

	const publico = addons.find((a) => String(a.key) === "previsional_pack");
	const precio = publico?.priceMonthly != null ? formatMonthlyPrice(publico.priceMonthly, publico.currency) : null;
	const porBloque = pack.clientesPorBloque;
	const SUBTITULO = publico?.subtitle || SUBTITULO_RESPALDO;
	const incluye = publico?.incluye?.length ? publico.incluye : BENEFICIOS;
	const b = pack.bloques;
	const totalBloques = b?.total ?? Math.round(pack.maxClientes / (porBloque || 1));
	const origen = pack.deEquipo
		? "Es el Pack Previsional del dueño de tu equipo: los cálculos y su cupo de casos son compartidos."
		: !b
		? null
		: b.comprados && b.otorgados
		? `${b.comprados} en tu suscripción y ${b.otorgados} otorgado${b.otorgados === 1 ? "" : "s"} por Law Analytics.`
		: b.otorgados
		? "Otorgado por Law Analytics, sin cargo."
		: "Incluido en tu suscripción.";
	const uso = pack.maxClientes ? Math.min(100, Math.round((pack.usados / pack.maxClientes) * 100)) : 0;
	const verde = theme.palette.success.main;

	return (
		<Box data-testid="previsional-pack-section" sx={{ minWidth: 0 }}>
			<McpSectionShell eyebrow="Add-on" title={PREVISIONAL_PACK_NAME} subtitle={SUBTITULO} icon={<SecurityUser size={18} variant="Bulk" />}>
				{/* Misma estructura que el panel de Conectores de IA (McpAddonCard variant="panel"). */}
				<Stack spacing={1.75} data-testid="previsional-pack">
					<Stack direction="row" spacing={1.5} alignItems="center">
						<Box sx={{ minWidth: 0, flex: 1 }}>
							<Typography variant="body2" sx={{ fontWeight: 600 }}>
								Mi ANSES en cada carpeta
							</Typography>
							<Typography variant="caption" color="text.secondary">
								{porBloque} clientes por bloque · con la Clave de la Seguridad Social de cada cliente
							</Typography>
							{(pack.calculos || publico?.block) && (
								<Typography variant="caption" color="text.secondary" component="div" data-testid="previsional-pack-calculos">
									Cálculos: {pack.calculos?.casosPorBloque ?? (publico?.block as { casosPorMes?: number } | undefined)?.casosPorMes ?? 30}{" "}
									casos por mes y{" "}
									{pack.calculos?.guardadosPorBloque ??
										(publico?.block as { calculosGuardados?: number } | undefined)?.calculosGuardados ??
										10}{" "}
									guardados más por bloque
								</Typography>
							)}
						</Box>
						{!pack.activo && precio && <Typography sx={{ fontWeight: 700, color: BRAND_BLUE, whiteSpace: "nowrap" }}>{precio}</Typography>}
					</Stack>

					{!pack.activo && (
						<Box
							component="ul"
							sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 0.75, columnGap: 2, gridTemplateColumns: "1fr" }}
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
					)}

					{pack.activo ? (
						<>
							<Stack spacing={0.75}>
								<Box
									sx={{
										display: "inline-flex",
										alignItems: "center",
										gap: 0.75,
										alignSelf: "flex-start",
										px: 1,
										py: 0.25,
										borderRadius: 10,
										bgcolor: alpha(verde, isDark ? 0.18 : 0.1),
										border: `1px solid ${alpha(verde, isDark ? 0.4 : 0.28)}`,
									}}
								>
									<Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: verde }} />
									<Typography sx={{ fontSize: "0.72rem", fontWeight: 600, color: verde, lineHeight: 1.6 }}>
										Activo · {totalBloques} bloque{totalBloques === 1 ? "" : "s"}
									</Typography>
								</Box>
								{origen && (
									<Stack direction="row" spacing={0.75} alignItems="flex-start" sx={{ color: "text.secondary" }}>
										<Box sx={{ flexShrink: 0, mt: "1px", display: "flex" }}>
											<InfoCircle size={16} variant="Bulk" />
										</Box>
										<Typography variant="body2" color="text.secondary">
											{origen} La clave de cada cliente se vincula desde su carpeta, en Información General → Etapa previa.
										</Typography>
									</Stack>
								)}
							</Stack>
							<Box>
								<Stack direction="row" justifyContent="space-between" alignItems="baseline">
									<Typography variant="caption" color="text.secondary">
										Clientes con Mi ANSES vinculado
									</Typography>
									<Typography variant="body2" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
										{pack.usados} de {pack.maxClientes}
									</Typography>
								</Stack>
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
								{pack.disponibles === 0 && (
									<Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
										Ya usaste todos los lugares: para sumar clientes hace falta otro bloque.
									</Typography>
								)}
								{!!pack.clientes?.length && (
									<Box sx={{ mt: 0.75 }}>
										<PackClientesLista clientes={pack.clientes} />
									</Box>
								)}
							</Box>
							{pack.calculos && (
								<Box data-testid="pack-casos-mes">
									<Stack direction="row" justifyContent="space-between" alignItems="baseline">
										<Typography variant="caption" color="text.secondary">
											Casos calculados {pack.calculos.casos.desde ? `desde el ${diaMes(pack.calculos.casos.desde)}` : "este mes"}
										</Typography>
										<Typography variant="body2" sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
											{pack.calculos.casos.usados} de {pack.calculos.casos.limite}
										</Typography>
									</Stack>
									<LinearProgress
										variant="determinate"
										value={
											pack.calculos.casos.limite
												? Math.min(100, Math.round((pack.calculos.casos.usados / pack.calculos.casos.limite) * 100))
												: 0
										}
										sx={{
											mt: 0.5,
											height: 6,
											borderRadius: 3,
											bgcolor: alpha(BRAND_BLUE, 0.12),
											"& .MuiLinearProgress-bar": { bgcolor: BRAND_BLUE },
										}}
									/>
									<Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
										Tu mes de cálculos empieza el día en que contrataste el pack: se renueva el {diaMes(pack.calculos.casos.renuevaEl)}.
										Recalcular un caso que ya calculaste en el período no suma. Además, el pack suma {pack.calculos.guardadosExtra} cálculos
										previsionales guardados al límite de tu plan.
									</Typography>
								</Box>
							)}
						</>
					) : (
						!gestionable && (
							<Stack direction="row" spacing={0.75} alignItems="flex-start" sx={{ color: "text.secondary" }}>
								<Box sx={{ flexShrink: 0, mt: "1px", display: "flex" }}>
									<InfoCircle size={16} variant="Bulk" />
								</Box>
								<Typography variant="body2" color="text.secondary">
									Se suma a tu plan Estándar, Pro o Premium. Para contratarlo, escribinos a soporte@lawanalytics.app.
								</Typography>
							</Stack>
						)
					)}

					{gestionable && compra && !pack.deEquipo && <PrevisionalPackManager compra={compra} onChanged={cargar} />}
				</Stack>
			</McpSectionShell>
		</Box>
	);
};

export default PrevisionalPackSection;
