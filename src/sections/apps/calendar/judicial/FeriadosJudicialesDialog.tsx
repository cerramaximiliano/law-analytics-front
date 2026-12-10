import { useCallback, useEffect, useMemo, useState } from "react";
import {
	Alert,
	Box,
	Button,
	Chip,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	Divider,
	IconButton,
	MenuItem,
	Stack,
	Switch,
	TextField,
	Tooltip,
	Typography,
} from "@mui/material";
import { ArrowLeft2, ArrowRight2, Edit2, Trash } from "iconsax-react";

import {
	addFeriadoPropio,
	agruparTramos,
	CalendarioConfig,
	deleteFeriadoPropio,
	DiaInhabil,
	FeriadoPropio,
	formatDia,
	getCalendarioConfig,
	getCalendarioJudicial,
	setPlantillaActiva,
	TIPO_PROPIO_LABEL,
	TipoPropio,
	updateFeriadoPropio,
} from "api/calendarioJudicial";

interface Props {
	open: boolean;
	onClose: () => void;
	/** Se llama cuando cambia algo que la agenda tiene que volver a pedir. */
	onChanged?: () => void;
}

type Form = { id: string | null; desde: string; hasta: string; descripcion: string; tipo: TipoPropio };
const FORM_VACIO: Form = { id: null, desde: "", hasta: "", descripcion: "", tipo: "feriado" };

const rango = (desde: string, hasta: string) =>
	desde === hasta ? formatDia(desde) : `${formatDia(desde, { conDia: false })} al ${formatDia(hasta, { conDia: false })}`;

