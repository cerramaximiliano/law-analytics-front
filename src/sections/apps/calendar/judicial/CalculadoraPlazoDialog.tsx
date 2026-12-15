import { useEffect, useRef, useState } from "react";
import {
	Alert,
	Box,
	Button,
	Checkbox,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	FormControlLabel,
	MenuItem,
	Stack,
	TextField,
	ToggleButton,
	ToggleButtonGroup,
	Typography,
} from "@mui/material";

import {
	agruparTramos,
	calcularPlazo,
	CalendarioConfig,
	formatDia,
	getCalendarioConfig,
	opcionesDePlantilla,
	PLANTILLA_NINGUNA,
	plantillaInicial,
	ResultadoPlazo,
	TipoPlazo,
	toDay,
} from "api/calendarioJudicial";

import { useTeam } from "contexts/TeamContext";
import type { Event } from "types/events";
import { dispatch, useSelector } from "store";
import { addEvent } from "store/reducers/events";
import { addNote } from "store/reducers/notes";
import { openSnackbar } from "store/reducers/snackbar";

const tramoTexto = (desde: string, hasta: string, conDia = true) =>
	desde === hasta ? formatDia(desde, { conDia }) : `${formatDia(desde, { conDia: false })} al ${formatDia(hasta, { conDia: false })}`;

interface Props {
	open: boolean;
	onClose: () => void;
	/** Carpeta donde se guarda el vencimiento (y la anotación). Sin carpeta, el vencimiento queda suelto en la agenda. */
	folderId?: string;
	folderName?: string;
	/** Se llama después de guardar (para refrescar el seguimiento o la agenda). */
	onSaved?: () => void;
	/** Abre la configuración de feriados (desde el aviso de plantilla desactivada). */
	onOpenFeriados?: () => void;
	/** Calendario elegido donde se abre (la agenda): se usa si la carpeta no define uno por su jurisdicción. */
	plantillaPreferida?: string;
	/** Valores iniciales cuando se abre desde una fila del Seguimiento. */
	inicial?: { fecha?: string; descripcion?: string; origen?: string };
	/** Fila del Seguimiento a la que queda enlazado el vencimiento (movimiento/cédula o anotación). */
	vinculo?: VinculoVencimiento;
}

export interface VinculoVencimiento {
	movementRef?: string;
	movementSource?: Event["movementSource"];
	noteRef?: string;
}

const TIPO_TEXTO: Record<TipoPlazo, string> = { habiles: "hábiles", corridos: "corridos" };
const VENCIMIENTO_COLOR = "#ff4d4f";

const HORAS_TEXTO: Record<number, string> = { 2: "dos", 4: "cuatro" };

/** «con las dos primeras horas, hasta el martes 15/12/2026 a las 9:30», o "" si el cálculo no lleva plazo de gracia. */
export function textoGracia(r: ResultadoPlazo, { conDia = true } = {}) {
	if (!r.vencimientoConGracia) return "";
	const horas = r.gracia ? `las ${HORAS_TEXTO[r.gracia.horas] || r.gracia.horas} primeras horas` : "el plazo de gracia";
	const hasta = r.gracia ? ` a las ${r.gracia.hasta.replace(/^0/, "")}` : " (primeras horas de despacho)";
	return `con ${horas}, hasta el ${formatDia(r.vencimientoConGracia, { conDia })}${hasta}`;
}

/**
 * Día y horario con que el vencimiento va a la agenda. Con plazo de gracia es el día hábil siguiente, en la franja
 * de las primeras horas si la plantilla la define; sin gracia, el día del vencimiento entero.
 */
export function eventoDeVencimiento(r: ResultadoPlazo): { allDay: boolean; start: Date; end: Date } {
	const [y, m, d] = (r.vencimientoConGracia || r.vencimiento).split("-").map(Number);
	if (r.vencimientoConGracia && r.gracia && /^\d{2}:\d{2}$/.test(r.gracia.hasta)) {
		const [hh, mm] = r.gracia.hasta.split(":").map(Number);
		const end = new Date(y, m - 1, d, hh, mm);
		return { allDay: false, start: new Date(end.getTime() - r.gracia.horas * 3600000), end };
	}
	const dia = new Date(y, m - 1, d);
	return { allDay: true, start: dia, end: dia };
}

