/**
 * Casos de liquidación previsional sueltos (venta por caso, sin suscripción; prueba del 23/12/2026).
 * Un caso = haber de caja, haber reajustado y retroactivo del mismo caso. Se gasta cuando el cálculo da el resultado;
 * el mismo caso se recalcula sin costo unos días (`diasVariantes`) y después gasta otro. El pago es por un enlace de
 * Stripe y la acreditación la hace el equipo de Law Analytics (hub: services/previsionalCreditosService.js).
 */
import { useEffect, useRef } from "react";

import { Alert, Box, Button, Stack, Typography } from "@mui/material";
import { Calculator } from "iconsax-react";

import type { CasosSueltos, PaqueteCasos } from "api/anses";
import useCasosPrevisionales from "hooks/useCasosPrevisionales";
import McpSectionShell from "sections/mcp/McpSectionShell";

const plural = (n: number) => `${n} ${n === 1 ? "caso" : "casos"}`;
const usd = (n: number) => `USD ${Number.isInteger(n) ? n : n.toFixed(2)}`;
const fecha = (v: string) => new Date(v).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });

/** Enlace de pago del paquete, con la referencia de la cuenta para acreditar sin pedirle datos al comprador. */
export const urlDePago = (p: PaqueteCasos, ref?: string): string => {
	if (!ref) return p.url;
	try {
		const u = new URL(p.url);
		u.searchParams.set("client_reference_id", ref);
		return u.toString();
	} catch {
		return p.url;
	}
};

export const hayOferta = (c?: CasosSueltos | null): boolean => !!c?.vender && !!c?.paquetes?.length;

/** Botones de compra, uno por paquete. No muestra nada si la venta de casos está cerrada. */
export const CasosOferta = ({ casos, compacto = false }: { casos?: CasosSueltos | null; compacto?: boolean }) => {
	if (!hayOferta(casos)) return null;
	return (
		<Stack spacing={1} data-testid="casos-oferta">
			<Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
				{casos!.paquetes!.map((p) => (
					<Button
						key={p.casos}
						variant="outlined"
						size={compacto ? "small" : "medium"}
						href={urlDePago(p, casos!.ref)}
						target="_blank"
						rel="noopener noreferrer"
						sx={{ textTransform: "none" }}
					>
						{plural(p.casos)} · {usd(p.precioUsd)}
					</Button>
				))}
			</Stack>
			<Typography variant="caption" color="text.secondary">
				Pago único, sin suscripción. Los casos se acreditan en tu cuenta dentro del día hábil y vencen a los 12 meses.
			</Typography>
		</Stack>
	);
};

/** Texto de cómo se gasta un caso. */
export const reglaCasos = (dias: number) =>
	`Un caso cubre el haber de caja, el haber reajustado y el retroactivo del mismo caso. Lo podés recalcular sin costo durante ${dias} días; después, actualizarlo usa otro caso.`;

/**
 * Aviso en las pantallas de cálculo para quien calcula con casos sueltos (sin el pack): cuántos le quedan y qué gasta.
 * `refresco` cambia cuando termina un cálculo, para volver a leer el saldo.
 */
export const CasosPrevisionalesAviso = ({ refresco }: { refresco?: unknown }) => {
	const { casos, packActivo, refrescar } = useCasosPrevisionales();
	const montado = useRef(false);
	useEffect(() => {
		// La primera lectura la hace el hook; después, una por cada cambio de `refresco`.
		if (montado.current) refrescar();
		else montado.current = true;
	}, [refresco, refrescar]);
	if (!casos || packActivo || !(casos.acceso || casos.saldo > 0)) return null;
	return (
		<Alert severity={casos.saldo > 0 ? "info" : "warning"} data-testid="casos-aviso">
			{casos.saldo > 0
				? `Te ${casos.saldo === 1 ? "queda" : "quedan"} ${plural(casos.saldo)} de liquidación previsional. Calcular un caso nuevo usa 1. `
				: "No te quedan casos de liquidación previsional: solo podés recalcular los que ya pagaste. "}
			{reglaCasos(casos.diasVariantes)}
		</Alert>
	);
};

/** Tarjeta de Suscripción: saldo y compra. Visible con saldo, con acceso o con la venta de casos abierta. */
const CasosPrevisionalesSection = () => {
	const { casos } = useCasosPrevisionales();
	if (!casos || !(casos.saldo > 0 || casos.acceso || hayOferta(casos))) return null;
	return (
		<Box data-testid="casos-previsionales-section" sx={{ minWidth: 0 }}>
			<McpSectionShell
				eyebrow="Pago por caso"
				title="Casos de liquidación previsional"
				subtitle="Haber de caja, haber reajustado y retroactivo, sin suscripción"
				icon={<Calculator size={18} variant="Bulk" />}
			>
				<Stack spacing={1.5}>
					<Box>
						<Typography variant="body2" sx={{ fontWeight: 600 }} data-testid="casos-saldo">
							{casos.saldo > 0 ? `Tenés ${plural(casos.saldo)} disponibles` : "No tenés casos disponibles"}
						</Typography>
						{casos.saldo > 0 && casos.venceEl && (
							<Typography variant="caption" color="text.secondary" component="div">
								El vencimiento más próximo es el {fecha(casos.venceEl)}.
							</Typography>
						)}
					</Box>
					<Typography variant="caption" color="text.secondary">
						{reglaCasos(casos.diasVariantes)} No incluye Mi ANSES ni la actualización automática.
					</Typography>
					<CasosOferta casos={casos} compacto />
				</Stack>
			</McpSectionShell>
		</Box>
	);
};

export default CasosPrevisionalesSection;
