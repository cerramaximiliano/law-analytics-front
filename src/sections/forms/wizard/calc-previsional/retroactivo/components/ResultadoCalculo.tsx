import React, { useMemo, useState } from "react";
import useCasosPrevisionales from "hooks/useCasosPrevisionales";
import { useNavigate } from "react-router";
import { Alert, Box, Button, Collapse, Grid, Paper, Stack, Typography } from "@mui/material";
import { ArrowDown2, ArrowUp2, Save2 } from "iconsax-react";
import { enqueueSnackbar } from "notistack";
import dayjs from "utils/dayjs-config";
import { dispatch, useSelector } from "store";
import { addCalculator, updateCalculator } from "store/reducers/calculator";
import { useTeam } from "contexts/TeamContext";
import useSubscription from "hooks/useSubscription";
import { LimitErrorModal } from "sections/auth/LimitErrorModal";
import TablaRetroactivo from "components/calculator/TablaRetroactivo";
import LiquidacionPorTramos from "components/calculator/LiquidacionPorTramos";
import { descripcionPercibidoManual, importeHaber, RetroactivoInput, RetroactivoResultado } from "services/previsionalService";
import { DocumentDownload } from "iconsax-react";
import { descargarPdfRetroactivo } from "utils/previsionalPdf";

/** Cálculo guardado que se está editando (ver `?edit=` en la página del previsional). */
export interface CalculoEnEdicion {
	id: string;
	fecha?: string;
	titular?: string;
}

interface ResultadoCalculoProps {
	resultado: RetroactivoResultado;
	input: RetroactivoInput;
	values: any;
	onModificar: () => void;
	onNuevoCalculo: () => void;
	/** Si viene, además de "Guardar" se ofrece "Guardar cambios" sobre ese cálculo. */
	enEdicion?: CalculoEnEdicion | null;
	/** Avisa a la página que ya se guardó (actualizado o como nuevo) para salir del modo edición. */
	onGuardado?: (modo: "actualizado" | "nuevo") => void;
}

export const AVISO_PLAN_GUARDAR = "Para guardar el cálculo necesitás un plan Estándar, Pro o Premium.";

const money = (v: number | null | undefined) =>
	v === null || v === undefined
		? "—"
		: new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 }).format(v);