/** Texto de la anotación y de la descripción del evento: base del cálculo, para poder revisarlo después. */
export function textoVencimiento(r: ResultadoPlazo, descripcion: string) {
	const que = descripcion.trim() || "Vencimiento";
	const base = `${r.dias} ${r.dias === 1 ? "día" : "días"} ${TIPO_TEXTO[r.tipo]} desde la notificación del ${formatDia(
		r.fechaNotificacion,
		{
			conDia: false,
		},
	)}`;
	const salteados = r.salteados.length
		? ` Inhábiles: ${agruparTramos(r.salteados)
				.map((t) => `${tramoTexto(t.fecha, t.hasta, false)} (${t.descripcion})`)
				.join(", ")}.`
		: "";
	const calendario = r.plantilla ? ` Calendario: ${r.plantilla.nombre}.` : "";
	const tg = textoGracia(r);
	const gracia = tg ? ` Vence el ${formatDia(r.vencimiento, { conDia: false })}; ${tg}.` : "";
	return {
		titulo: que,
		anotacion: `Vence el ${formatDia(r.vencimiento)}${tg ? ` (${tg})` : ""}: ${que} — ${base}.${salteados}${calendario}`,
		detalle: `${base}.${gracia}${salteados}${calendario}`,
	};
}

const CalculadoraPlazoDialog = ({
	open,
	onClose,
	folderId,
	folderName,
	onSaved,
	onOpenFeriados,
	inicial,
	vinculo,
	plantillaPreferida,
}: Props) => {
	const enlazado = Boolean(vinculo && (vinculo.movementRef || vinculo.noteRef));
	const { getTeamIdForResource, getRequestHeaders } = useTeam();
	const userId = useSelector((state: any) => state.auth?.user?._id);

	const [fecha, setFecha] = useState(toDay(new Date()));
	const [dias, setDias] = useState("5");
	const [tipo, setTipo] = useState<TipoPlazo>("habiles");
	const [descripcion, setDescripcion] = useState("");
	const [crearEvento, setCrearEvento] = useState(true);
	const [anotar, setAnotar] = useState(true);
	// Plazo de gracia (primeras horas del día hábil siguiente): opcional, apagado al abrir.
	const [conGracia, setConGracia] = useState(false);

	// Calendario con el que se cuenta: arranca en el de la jurisdicción de la carpeta y se puede cambiar.
	const [config, setConfig] = useState<CalendarioConfig | null>(null);
	const [plantilla, setPlantilla] = useState<string | null>(null);

	const [resultado, setResultado] = useState<ResultadoPlazo | null>(null);
	const [calculando, setCalculando] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [guardando, setGuardando] = useState(false);
	const pedido = useRef(0);

	useEffect(() => {
		if (!open) return;
		setFecha(inicial?.fecha && /^\d{4}-\d{2}-\d{2}$/.test(inicial.fecha) ? inicial.fecha : toDay(new Date()));
		setDias("5");
		setTipo("habiles");
		setDescripcion(inicial?.descripcion || "");
		setCrearEvento(true);
		setConGracia(false);
		// Desde una fila: el vencimiento ya queda en la fila; la anotación aparte es opcional.
		setAnotar(!enlazado);
		setResultado(null);
		setError(null);
		setConfig(null);
		setPlantilla(null);
		let cancel = false;
		getCalendarioConfig(folderId).then((r) => {
			if (cancel) return;
			const cfg = r.success ? r.data : null;
			setConfig(cfg);
			const preferida = !cfg?.porJurisdiccion && plantillaPreferida && opcionesDePlantilla(cfg).some((o) => o.id === plantillaPreferida);
			setPlantilla(preferida ? (plantillaPreferida as string) : plantillaInicial(cfg));
		});
		return () => {
			cancel = true;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	useEffect(() => {
		if (!open || !plantilla) return;
		const n = Number(dias);
		if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !Number.isInteger(n) || n < 1 || n > 365) {
			setResultado(null);
			setError(dias && (n < 1 || n > 365 || !Number.isInteger(n)) ? "La cantidad de días debe ser entre 1 y 365" : null);
			return;
		}
		const id = ++pedido.current;
		setCalculando(true);
		const t = setTimeout(async () => {
			const r = await calcularPlazo({ fecha, dias: n, tipo, plantilla, ...(conGracia ? { gracia: true } : {}) });
			if (id !== pedido.current) return;
			setCalculando(false);
			if (r.success) {
				setResultado(r.data);
				setError(null);
			} else {
				setResultado(null);
				setError(r.error);
			}
		}, 300);
		return () => clearTimeout(t);
	}, [open, fecha, dias, tipo, plantilla, conGracia]);

	const conCarpeta = Boolean(folderId);
	const guardaAlgo = enlazado || crearEvento || (conCarpeta && anotar);

	const guardar = async () => {
		if (!resultado || !guardaAlgo || guardando) return;
		setGuardando(true);
		const txt = textoVencimiento(resultado, descripcion);
		const headers = getRequestHeaders();
		const fallas: string[] = [];

		if (crearEvento || enlazado) {
			const groupId = getTeamIdForResource();
			const cuando = eventoDeVencimiento(resultado);
			const r = (await dispatch(
				addEvent(
					{
						userId,
						...(groupId ? { groupId } : {}),
						...(folderId ? { folderId, ...(folderName ? { folderName } : {}) } : {}),
						title: txt.titulo,
						description: txt.detalle,
						color: VENCIMIENTO_COLOR,
						...cuando,
						type: "vencimiento",
						...(vinculo?.movementRef ? { movementRef: vinculo.movementRef, movementSource: vinculo.movementSource || "manual" } : {}),
						...(vinculo?.noteRef ? { noteRef: vinculo.noteRef } : {}),
					},
					{ headers },
				),
			)) as { success: boolean; error?: string };
			if (!r?.success) fallas.push(`el vencimiento (${r?.error || "error"})`);
		}

		if (conCarpeta && anotar) {
			const r = (await dispatch(
				addNote(
					{ title: txt.anotacion, content: txt.anotacion, userId, folderId, kind: "anotacion", occurredAt: new Date().toISOString() },
					{ headers },
				),
			)) as { success: boolean; error?: string };
			if (!r?.success) fallas.push(`la anotación (${r?.error || "error"})`);
		}

		setGuardando(false);
		if (fallas.length) {
			setError(`No se pudo guardar ${fallas.join(" ni ")}.`);
			return;
		}
		dispatch(
			openSnackbar({
				open: true,
				message: `Vencimiento del ${formatDia(resultado.vencimientoConGracia || resultado.vencimiento, { conDia: false })} guardado`,
				variant: "alert",
				alert: { color: "success" },
				close: true,
			}),
		);
		onSaved?.();
		onClose();
	};

	return (
		<Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
			<DialogTitle>Calcular plazo</DialogTitle>
			<DialogContent dividers>
				<Stack spacing={2}>
					{folderName && (
						<Typography variant="body2" color="text.secondary">
							Carpeta: {folderName}
						</Typography>
					)}
					{inicial?.origen && (
						<Typography variant="body2" color="text.secondary" sx={{ bgcolor: "action.hover", borderRadius: 1, px: 1.5, py: 1 }}>
							Desde {inicial.origen}
						</Typography>
					)}
					<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
						<TextField
							label="Notificación"
							type="date"
							size="small"
							value={fecha}
							onChange={(e) => setFecha(e.target.value)}
							InputLabelProps={{ shrink: true }}
							fullWidth
						/>
						<TextField
							label="Días"
							size="small"
							value={dias}
							onChange={(e) => setDias(e.target.value.replace(/\D/g, "").slice(0, 3))}
							inputProps={{ inputMode: "numeric" }}
							sx={{ minWidth: 90 }}
						/>
						<ToggleButtonGroup size="small" exclusive value={tipo} onChange={(_, v) => v && setTipo(v)} sx={{ flexShrink: 0 }}>
							<ToggleButton value="habiles" sx={{ textTransform: "none", px: 1.5 }}>
								Hábiles
							</ToggleButton>
							<ToggleButton value="corridos" sx={{ textTransform: "none", px: 1.5 }}>
								Corridos
							</ToggleButton>
						</ToggleButtonGroup>
					</Stack>
					<TextField
						select
						label="Calendario"
						size="small"
						value={plantilla ?? ""}
						onChange={(e) => setPlantilla(e.target.value)}
						disabled={!plantilla}
						helperText={
							config?.porJurisdiccion && plantilla === config.plantillaSugerida
								? "Preseleccionado por la jurisdicción de la carpeta. Suma los feriados del estudio."
								: plantilla === PLANTILLA_NINGUNA
								? "Solo saltea sábados, domingos y los feriados del estudio."
								: "Suma los feriados del estudio."
						}
						inputProps={{ "data-testid": "calculadora-plantilla" }}
						fullWidth
					>
						{opcionesDePlantilla(config).map((o) => (
							<MenuItem key={o.id} value={o.id}>
								{o.nombre}
							</MenuItem>
						))}
					</TextField>
					{onOpenFeriados && (
						<Box sx={{ mt: "-8px !important", textAlign: "right" }}>
							<Button size="small" onClick={onOpenFeriados} sx={{ textTransform: "none" }}>
								Ver o cargar feriados
							</Button>
						</Box>
					)}
					<TextField
						label="Qué vence"
						size="small"
						value={descripcion}
						onChange={(e) => setDescripcion(e.target.value)}
						placeholder="Ej.: Contestar traslado de ANSES"
						inputProps={{ maxLength: 120 }}
						fullWidth
					/>

					<Box sx={{ p: 2, borderRadius: 1, bgcolor: "action.hover", minHeight: 88 }}>
						{calculando && !resultado ? (
							<CircularProgress size={22} />
						) : resultado ? (
							<>
								<Typography variant="caption" color="text.secondary">
									Vence el
								</Typography>
								<Typography variant="h4" sx={{ textTransform: "capitalize" }}>
									{formatDia(resultado.vencimiento)}
								</Typography>
								{resultado.vencimientoConGracia && (
									<Typography variant="body2" sx={{ mt: 0.5, fontWeight: 600 }} data-testid="calculadora-gracia-resultado">
										{textoGracia(resultado).replace(/^c/, "C")}. Así va a la agenda.
									</Typography>
								)}
								<Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
									Empieza a correr el {formatDia(resultado.inicioPlazo, { conDia: false })}
									{resultado.perfeccionamiento !== resultado.fechaNotificacion &&
										` (la notificación cayó en día inhábil y se tiene por hecha el ${formatDia(resultado.perfeccionamiento, {
											conDia: false,
										})})`}
									{resultado.prorrogado && ". El plazo terminaba en un día inhábil y pasa al siguiente hábil"}.
									{!resultado.vencimientoConGracia && " Sin plazo de gracia."}
								</Typography>
								{resultado.salteados.length > 0 && (
									<Box component="ul" sx={{ m: 0, mt: 1, pl: 2.5 }}>
										{agruparTramos(resultado.salteados).map((d) => (
											<Typography component="li" variant="body2" key={d.fecha}>
												{tramoTexto(d.fecha, d.hasta)}: {d.descripcion}
												{d.origen === "propio" ? " (feriado del estudio)" : ""}
											</Typography>
										))}
									</Box>
								)}
							</>
						) : (
							<Typography variant="body2" color="text.secondary">
								Completá la fecha de notificación y los días.
							</Typography>
						)}
					</Box>

					{resultado?.fueraDeCobertura && (
						<Alert severity="warning">
							El vencimiento cae después del último año cargado en el calendario ({resultado.coberturaHasta?.slice(0, 4)}): revisalo.
						</Alert>
					)}
					{resultado && resultado.sinVerificar.length > 0 && (
						<Alert severity="info">
							Algunos días inhábiles del cálculo son estimados y falta confirmarlos:{" "}
							{resultado.sinVerificar.map((d) => formatDia(d, { conDia: false })).join(", ")}.
						</Alert>
					)}
					{error && <Alert severity="error">{error}</Alert>}

					<Box>
						<FormControlLabel
							control={
								<Checkbox
									checked={conGracia}
									onChange={(e) => setConGracia(e.target.checked)}
									inputProps={{ "data-testid": "calculadora-gracia" } as React.InputHTMLAttributes<HTMLInputElement>}
								/>
							}
							label="Sumar el plazo de gracia (primeras horas del día hábil siguiente)"
						/>
						{enlazado ? (
							<Typography variant="body2" sx={{ py: 1 }}>
								Queda enlazado a esta fila del seguimiento y va a la agenda de la carpeta.
							</Typography>
						) : (
							<FormControlLabel
								control={<Checkbox checked={crearEvento} onChange={(e) => setCrearEvento(e.target.checked)} />}
								label={conCarpeta ? "Agregar el vencimiento a la agenda de la carpeta" : "Agregar el vencimiento a la agenda"}
							/>
						)}
						{conCarpeta && !vinculo?.noteRef && (
							<FormControlLabel
								control={<Checkbox checked={anotar} onChange={(e) => setAnotar(e.target.checked)} />}
								label="Anotarlo en el seguimiento"
							/>
						)}
					</Box>
				</Stack>
			</DialogContent>
			<DialogActions>
				<Button color="secondary" onClick={onClose} sx={{ textTransform: "none" }}>
					Cerrar
				</Button>
				<Button variant="contained" onClick={guardar} disabled={!resultado || !guardaAlgo || guardando} sx={{ textTransform: "none" }}>
					{guardando ? "Guardando…" : "Guardar"}
				</Button>
			</DialogActions>
		</Dialog>
	);
};

export default CalculadoraPlazoDialog;
