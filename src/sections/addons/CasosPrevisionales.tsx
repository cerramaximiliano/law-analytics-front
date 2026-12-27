/**
 * Casos de liquidación previsional sueltos (venta por caso, sin suscripción; prueba del 23/12/2026).
 * Un caso = haber de caja, haber reajustado y retroactivo del mismo caso. Se gasta cuando el cálculo da el resultado;
 * el mismo caso se recalcula sin costo unos días (`diasVariantes`) y después gasta otro. El precio lo define el hub: al
 * elegir un paquete, el hub arma la página de pago de Stripe con el importe vigente, y al volver los casos se acreditan solos
 * (hub: services/previsionalCasosCompraService.js).
 */
import { useEffect, useRef, useState } from "react";

import { Alert, Box, Button, ButtonBase, Stack, Typography } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import { Calculator, TickCircle } from "iconsax-react";

import { comprarCasos, confirmarCompraCasos, irAlPago, type CasosSueltos, type PaqueteCasos } from "api/anses";
import useCasosPrevisionales from "hooks/useCasosPrevisionales";
import McpSectionShell from "sections/mcp/McpSectionShell";

const plural = (n: number) => `${n} ${n === 1 ? "caso" : "casos"}`;
const BRAND_BLUE = "#3A7BFF";
const usd = (n: number) => `USD ${Number.isInteger(n) ? n : n.toFixed(2).replace(".", ",")}`;
/** Precio por caso de un paquete, redondeado a centavos. */
export const porCaso = (p: PaqueteCasos) => Math.round((p.precioUsd / p.casos) * 100) / 100;
const fecha = (v: string) => new Date(v).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });

/** Pide la página de pago de un paquete y lleva a ella. Mientras tanto, `enCurso` dice cuál se está abriendo. */
const useCompra = () => {
	const [enCurso, setEnCurso] = useState<number | null>(null);
	const [error, setError] = useState<string | null>(null);
	const comprar = async (casos: number) => {
		if (enCurso !== null) return;
		setEnCurso(casos);
		setError(null);
		try {
			irAlPago(await comprarCasos(casos));
		} catch (e: any) {
			setError(e?.response?.data?.message || "No se pudo abrir el pago. Probá de nuevo en un momento.");
			setEnCurso(null);
		}
	};
	return { enCurso, error, comprar };
};

export const hayOferta = (c?: CasosSueltos | null): boolean => !!c?.vender && !!c?.paquetes?.length;

/**
 * Compra de casos, un paquete por opción. No muestra nada si la venta de casos está cerrada.
 * `compacto`: botones chicos en línea (aviso del pack). Si no, una opción por columna con el precio por caso.
 */