const FeriadosJudicialesDialog = ({ open, onClose, onChanged }: Props) => {
	const [config, setConfig] = useState<CalendarioConfig | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [guardando, setGuardando] = useState(false);
	const [anio, setAnio] = useState(new Date().getFullYear());
	const [plantillaDias, setPlantillaDias] = useState<DiaInhabil[] | null>(null);
	const [form, setForm] = useState<Form>(FORM_VACIO);
	const [formError, setFormError] = useState<string | null>(null);

	const cargarConfig = useCallback(async () => {
		const r = await getCalendarioConfig();
		if (r.success) setConfig(r.data);
		else setError(r.error);
	}, []);

	useEffect(() => {
		if (!open) return;
		setError(null);
		setForm(FORM_VACIO);
		setFormError(null);
		cargarConfig();
	}, [open, cargarConfig]);

	// Plantillas del sistema (un hub anterior solo conoce la de PJN).
	const plantillas = useMemo(
		() =>
			config?.plantillas ??
			(config ? [{ id: "pjn", nombre: config.plantilla.nombre, descripcion: "", activa: config.plantilla.activa }] : []),
		[config],
	);
	const [verId, setVerId] = useState<string | null>(null);
	const ver = plantillas.find((p) => p.id === verId) ?? plantillas.find((p) => p.activa) ?? null;
	const activa = !!ver;

	useEffect(() => {
		if (!open || !ver) return setPlantillaDias(null);
		let cancel = false;
		setPlantillaDias(null);
		getCalendarioJudicial(`${anio}-01-01`, `${anio}-12-31`, ver.id).then((r) => {
			if (cancel) return;
			if (r.success) setPlantillaDias(r.data.dias.filter((d) => d.origen === "plantilla"));
			else setError(r.error);
		});
		return () => {
			cancel = true;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open, ver?.id, anio]);

	const aplicar = (r: { success: true; data: CalendarioConfig } | { success: false; error: string }) => {
		if (!r.success) {
			setError(r.error);
			return false;
		}
		setConfig(r.data);
		setError(null);
		onChanged?.();
		return true;
	};

	const togglePlantilla = async (id: string, valor: boolean) => {
		setGuardando(true);
		if (aplicar(await setPlantillaActiva(valor, id)) && valor) setVerId(id);
		setGuardando(false);
	};

	const guardarPropio = async () => {
		if (!form.desde) return setFormError("Elegí la fecha");
		if (form.hasta && form.hasta < form.desde) return setFormError("La fecha final es anterior a la inicial");
		if (!form.descripcion.trim()) return setFormError("Escribí una descripción");
		setFormError(null);
		setGuardando(true);
		const body = { desde: form.desde, hasta: form.hasta || form.desde, descripcion: form.descripcion.trim(), tipo: form.tipo };
		const r = form.id ? await updateFeriadoPropio(form.id, body) : await addFeriadoPropio(body);
		if (aplicar(r)) setForm(FORM_VACIO);
		setGuardando(false);
	};

	const editar = (p: FeriadoPropio) => {
		setForm({ id: p._id, desde: p.desde, hasta: p.hasta === p.desde ? "" : p.hasta, descripcion: p.descripcion, tipo: p.tipo });
		setFormError(null);
	};

	const borrar = async (p: FeriadoPropio) => {
		setGuardando(true);
		if (aplicar(await deleteFeriadoPropio(p._id)) && form.id === p._id) setForm(FORM_VACIO);
		setGuardando(false);
	};

	const canManage = !!config?.canManage;
	const tramos = plantillaDias ? agruparTramos(plantillaDias) : [];

	return (
		<Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
			<DialogTitle>Feriados judiciales</DialogTitle>
			<DialogContent dividers>
				{!config && !error && (
					<Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
						<CircularProgress size={28} />
					</Box>
				)}
				{error && (
					<Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
						{error}
					</Alert>
				)}
				{config && (
					<Stack spacing={2.5}>
						<Box>
							<Typography variant="subtitle1" sx={{ mb: 0.5 }}>
								Calendarios judiciales
							</Typography>
							<Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
								Los mantiene Law||Analytics. Los activados se ofrecen en la agenda y en la calculadora de plazos de todo el equipo; al
								calcular un plazo se preselecciona el de la jurisdicción de la carpeta.
							</Typography>
							<Stack spacing={1}>
								{plantillas.map((p) => (
									<Stack key={p.id} direction="row" spacing={1} alignItems="flex-start" data-testid={`plantilla-${p.id}`}>
										<Switch
											checked={p.activa}
											disabled={!canManage || guardando}
											onChange={(e) => togglePlantilla(p.id, e.target.checked)}
											inputProps={{ "aria-label": `Activar ${p.nombre}` }}
										/>
										<Box sx={{ flex: 1, pt: 0.75 }}>
											<Typography variant="subtitle2">{p.nombre}</Typography>
											{p.descripcion && (
												<Typography variant="caption" color="text.secondary" component="div">
													{p.descripcion}
												</Typography>
											)}
										</Box>
										<Button
											size="small"
											onClick={() => setVerId(p.id)}
											disabled={ver?.id === p.id}
											sx={{ textTransform: "none", flexShrink: 0, mt: 0.25 }}
										>
											{ver?.id === p.id ? "Viendo" : "Ver días"}
										</Button>
									</Stack>
								))}
							</Stack>
							{!canManage && (
								<Typography variant="caption" color="text.secondary" component="div">
									Solo el titular o un administrador del equipo pueden cambiarlo.
								</Typography>
							)}

							{activa && (
								<Box sx={{ mt: 1.5 }}>
									<Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
										<IconButton size="small" onClick={() => setAnio((a) => a - 1)} aria-label="Año anterior">
											<ArrowLeft2 size={16} />
										</IconButton>
										<Typography variant="subtitle2">{anio}</Typography>
										<IconButton size="small" onClick={() => setAnio((a) => a + 1)} aria-label="Año siguiente">
											<ArrowRight2 size={16} />
										</IconButton>
									</Stack>
									{!plantillaDias ? (
										<CircularProgress size={20} />
									) : tramos.length === 0 ? (
										<Typography variant="body2" color="text.secondary">
											Todavía no hay días cargados para {anio}.
										</Typography>
									) : (
										<Stack spacing={0.75} sx={{ maxHeight: 260, overflowY: "auto", pr: 1 }}>
											{tramos.map((t) => (
												<Stack key={t.fecha} direction="row" spacing={1} alignItems="baseline">
													<Typography variant="body2" sx={{ minWidth: 190, fontVariantNumeric: "tabular-nums" }}>
														{rango(t.fecha, t.hasta)}
													</Typography>
													<Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
														{t.descripcion}
													</Typography>
													{!t.verificado && (
														<Tooltip title="Fecha estimada: falta confirmarla contra el decreto o la acordada del año">
															<Chip size="small" label="A confirmar" color="warning" variant="outlined" />
														</Tooltip>
													)}
												</Stack>
											))}
										</Stack>
									)}
								</Box>
							)}
						</Box>

						<Divider />

						<Box>
							<Typography variant="subtitle1" sx={{ mb: 0.5 }}>
								Feriados del estudio
							</Typography>
							<Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
								Asuetos o días en que el estudio no trabaja. Se suman al calendario y corren los plazos que calcules.
							</Typography>

							{config.propios.length === 0 ? (
								<Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
									No cargaste feriados propios.
								</Typography>
							) : (
								<Stack spacing={0.5} sx={{ mb: 1.5 }}>
									{config.propios.map((p) => (
										<Stack key={p._id} direction="row" spacing={1} alignItems="center">
											<Typography variant="body2" sx={{ minWidth: 190, fontVariantNumeric: "tabular-nums" }}>
												{rango(p.desde, p.hasta)}
											</Typography>
											<Typography variant="body2" sx={{ flex: 1 }}>
												{p.descripcion}
												<Typography component="span" variant="caption" color="text.secondary">
													{" "}
													· {TIPO_PROPIO_LABEL[p.tipo]}
												</Typography>
											</Typography>
											{canManage && (
												<>
													<Tooltip title="Editar">
														<IconButton size="small" onClick={() => editar(p)} disabled={guardando}>
															<Edit2 size={16} />
														</IconButton>
													</Tooltip>
													<Tooltip title="Borrar">
														<IconButton size="small" color="error" onClick={() => borrar(p)} disabled={guardando}>
															<Trash size={16} />
														</IconButton>
													</Tooltip>
												</>
											)}
										</Stack>
									))}
								</Stack>
							)}

							{canManage && (
								<Box sx={{ p: 1.5, borderRadius: 1, border: 1, borderColor: "divider" }}>
									<Typography variant="subtitle2" sx={{ mb: 1 }}>
										{form.id ? "Editar feriado" : "Agregar feriado"}
									</Typography>
									<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mb: 1.5 }}>
										<TextField
											label="Fecha"
											type="date"
											size="small"
											value={form.desde}
											onChange={(e) => setForm((f) => ({ ...f, desde: e.target.value }))}
											InputLabelProps={{ shrink: true }}
											fullWidth
										/>
										<TextField
											label="Hasta (opcional)"
											type="date"
											size="small"
											value={form.hasta}
											onChange={(e) => setForm((f) => ({ ...f, hasta: e.target.value }))}
											InputLabelProps={{ shrink: true }}
											inputProps={{ min: form.desde || undefined }}
											fullWidth
										/>
									</Stack>
									<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
										<TextField
											label="Descripción"
											size="small"
											value={form.descripcion}
											onChange={(e) => setForm((f) => ({ ...f, descripcion: e.target.value }))}
											inputProps={{ maxLength: 120 }}
											placeholder="Ej.: Asueto por acordada"
											fullWidth
										/>
										<TextField
											select
											label="Tipo"
											size="small"
											value={form.tipo}
											onChange={(e) => setForm((f) => ({ ...f, tipo: e.target.value as TipoPropio }))}
											sx={{ minWidth: 200 }}
										>
											{(Object.keys(TIPO_PROPIO_LABEL) as TipoPropio[]).map((k) => (
												<MenuItem key={k} value={k}>
													{TIPO_PROPIO_LABEL[k]}
												</MenuItem>
											))}
										</TextField>
									</Stack>
									{formError && (
										<Typography variant="caption" color="error" component="div" sx={{ mt: 1 }}>
											{formError}
										</Typography>
									)}
									<Stack direction="row" spacing={1} justifyContent="flex-end" sx={{ mt: 1.5 }}>
										{form.id && (
											<Button size="small" color="secondary" onClick={() => setForm(FORM_VACIO)} sx={{ textTransform: "none" }}>
												Cancelar edición
											</Button>
										)}
										<Button size="small" variant="contained" onClick={guardarPropio} disabled={guardando} sx={{ textTransform: "none" }}>
											{form.id ? "Guardar cambios" : "Agregar"}
										</Button>
									</Stack>
								</Box>
							)}
						</Box>
					</Stack>
				)}
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose} sx={{ textTransform: "none" }}>
					Cerrar
				</Button>
			</DialogActions>
		</Dialog>
	);
};

export default FeriadosJudicialesDialog;
