/**
 * Compra y cambio de bloques del Pack Previsional. Misma mecánica que «Causas adicionales» (ExtraFoldersManager):
 *  - subir cobra el proporcional en el momento (si la tarjeta falla no se cobra ni se agrega nada);
 *  - bajar o dar de baja rige al fin del período, sin reintegro;
 *  - pedir la cantidad actual deshace una baja programada.
 * Propio del pack: no se puede bajar a una cantidad que no cubra a los clientes ya vinculados a Mi ANSES
 * (`blocks.minPurchased`); la baja total sí, y lo leído se conserva.
 */
import { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import {
	Alert,
	Box,
	Button,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	IconButton,
	Link,
	Stack,
	Typography,
} from "@mui/material";
import { Add, Minus } from "iconsax-react";

import { setPackBloques, type PackCompra } from "api/anses";
import { fetchCurrentSubscription } from "store/reducers/auth";
import { openSnackbar } from "store/reducers/snackbar";
import { formatMonthlyPrice } from "utils/mcpBannerCopy";
import dayjs from "utils/dayjs-config";

const SIN_ACCESO: Record<NonNullable<PackCompra["eligibilityReason"]>, string> = {
	trial: "Durante la prueba gratis no se puede contratar el Pack Previsional.",
	paid_plan_required: "El Pack Previsional se suma a un plan Estándar, Pro o Premium.",
	subscription_inactive: "Tu suscripción tiene un pago pendiente. Regularizá el medio de pago para sumar el pack.",
	subscription_canceling: "Tu suscripción está programada para cancelarse: el pack termina con ella. Reactivala para sumar bloques.",
	plan_change_scheduled: "Tenés programado el paso al plan gratuito: el pack termina con tu plan pago.",
};

const fecha = (iso: string | null | undefined) => (iso ? dayjs(iso).format("D [de] MMMM [de] YYYY") : null);
const bloques = (n: number) => (n === 1 ? "1 bloque" : `${n} bloques`);
const clientes = (n: number) => (n === 1 ? "1 cliente" : `${n} clientes`);

/** Bloques con los que renueva: la baja programada si hay, si no los vigentes. */
const renueva = (c: PackCompra) => c.blocks.scheduled ?? c.blocks.purchased;

/** Cantidad inicial del selector: sin pack y con la compra habilitada arranca en 1, para ofrecer el primero. */
export function cantidadInicial(c: PackCompra): number {
	const r = renueva(c);
	if (c.canIncrease && r === 0 && c.blocks.purchased === 0) return 1;
	return r;
}

/** ¿Se puede elegir esa cantidad? Menos que el mínimo solo si es la baja total. */
export const cantidadPermitida = (c: PackCompra, n: number) => n === 0 || n >= c.blocks.minPurchased;

type Pendiente = { blocks: number; tipo: "subir" | "bajar" | "mantener" };

const PrevisionalPackManager = ({ compra, onChanged }: { compra: PackCompra; onChanged: () => Promise<void> | void }) => {
	const dispatch = useDispatch();
	const [elegido, setElegido] = useState(() => cantidadInicial(compra));
	const [pendiente, setPendiente] = useState<Pendiente | null>(null);
	const [ocupado, setOcupado] = useState(false);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		setElegido(cantidadInicial(compra));
	}, [compra]);

	const comprados = compra.blocks.purchased;
	const r = renueva(compra);
	const bajaProgramada = compra.blocks.scheduled !== null && compra.blocks.scheduled < comprados;
	const proxima = fecha(compra.nextBillingDate);
	const maximo = compra.canIncrease ? compra.maxBlocks : comprados;
	const puedeEditar = compra.canIncrease || compra.canDecrease;
	const total = (n: number) => (compra.price && n > 0 ? formatMonthlyPrice(compra.price.amount * n, compra.price.currency) : null);
	const cupo = (n: number) => (n + compra.blocks.granted) * compra.block.clientesAnses;
	const minimo = compra.blocks.minPurchased;
	// Bajar de a uno saltea las cantidades que no cubren a los clientes vinculados: del mínimo pasa a la baja total.
	const menos = (n: number) => (n - 1 >= minimo ? n - 1 : 0);
	const mas = (n: number) => Math.min(maximo, n === 0 && minimo > 1 && comprados > 0 ? minimo : n + 1);

	const pedir = (n: number) => {
		setError(null);
		setPendiente({ blocks: n, tipo: n > comprados ? "subir" : n < comprados ? "bajar" : "mantener" });
	};

	const confirmar = async () => {
		if (!pendiente) return;
		setOcupado(true);
		setError(null);
		try {
			const res = await setPackBloques(pendiente.blocks);
			if (!res.success) {
				setError(res.message || "No pudimos aplicar el cambio. Probá de nuevo.");
				return;
			}
			setPendiente(null);
			dispatch(
				openSnackbar({
					open: true,
					message:
						res.result === "increased"
							? `Listo: tu Pack Previsional tiene ${bloques(pendiente.blocks)}.`
							: res.message || "Cambio aplicado.",
					variant: "alert",
					alert: { color: "success" },
					close: false,
				}),
			);
			await onChanged();
			dispatch(fetchCurrentSubscription(true) as any);
		} catch (e: any) {
			setError(e?.message || "No pudimos aplicar el cambio. Probá de nuevo.");
		} finally {
			setOcupado(false);
		}
	};

	return (
		<>
			<Stack spacing={1.5} data-testid="previsional-pack-manager">
				{bajaProgramada && (
					<Alert
						severity="info"
						action={
							compra.canDecrease && (
								<Button color="inherit" size="small" onClick={() => pedir(comprados)} disabled={ocupado}>
									Mantener mis bloques
								</Button>
							)
						}
					>
						{compra.blocks.scheduled === 0
							? `Tu Pack Previsional termina el ${fecha(compra.blocks.scheduledAt)}.`
							: `El ${fecha(compra.blocks.scheduledAt)} pasás de ${bloques(comprados)} a ${bloques(compra.blocks.scheduled!)}.`}
					</Alert>
				)}

				{compra.eligibilityReason && (
					<Alert severity="info" data-testid="pack-sin-acceso">
						{SIN_ACCESO[compra.eligibilityReason]}
						{compra.eligibilityReason === "trial" && (
							<>
								{" "}
								Si te interesa, escribinos a{" "}
								<Link href="mailto:soporte@lawanalytics.app?subject=Pack%20Previsional" underline="always">
									soporte@lawanalytics.app
								</Link>
								.
							</>
						)}
					</Alert>
				)}
				{!compra.eligibilityReason && compra.maintenanceMessage && <Alert severity="warning">{compra.maintenanceMessage}</Alert>}

				{puedeEditar && (
					<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ xs: "stretch", sm: "center" }}>
						<Stack direction="row" alignItems="center" spacing={1} justifyContent={{ xs: "center", sm: "flex-start" }}>
							<IconButton
								aria-label="Quitar un bloque"
								onClick={() => setElegido(menos)}
								disabled={ocupado || elegido <= 0 || (!compra.canDecrease && elegido <= comprados)}
							>
								<Minus size={18} />
							</IconButton>
							<Box sx={{ minWidth: 128, textAlign: "center" }}>
								<Typography sx={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }} data-testid="previsional-pack-elegido">
									{elegido === 0 && comprados > 0 ? "Sin pack" : bloques(elegido)}
								</Typography>
								<Typography sx={{ fontSize: "0.78rem", color: "text.secondary" }}>
									{total(elegido) ? `${total(elegido)} en total` : "Sin cargo"}
								</Typography>
								<Typography sx={{ fontSize: "0.78rem", color: "text.secondary" }} data-testid="previsional-pack-cupo">
									{clientes(cupo(elegido))} con Mi ANSES
								</Typography>
								{compra.block.casosPorMes ? (
									<Typography sx={{ fontSize: "0.78rem", color: "text.secondary" }} data-testid="previsional-pack-casos">
										{(elegido + compra.blocks.granted) * compra.block.casosPorMes} casos por mes
									</Typography>
								) : null}
							</Box>
							<IconButton aria-label="Sumar un bloque" onClick={() => setElegido(mas)} disabled={ocupado || elegido >= maximo}>
								<Add size={18} />
							</IconButton>
						</Stack>
						<Box sx={{ flex: 1 }} />
						<Button
							variant="contained"
							disabled={ocupado || elegido === r}
							onClick={() => pedir(elegido)}
							data-testid="previsional-pack-aplicar"
						>
							{comprados === 0
								? "Contratar"
								: elegido > comprados
								? "Sumar bloques"
								: elegido === comprados
								? "Mantener mis bloques"
								: elegido === 0
								? "Dar de baja"
								: "Bajar bloques"}
						</Button>
					</Stack>
				)}

				{compra.canDecrease && minimo > 0 && comprados > 0 && (
					<Typography sx={{ fontSize: "0.75rem", color: "text.secondary" }} data-testid="previsional-pack-minimo">
						Con {clientes(compra.clientes.usados)} {compra.clientes.usados === 1 ? "vinculado" : "vinculados"} necesitás al menos{" "}
						{bloques(minimo)}. Para bajar más, desvinculá clientes desde sus carpetas.
					</Typography>
				)}

				{compra.purchaseBypass && !compra.publicAvailable && (
					<Typography sx={{ fontSize: "0.75rem", color: "text.secondary" }}>
						Venta cerrada al público: lo ves porque tu cuenta es{" "}
						{compra.purchaseBypass.reason === "admin" ? "de administrador" : "de prueba"}.
					</Typography>
				)}
			</Stack>

			<Dialog open={!!pendiente} onClose={() => !ocupado && setPendiente(null)} maxWidth="xs" fullWidth>
				{pendiente && (
					<>
						<DialogTitle>
							{pendiente.tipo === "subir"
								? comprados === 0
									? "Contratar el Pack Previsional"
									: "Sumar bloques al pack"
								: pendiente.tipo === "bajar"
								? pendiente.blocks === 0
									? "Dar de baja el Pack Previsional"
									: "Bajar bloques del pack"
								: "Mantener tus bloques"}
						</DialogTitle>
						<DialogContent>
							<Stack spacing={1.5}>
								{pendiente.tipo === "subir" && (
									<>
										<Typography>
											{comprados === 0
												? `Contratás ${bloques(pendiente.blocks)}`
												: `Pasás de ${bloques(comprados)} a ${bloques(pendiente.blocks)}`}
											: vas a poder vincular hasta {clientes(cupo(pendiente.blocks))} a Mi ANSES.
										</Typography>
										<Typography sx={{ color: "text.secondary", fontSize: "0.9rem" }}>
											Te cobramos ahora la parte proporcional hasta {proxima ? `el ${proxima}` : "tu próxima renovación"}. Desde ahí, el
											pack suma {total(pendiente.blocks)} a tu factura.
										</Typography>
									</>
								)}
								{pendiente.tipo === "bajar" && (
									<>
										<Typography>
											{pendiente.blocks === 0
												? "Das de baja el Pack Previsional"
												: `Pasás de ${bloques(comprados)} a ${bloques(pendiente.blocks)}`}{" "}
											{proxima ? `el ${proxima}` : "al final del período"}. Hasta entonces seguís con los bloques de hoy, sin reintegro.
										</Typography>
										{pendiente.blocks === 0 ? (
											<Alert severity="warning">
												Sin el pack no vas a poder vincular clientes nuevos y el seguimiento de Mi ANSES de tus carpetas queda en pausa. Lo
												ya leído se conserva.
											</Alert>
										) : (
											<Typography sx={{ color: "text.secondary", fontSize: "0.9rem" }}>
												Vas a poder tener hasta {clientes(cupo(pendiente.blocks))} con Mi ANSES.
											</Typography>
										)}
									</>
								)}
								{pendiente.tipo === "mantener" && (
									<Typography>Cancelás la baja programada y seguís con {bloques(comprados)}. No hay ningún cargo nuevo.</Typography>
								)}
								{error && <Alert severity="error">{error}</Alert>}
							</Stack>
						</DialogContent>
						<DialogActions>
							<Button onClick={() => setPendiente(null)} disabled={ocupado} color="inherit">
								Volver
							</Button>
							<Button
								variant="contained"
								onClick={confirmar}
								disabled={ocupado}
								color={pendiente.tipo === "bajar" ? "warning" : "primary"}
								startIcon={ocupado ? <CircularProgress size={14} color="inherit" /> : undefined}
								data-testid="previsional-pack-confirmar"
							>
								{pendiente.tipo === "subir" ? "Confirmar y pagar" : "Confirmar"}
							</Button>
						</DialogActions>
					</>
				)}
			</Dialog>
		</>
	);
};

export default PrevisionalPackManager;