export const CasosOferta = ({ casos, compacto = false }: { casos?: CasosSueltos | null; compacto?: boolean }) => {
	const theme = useTheme();
	const { enCurso, error, comprar } = useCompra();
	if (!hayOferta(casos)) return null;
	const paquetes = casos!.paquetes!;
	const nota = "Pago único con tarjeta, sin suscripción. Los casos se acreditan al terminar el pago y vencen a los 12 meses.";
	const aviso = error ? (
		<Alert severity="error" data-testid="casos-compra-error">
			{error}
		</Alert>
	) : null;
	if (compacto) {
		return (
			<Stack spacing={1} data-testid="casos-oferta">
				<Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
					{paquetes.map((p) => (
						<Button
							key={p.casos}
							variant="outlined"
							size="small"
							onClick={() => comprar(p.casos)}
							disabled={enCurso !== null}
							sx={{ textTransform: "none" }}
						>
							{enCurso === p.casos ? "Abriendo el pago…" : `${plural(p.casos)} · ${usd(p.precioUsd)}`}
						</Button>
					))}
				</Stack>
				<Typography variant="caption" color="text.secondary">
					{nota}
				</Typography>
				{aviso}
			</Stack>
		);
	}
	const mejor = paquetes.length > 1 ? Math.min(...paquetes.map(porCaso)) : null;
	const isDark = theme.palette.mode === "dark";
	return (
		<Stack spacing={1} data-testid="casos-oferta">
			<Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase" }}>
				Comprar casos
			</Typography>
			<Box
				sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", sm: `repeat(${Math.min(paquetes.length, 3)}, minmax(0, 1fr))` } }}
			>
				{paquetes.map((p) => {
					const destacado = mejor !== null && porCaso(p) === mejor;
					return (
						<ButtonBase
							key={p.casos}
							onClick={() => comprar(p.casos)}
							disabled={enCurso !== null}
							aria-label={`Comprar ${plural(p.casos)} por ${usd(p.precioUsd)}`}
							data-testid="casos-paquete"
							sx={{
								display: "block",
								width: "100%",
								opacity: enCurso !== null && enCurso !== p.casos ? 0.5 : 1,
								textAlign: "left",
								p: 1.5,
								borderRadius: 1.5,
								border: `1px solid ${alpha(BRAND_BLUE, destacado ? 0.55 : isDark ? 0.28 : 0.2)}`,
								bgcolor: destacado ? alpha(BRAND_BLUE, isDark ? 0.12 : 0.05) : "transparent",
								transition: "border-color .15s, background-color .15s",
								"&:hover": { borderColor: BRAND_BLUE, bgcolor: alpha(BRAND_BLUE, isDark ? 0.16 : 0.07) },
								"&:focus-visible": { outline: `2px solid ${BRAND_BLUE}`, outlineOffset: 2 },
							}}
						>
							<Typography variant="body2" color="text.secondary">
								{plural(p.casos)}
							</Typography>
							<Typography sx={{ fontSize: "1.25rem", fontWeight: 700, lineHeight: 1.3, fontVariantNumeric: "tabular-nums" }}>
								{usd(p.precioUsd)}
							</Typography>
							<Typography
								variant="caption"
								color={destacado ? BRAND_BLUE : "text.secondary"}
								component="div"
								sx={{ fontWeight: destacado ? 600 : 400 }}
							>
								{enCurso === p.casos ? "Abriendo el pago…" : p.casos > 1 ? `${usd(porCaso(p))} por caso` : "Para probar"}
								{destacado && enCurso !== p.casos ? " · mejor precio" : ""}
							</Typography>
						</ButtonBase>
					);
				})}
			</Box>
			<Typography variant="caption" color="text.secondary">
				{nota}
			</Typography>
			{aviso}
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

type Vuelta = { tipo: "success" | "info" | "warning"; texto: string };
// El resultado de la vuelta del pago vive fuera del componente: la página de Suscripción vuelve a montar la tarjeta
// mientras carga, y con estado propio el aviso se perdía.
let vueltaGuardada: Vuelta | null = null;
let confirmando: Promise<void> | null = null;
/** Solo para los tests: olvida el resultado de una vuelta anterior. */
export const olvidarVuelta = () => {
	vueltaGuardada = null;
	confirmando = null;
};

/** Tarjeta de Suscripción: saldo y compra. Visible con saldo, con acceso o con la venta de casos abierta. */
const CasosPrevisionalesSection = () => {
	const { casos, refrescar } = useCasosPrevisionales();
	const isDark = useTheme().palette.mode === "dark";
	const [vuelta, setVueltaLocal] = useState<Vuelta | null>(vueltaGuardada);
	const setVuelta = (v: Vuelta | null) => {
		vueltaGuardada = v;
		setVueltaLocal(v);
	};
	useEffect(() => {
		// Vuelta de la página de pago: ?casos=ok&session_id=… (o ?casos=cancelado). Se confirma una vez y se limpia la dirección.
		let vivo = true;
		const mostrar = () => {
			if (!vivo) return;
			setVueltaLocal(vueltaGuardada);
			refrescar();
		};
		const q = new URLSearchParams(window.location.search);
		const estado = q.get("casos");
		const sessionId = q.get("session_id");
		if (estado) {
			q.delete("casos");
			q.delete("session_id");
			window.history.replaceState(null, "", `${window.location.pathname}${q.toString() ? `?${q}` : ""}${window.location.hash}`);
			if (estado === "ok" && sessionId) {
				confirmando = confirmarCompraCasos(sessionId)
					.then((r) => {
						vueltaGuardada =
							r.estado === "acreditada"
								? { tipo: "success", texto: `Listo: se ${r.casos === 1 ? "acreditó" : "acreditaron"} ${plural(r.casos)} en tu cuenta.` }
								: { tipo: "info", texto: "Todavía no vemos el pago. Si se cobró, los casos aparecen solos en unos minutos." };
					})
					.catch(() => {
						vueltaGuardada = {
							tipo: "warning",
							texto: "No pudimos comprobar el pago. Si se cobró, los casos aparecen solos en unos minutos.",
						};
					});
			}
		}
		// Si la tarjeta se volvió a montar con la confirmación en curso, esta copia también espera el resultado.
		if (confirmando) confirmando.then(mostrar);
		return () => {
			vivo = false;
		};
	}, [refrescar]);
	if (!casos || !(casos.saldo > 0 || casos.acceso || hayOferta(casos))) return null;
	return (
		<Box data-testid="casos-previsionales-section" sx={{ minWidth: 0 }}>
			<McpSectionShell
				eyebrow="Pago por caso"
				title="Casos de liquidación previsional"
				subtitle="Haber de caja, haber reajustado y retroactivo, sin suscripción"
				icon={<Calculator size={18} variant="Bulk" />}
			>
				<Stack spacing={2}>
					{vuelta && (
						<Alert severity={vuelta.tipo} onClose={() => setVuelta(null)} data-testid="casos-vuelta">
							{vuelta.texto}
						</Alert>
					)}
					<Stack
						direction="row"
						spacing={1.5}
						alignItems="center"
						sx={{ p: 1.5, borderRadius: 1.5, bgcolor: alpha(BRAND_BLUE, isDark ? 0.1 : 0.05) }}
					>
						<Typography
							data-testid="casos-saldo-numero"
							sx={{
								fontSize: "2rem",
								fontWeight: 700,
								lineHeight: 1,
								color: casos.saldo > 0 ? BRAND_BLUE : "text.disabled",
								fontVariantNumeric: "tabular-nums",
								minWidth: 36,
								textAlign: "center",
							}}
						>
							{casos.saldo}
						</Typography>
						<Box sx={{ minWidth: 0 }}>
							<Typography variant="body2" sx={{ fontWeight: 600 }} data-testid="casos-saldo">
								{casos.saldo > 0 ? `${casos.saldo === 1 ? "caso disponible" : "casos disponibles"}` : "No tenés casos disponibles"}
							</Typography>
							<Typography variant="caption" color="text.secondary" component="div">
								{casos.saldo > 0 && casos.venceEl
									? `El vencimiento más próximo es el ${fecha(casos.venceEl)}.`
									: casos.acceso
									? "Los casos que ya pagaste se recalculan sin costo mientras dure su plazo."
									: "Comprá casos para liquidar sin suscripción."}
							</Typography>
						</Box>
					</Stack>
					<Stack spacing={0.5} component="ul" sx={{ listStyle: "none", m: 0, p: 0 }} data-testid="casos-reglas">
						{[
							"Un caso es una persona: su haber de caja, el reajustado y el retroactivo.",
							`Lo recalculás sin costo durante ${casos.diasVariantes} días; después, actualizarlo usa otro caso.`,
							"No incluye Mi ANSES ni la actualización automática: eso es parte del Pack Previsional.",
						].map((t) => (
							<Stack key={t} component="li" direction="row" spacing={0.75} alignItems="flex-start">
								<Box sx={{ color: BRAND_BLUE, display: "flex", mt: "2px", flexShrink: 0 }}>
									<TickCircle size={14} variant="Bold" />
								</Box>
								<Typography variant="caption" color="text.secondary">
									{t}
								</Typography>
							</Stack>
						))}
					</Stack>
					<CasosOferta casos={casos} />
				</Stack>
			</McpSectionShell>
		</Box>
	);
};

export default CasosPrevisionalesSection;