const fecha = (f?: string) => (f ? dayjs(f).format("DD/MM/YYYY") : "—");
const mes = (p: string) => dayjs(`${p}-01`).format("MM/YYYY");
const num = { whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" } as const;

const ResultadoCalculo = ({ resultado: r, input, values, onModificar, onNuevoCalculo, enEdicion, onGuardado }: ResultadoCalculoProps) => {
	const navigate = useNavigate();
	const user = useSelector((state: any) => state.auth.user);
	const { getRequestHeaders } = useTeam();
	const { subscription, hasFeatureLocal } = useSubscription();
	// Guardar exige el mismo plan que calcular (feature calculoPrevisional): sin él, el aviso de plan en lugar de un error.
	// Sin suscripción cargada no se bloquea acá: decide el hub (403 con upgradeRequired)
	const casosSueltos = useCasosPrevisionales();
	const sinAcceso = !!subscription && !hasFeatureLocal("calculoPrevisional") && !casosSueltos.acceso;
	const [planRequerido, setPlanRequerido] = useState<"modal" | null>(null);
	const [verDetalle, setVerDetalle] = useState(false);
	const [guardando, setGuardando] = useState<"nuevo" | "cambios" | null>(null);
	const [guardado, setGuardado] = useState(false);
	// El cálculo ya está guardado como caso: «Guardar» solo suma una copia a los cálculos guardados
	const esCaso = !!values?.casoId;
	// id del cálculo recién guardado: el PDF lo manda para que el código de validación quede vinculado al guardado
	const [guardadoId, setGuardadoId] = useState<string | null>(null);
	const [limite, setLimite] = useState<{ message: string; limitInfo?: any } | null>(null);
	const [descargando, setDescargando] = useState(false);
	const rates = useSelector((state: any) => state.interestRates?.rates || []);

	const conTope = r.filas.some((f) => f.quitaTope);
	const conBono = r.filas.some((f) => f.bonoPercibido || f.bonoReclamado);
	const bonoAparte = conBono && r.bono?.tratamiento !== "integrado";
	// Con pagos a cuenta la liquidación se presenta por tramos (tabla mensual cortada en cada pago + cuadro Detalle)
	const conPagos = r.pagos.length > 0 && r.tramos.length > 0;
	const reclamante = values.reclamante?.startsWith("__CAUSA_VINCULADA__") ? values.folderName || "" : values.reclamante;

	// formato de `calculationResult` que leen el listado de cálculos, el PDF y las variables calculo.*
	const calculationResult = useMemo(
		() => ({
			reclamo: [
				{
					key: "Haber percibido",
					value:
						descripcionPercibidoManual(input.percibido) || `${importeHaber(input.percibido, money)} al ${fecha(input.percibido.fecha)}`,
				},
				{ key: "Haber reclamado", value: `${importeHaber(input.reclamado, money)} al ${fecha(input.reclamado.fecha)}` },
				{
					key: "Período de diferencias",
					value: `${fecha(r.desde)} – ${fecha(r.filas[r.filas.length - 1] && `${r.filas[r.filas.length - 1].periodo}-01`)}`,
				},
				{ key: "Fecha de cierre", value: fecha(r.consolidacion) },
				...(r.villanustre
					? [
							{
								key: "Tope Villanustre",
								value: `${r.villanustre.porcentaje} % del salario de actividad${
									r.villanustre.pautaSalarial ? ", con pauta salarial objetiva" : ""
								}`,
							},
					  ]
					: []),
				...(r.bono && (r.bono.percibido || r.bono.reclamado)
					? [
							{
								key: "Refuerzos previsionales",
								value: `sobre el haber ${[r.bono.percibido && "percibido", r.bono.reclamado && "reclamado"]
									.filter(Boolean)
									.join(" y el ")}, ${r.bono.tratamiento === "integrado" ? "integrado a la diferencia" : "aparte, sin SAC ni obra social"}`,
							},
					  ]
					: []),
			],
			indemnizacion: [
				{ key: "Capital (diferencias netas)", value: r.totales.capital },
				{ key: "Intereses", value: r.totales.intereses },
				...(r.totales.pagado ? [{ key: "Pagos a cuenta", value: -r.totales.pagado }] : []),
				{ key: "Saldo", value: r.totales.saldo },
			],
			liquidacion: [],
			multas: [],
			otros: [{ key: "Haber reajustado al cierre", value: r.haberReajustado.reclamado }],
			intereses: [{ key: `Tasa: ${r.tasa.descripcion || r.tasa.tipo}`, value: r.totales.intereses }],
		}),
		[r, input],
	);

	// `variables` tiene la forma que leen el listado de guardados, el PDF y otros consumidores: no cambiarla.
	const armarVariables = () => ({
		calculationResult,
		input,
		resultado: { ...r, filas: r.filas },
		datosExpediente: {
			reclamante: reclamante || null,
			expedienteAdmin: values.expedienteAdmin || null,
			prestacion: values.prestacion || null,
			fechaAdquisicion: values.fechaAdquisicion || null,
			fechaAlta: values.fechaAlta || null,
		},
		formulario: values,
	});

	// Cadena previsional (haber de caja → haber de reajuste → retroactivo): si el haber vino de un cálculo guardado,
	// el retroactivo guarda de cuál; el hub valida que sea del mismo dueño y completa las etapas.
	const origenId: string | null = values.cadenaOrigen?.calculatorId || null;
	const cadena = origenId ? { cadenaPrevisional: { origenRef: origenId } } : {};
	// Al editar se manda siempre: si el retroactivo se desvinculó del haber de caja, el vínculo guardado se suelta
	const cadenaEdicion = { cadenaPrevisional: { origenRef: origenId } };

	const guardar = async () => {
		const userId = user?._id || user?.id;
		if (!userId) return enqueueSnackbar("No se encontró el usuario", { variant: "error" });
		if (sinAcceso) return setPlanRequerido("modal");
		setGuardando("nuevo");
		const res: any = await dispatch(
			addCalculator(
				{
					userId,
					date: dayjs().format("YYYY-MM-DD"),
					type: "Calculado",
					classType: "previsional",
					subClassType: "retroactivo",
					amount: r.totales.saldo,
					capital: r.totales.capital,
					interest: r.totales.intereses,
					user: reclamante || user?.name || "Usuario",
					...(values.folderId ? { folderId: values.folderId, folderName: values.folderName } : {}),
					...cadena,
					variables: armarVariables(),
				} as any,
				{ headers: getRequestHeaders() },
			),
		);
		setGuardando(null);
		if (res?.success) {
			setGuardado(true);
			setGuardadoId(res.calculator?._id || null);
			enqueueSnackbar(enEdicion ? "Guardado como nuevo cálculo" : "Cálculo guardado", { variant: "success" });
			if (enEdicion) onGuardado?.("nuevo");
		} else if (res?.status === 403 && res?.limitInfo) {
			// Límite de cálculos del plan: el hub lo rechaza en el POST
			setLimite({ message: res.error || "Alcanzaste el límite de cálculos de tu plan.", limitInfo: res.limitInfo });
		} else if (res?.status === 403 && res?.upgradeRequired) {
			// sin el plan: el aviso de plan ya lo abre el interceptor global de la sesión (ServerContext); acá no se suma otro
		} else enqueueSnackbar(res?.error || "No se pudo guardar el cálculo", { variant: "error" });
	};

	const guardarCambios = async () => {
		if (!enEdicion) return;
		if (sinAcceso) return setPlanRequerido("modal");
		setGuardando("cambios");
		const res: any = await dispatch(
			updateCalculator(enEdicion.id, {
				amount: r.totales.saldo,
				capital: r.totales.capital,
				interest: r.totales.intereses,
				user: reclamante || user?.name || "Usuario",
				folderId: values.folderId || null,
				folderName: values.folderId ? values.folderName || null : null,
				...cadenaEdicion,
				variables: armarVariables(),
			} as any),
		);
		setGuardando(null);
		if (res?.success) {
			setGuardado(true);
			enqueueSnackbar("Cálculo actualizado", { variant: "success" });
			onGuardado?.("actualizado");
		} else if (res?.status === 403 && res?.upgradeRequired) {
			// sin el plan: el aviso de plan ya lo abre el interceptor global de la sesión (ServerContext); acá no se suma otro
		} else enqueueSnackbar(res?.error || "No se pudieron guardar los cambios", { variant: "error" });
	};

	const descargarPdf = async () => {
		setDescargando(true);
		await descargarPdfRetroactivo({
			resultado: r,
			input,
			calculatorId: guardadoId || enEdicion?.id || null,
			datos: {
				titular: reclamante,
				expedienteAdmin: values.expedienteAdmin,
				prestacion: values.prestacion,
				fechaAdquisicion: values.fechaAdquisicion || null,
				percibidoDesdeHaberCaja: !!values.cadenaOrigen?.serie && !!values.percibidoManual,
				carpeta: values.folderName,
				tasaLabel: rates.find((t: any) => t.value === input.tasa)?.label,
			},
		});
		setDescargando(false);
	};

	const Tarjeta = ({ titulo, monto, fuerte }: { titulo: string; monto: number; fuerte?: boolean }) => (
		<Paper variant="outlined" sx={{ p: 2, height: "100%" }}>
			<Typography variant="caption" color="text.secondary">
				{titulo}
			</Typography>
			<Typography variant={fuerte ? "h4" : "h5"} sx={num}>
				{money(monto)}
			</Typography>
		</Paper>
	);

	return (
		<Box>
			<Typography variant="h5" gutterBottom>
				Retroactivo previsional
			</Typography>
			<Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
				Diferencias del {fecha(r.desde)} con intereses al {fecha(r.consolidacion)} ({r.tasa.descripcion || r.tasa.tipo}).
			</Typography>

			<Grid container spacing={2} sx={{ mb: 2 }}>
				<Grid item xs={12} sm={6} md={3}>
					<Tarjeta titulo={conPagos ? "Capital (diferencias)" : "Capital"} monto={r.totales.capital} />
				</Grid>
				<Grid item xs={12} sm={6} md={3}>
					<Tarjeta titulo={conPagos ? "Intereses (incluye los del saldo)" : "Intereses"} monto={r.totales.intereses} />
				</Grid>
				<Grid item xs={12} sm={6} md={3}>
					<Tarjeta titulo="Pagos a cuenta" monto={r.totales.pagado} />
				</Grid>
				<Grid item xs={12} sm={6} md={3}>
					<Tarjeta titulo={conPagos ? `Saldo al ${fecha(r.consolidacion)}` : "Saldo"} monto={r.totales.saldo} fuerte />
				</Grid>
			</Grid>

			<Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
				<Typography variant="body2">
					Haber reajustado al cierre ({mes(r.haberReajustado.periodo)}): <strong>{money(r.haberReajustado.reclamado)}</strong> · haber
					percibido: {money(r.haberReajustado.percibido)}
				</Typography>
			</Paper>

			{r.avisos.length > 0 && (
				<Alert severity="info" sx={{ mb: 2 }}>
					{r.avisos.map((a, i) => (
						<div key={i}>{a}</div>
					))}
				</Alert>
			)}

			{conPagos ? (
				<Box sx={{ mt: 1 }}>
					<Typography variant="h6" sx={{ mb: 0.5 }}>
						Liquidación por tramos
					</Typography>
					<Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
						La tabla mensual se corta en el mes de cada pago. Cada pago cancela primero los intereses y el resto va a capital; el saldo
						sigue devengando intereses hasta el pago siguiente o el cierre. El último cuadro es el resultado de la liquidación.
					</Typography>
					<LiquidacionPorTramos resultado={r} />
				</Box>
			) : (
				<>
					<Button
						size="small"
						onClick={() => setVerDetalle((v) => !v)}
						endIcon={verDetalle ? <ArrowUp2 size={14} /> : <ArrowDown2 size={14} />}
						sx={{ textTransform: "none", mb: 1 }}
					>
						{verDetalle ? "Ocultar" : "Ver"} el detalle mes a mes ({r.filas.length} meses)
					</Button>
					<Collapse in={verDetalle}>
						<TablaRetroactivo filas={r.filas} conTope={conTope} conBono={conBono} bonoAparte={bonoAparte} />
					</Collapse>
				</>
			)}

			<Stack direction="row" spacing={1} justifyContent="flex-end" flexWrap="wrap" useFlexGap sx={{ mt: 2 }}>
				<Button size="small" onClick={onNuevoCalculo} sx={{ textTransform: "none" }}>
					Nuevo cálculo
				</Button>
				<Button size="small" variant="outlined" onClick={onModificar} sx={{ textTransform: "none" }}>
					Modificar
				</Button>
				<Button
					size="small"
					variant={esCaso ? "contained" : "outlined"}
					sx={{ textTransform: "none" }}
					onClick={() =>
						navigate("/apps/calc/liquidacion", {
							state: {
								liquidacion: {
									capital: r.totales.saldo,
									segments: [],
									folderId: values.folderId || null,
									folderName: values.folderName || null,
									origen: "previsional",
								},
							},
						})
					}
				>
					Practicar liquidación
				</Button>
				<Button
					size="small"
					variant="outlined"
					disabled={descargando}
					startIcon={<DocumentDownload size={16} />}
					onClick={descargarPdf}
					sx={{ textTransform: "none" }}
				>
					{descargando ? "Generando PDF…" : "Descargar PDF"}
				</Button>
				{enEdicion ? (
					<>
						<Button
							size="small"
							variant="outlined"
							disabled={!!guardando || guardado}
							startIcon={<Save2 size={16} />}
							onClick={guardar}
							sx={{ textTransform: "none" }}
						>
							Guardar como nuevo
						</Button>
						<Button
							size="small"
							variant="contained"
							disabled={!!guardando || guardado}
							startIcon={<Save2 size={16} />}
							onClick={guardarCambios}
							sx={{ textTransform: "none" }}
						>
							{guardado ? "Guardado" : guardando === "cambios" ? "Guardando…" : "Guardar cambios"}
						</Button>
					</>
				) : (
					<Button
						size="small"
						variant={esCaso ? "outlined" : "contained"}
						color={esCaso ? "secondary" : "primary"}
						disabled={!!guardando || guardado}
						startIcon={<Save2 size={16} />}
						onClick={guardar}
						sx={{ textTransform: "none" }}
					>
						{guardado ? (esCaso ? "Copia guardada" : "Guardado") : esCaso ? "Guardar copia" : "Guardar"}
					</Button>
				)}
			</Stack>

			<LimitErrorModal
				open={planRequerido === "modal"}
				onClose={() => setPlanRequerido(null)}
				message={AVISO_PLAN_GUARDAR}
				featureInfo={{
					feature: "Retroactivo previsional",
					plan: subscription?.plan || "free",
					availableIn: ["standard", "pro", "premium"],
				}}
				upgradeRequired={true}
			/>
			<LimitErrorModal
				open={!!limite}
				onClose={() => setLimite(null)}
				message={limite?.message || ""}
				limitInfo={{
					resourceType: "Cálculos",
					plan: limite?.limitInfo?.plan || subscription?.plan || "free",
					currentCount: `${limite?.limitInfo?.currentCount ?? ""}`,
					limit: limite?.limitInfo?.limit ?? 0,
				}}
			/>
		</Box>
	);
};

export default ResultadoCalculo;
