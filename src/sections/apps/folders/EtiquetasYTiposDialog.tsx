import React, { useEffect, useState } from "react";
import axios from "axios";
import {
	Alert,
	Box,
	Button,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	IconButton,
	MenuItem,
	Popover,
	Skeleton,
	Stack,
	TextField,
	Tooltip,
	Typography,
	Checkbox,
	FormControlLabel,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import { PALETA, colorVisible } from "utils/coloresSeguimiento";
import { Add, Trash } from "iconsax-react";
import { dispatch } from "store";
import { openSnackbar } from "store/reducers/snackbar";
import { useTeam } from "contexts/TeamContext";
import useEtiquetasExpediente, { Etiqueta } from "hooks/useEtiquetasExpediente";

// ==============================|| ETIQUETAS Y TIPOS: CONFIGURACIÓN CENTRAL ||============================== //
// Un solo lugar para lo que cada estudio define para sus carpetas: las etiquetas del expediente
// y las categorías de las anotaciones del Seguimiento (en el código, «tipos»), con cuánto se usa cada uno, y quién puede
// administrarlos. Se abre desde Mis Carpetas y desde la solapa Seguimiento.

export interface TipoAnotacion {
	_id?: string;
	nombre: string;
	letra: string;
	color: string;
}

interface Fijadas {
	visibilidad: "todos" | "propio";
	desfijan: "admins" | "editores";
}
const FIJADAS_DEFAULT: Fijadas = { visibilidad: "todos", desfijan: "admins" };

/**
 * Situación del expediente en Seguimiento como regla de la cuenta (17/12/2026, pedido de Estudio FS Abogados):
 * 'equipo' = todos ven lo mismo (por defecto); 'usuario' = cada integrante elige en sus preferencias.
 */
interface SituacionEquipo {
	regla: "equipo" | "usuario";
	aviso: boolean;
	cambios: boolean;
}
const SITUACION_DEFAULT: SituacionEquipo = { regla: "equipo", aviso: false, cambios: false };

interface Config {
	tipos: TipoAnotacion[];
	estados: Etiqueta[];
	quienConfigura: "admins" | "editores";
	/** Anotaciones fijadas: quién las ve fijadas y quién puede quitarlas. */
	fijadas?: Fijadas;
	situacion?: SituacionEquipo;
	uso: { estados: Record<string, number>; tipos: Record<string, number> };
	canConfig: boolean;
	/** Falso en una cuenta sin equipo: el diálogo no separa lo del equipo de lo personal. */
	enEquipo?: boolean;
	canPermisos: boolean;
}

const API = import.meta.env.VITE_BASE_URL;
// Orden en que se sugieren los colores al agregar una etiqueta (todos de la paleta).
const COLORES = ["#2e7d32", "#d32f2f", "#1565c0", "#ef6c00", "#6a1b9a", "#00838f", "#c2185b", "#8a94a6"];
const TIPOS_SUGERIDOS: TipoAnotacion[] = [
	{ nombre: "Procesal", letra: "P", color: "#1b2533" },
	{ nombre: "Extraprocesal", letra: "E", color: "#8a94a6" },
	{ nombre: "Pendiente", letra: "N", color: "#d32f2f" },
];

// Selector de color: una lista cerrada de muestras en lugar de la paleta entera del navegador.
// Un color guardado antes que no esté en la lista se sigue viendo en el botón.
const ColorInput = ({
	value,
	onChange,
	label,
	disabled,
}: {
	value: string;
	onChange: (v: string) => void;
	label: string;
	disabled?: boolean;
}) => {
	const [anchor, setAnchor] = useState<HTMLElement | null>(null);
	const actual = PALETA.find((c) => c.hex === String(value).toLowerCase());
	return (
		<>
			<Tooltip title={disabled ? actual?.nombre || "Color" : `Color${actual ? `: ${actual.nombre}` : ""}`}>
				<Box
					component="button"
					type="button"
					disabled={disabled}
					onClick={(e: React.MouseEvent<HTMLElement>) => setAnchor(e.currentTarget)}
					aria-label={label}
					data-testid="color-boton"
					sx={(theme) => ({
						width: 32,
						height: 32,
						p: 0,
						flexShrink: 0,
						borderRadius: 1,
						cursor: disabled ? "default" : "pointer",
						bgcolor: colorVisible(value, theme.palette.mode === "dark"),
						border: `1px solid ${alpha(theme.palette.text.primary, 0.3)}`,
					})}
				/>
			</Tooltip>
			<Popover
				open={Boolean(anchor)}
				anchorEl={anchor}
				onClose={() => setAnchor(null)}
				anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
			>
				<Box sx={{ p: 1.25, display: "grid", gridTemplateColumns: "repeat(5, 28px)", gap: 1 }}>
					{PALETA.map((c) => (
						<Tooltip key={c.hex} title={c.nombre}>
							<Box
								component="button"
								type="button"
								aria-label={c.nombre}
								data-testid="color-opcion"
								onClick={() => {
									onChange(c.hex);
									setAnchor(null);
								}}
								sx={(theme) => ({
									width: 28,
									height: 28,
									p: 0,
									borderRadius: 0.75,
									cursor: "pointer",
									bgcolor: colorVisible(c.hex, theme.palette.mode === "dark"),
									border: `1px solid ${alpha(theme.palette.text.primary, 0.25)}`,
									outline: actual?.hex === c.hex ? `2px solid ${theme.palette.primary.main}` : "none",
									outlineOffset: 2,
								})}
							/>
						</Tooltip>
					))}
				</Box>
			</Popover>
		</>
	);
};

// Encabezado de cada parte del diálogo: lo del equipo (lo define quien administra) y lo personal.
const Bloque = ({ titulo, quien, ayuda, separado }: { titulo: string; quien: string; ayuda: string; separado?: boolean }) => (
	<Box sx={{ mb: 2, ...(separado ? { pt: 2.5, borderTop: 1, borderColor: "divider" } : {}) }}>
		<Stack direction="row" spacing={1} alignItems="center">
			<Typography sx={{ fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "primary.main" }}>
				{titulo}
			</Typography>
			<Typography sx={{ fontSize: "0.7rem", color: "text.secondary" }}>· {quien}</Typography>
		</Stack>
		<Typography sx={{ fontSize: "0.78rem", color: "text.secondary" }}>{ayuda}</Typography>
	</Box>
);

const Seccion = ({ titulo, ayuda, children }: { titulo: string; ayuda: string; children: React.ReactNode }) => (
	<Box sx={{ mb: 3 }}>
		<Typography sx={{ fontSize: "0.92rem", fontWeight: 600 }}>{titulo}</Typography>
		<Typography sx={{ fontSize: "0.78rem", color: "text.secondary", mb: 1.25 }}>{ayuda}</Typography>
		{children}
	</Box>
);

const uso = (n: number | undefined, uno: string, muchos: string) => (
	<Typography sx={{ fontSize: "0.72rem", color: "text.secondary", width: 104, flexShrink: 0, textAlign: "right" }}>
		{n ? `${n} ${n === 1 ? uno : muchos}` : "Sin usar"}
	</Typography>
);

/** Opciones de Seguimiento de quien usa la app (16/12/2026): son personales, no de la cuenta ni del equipo. */
interface PrefsSeguimiento {
	situacionAviso: boolean;
	situacionCambios: boolean;
}
const PREFS_DEFAULT: PrefsSeguimiento = { situacionAviso: false, situacionCambios: false };

/** Las dos opciones de la situación: las usa la regla del equipo y las preferencias propias. */
const OpcionesSituacion = ({
	aviso,
	cambios,
	onChange,
	disabled,
	testId,
}: {
	aviso: boolean;
	cambios: boolean;
	onChange: (v: { aviso: boolean; cambios: boolean }) => void;
	disabled?: boolean;
	testId: string;
}) => (
	<Stack spacing={0.5} data-testid={testId}>
		<FormControlLabel
			disabled={disabled}
			control={
				<Checkbox
					size="small"
					checked={aviso}
					onChange={(e) => onChange({ aviso: e.target.checked, cambios })}
					inputProps={{ "aria-label": "Mostrar la situación del expediente arriba" }}
				/>
			}
			label={
				<Typography sx={{ fontSize: "0.85rem" }}>
					Mostrar la situación del expediente arriba{" "}
					<Box component="span" sx={{ color: "text.secondary", fontSize: "0.78rem" }}>
						(a despacho, en letra, y desde cuándo)
					</Box>
				</Typography>
			}
		/>
		<FormControlLabel
			disabled={disabled}
			control={
				<Checkbox
					size="small"
					checked={cambios}
					onChange={(e) => onChange({ aviso, cambios: e.target.checked })}
					inputProps={{ "aria-label": "Mostrar los cambios de situación en la lista" }}
				/>
			}
			label={
				<Typography sx={{ fontSize: "0.85rem" }}>
					Mostrar los cambios de situación en la lista{" "}
					<Box component="span" sx={{ color: "text.secondary", fontSize: "0.78rem" }}>
						(cada pase a despacho o a letra, junto a los movimientos)
					</Box>
				</Typography>
			}
		/>
	</Stack>
);

const AYUDA_SITUACION = "Para las carpetas del PJN: la situación que informa el portal aunque no haya un movimiento nuevo.";

interface Props {
	open: boolean;
	onClose: () => void;
	/** Después de guardar: las listas vigentes. */
	onSaved?: (cfg: { tipos: TipoAnotacion[]; etiquetas: Etiqueta[] }) => void;
}

const EtiquetasYTiposDialog = ({ open, onClose, onSaved }: Props) => {
	const { getRequestHeaders } = useTeam();
	const { guardar: guardarEtiquetas } = useEtiquetasExpediente();
	const [cfg, setCfg] = useState<Config | null>(null);
	const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([]);
	const [tipos, setTipos] = useState<TipoAnotacion[]>([]);
	const [quien, setQuien] = useState<"admins" | "editores">("admins");
	const [fijadas, setFijadas] = useState<Fijadas>(FIJADAS_DEFAULT);
	const [situacion, setSituacion] = useState<SituacionEquipo>(SITUACION_DEFAULT);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [prefs, setPrefs] = useState<PrefsSeguimiento>(PREFS_DEFAULT);
	const [prefsGuardadas, setPrefsGuardadas] = useState<PrefsSeguimiento>(PREFS_DEFAULT);

	useEffect(() => {
		if (!open) return;
		let vivo = true;
		axios
			.get(`${API}/api/seguimiento/preferencias`, { headers: getRequestHeaders() })
			.then((res) => {
				if (!vivo) return;
				// Las propias, aunque en el equipo mande la regla de la cuenta.
				const pr = res.data?.preferencias || {};
				const p = { ...PREFS_DEFAULT, ...(pr.personales || pr) };
				setPrefs(p);
				setPrefsGuardadas(p);
			})
			.catch(() => undefined);
		return () => {
			vivo = false;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	useEffect(() => {
		if (!open) return;
		let cancelled = false;
		setCfg(null);
		setError(null);
		axios
			.get(`${API}/api/seguimiento/config`, { headers: getRequestHeaders() })
			.then((res) => {
				if (cancelled) return;
				setCfg(res.data);
				setEtiquetas((res.data.estados || []).map((e: Etiqueta) => ({ ...e })));
				setTipos((res.data.tipos || []).map((t: TipoAnotacion) => ({ ...t })));
				setQuien(res.data.quienConfigura || "admins");
				setFijadas({ ...FIJADAS_DEFAULT, ...(res.data.fijadas || {}) });
				setSituacion({ ...SITUACION_DEFAULT, ...(res.data.situacion || {}) });
			})
			.catch((e) => !cancelled && setError(e?.response?.data?.message || "No se pudo cargar la configuración."));
		return () => {
			cancelled = true;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	const soloLectura = !cfg?.canConfig;
	const cambio = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
	const incompleto = etiquetas.some((e) => !e.nombre.trim()) || tipos.some((t) => !t.nombre.trim());

	const guardar = async () => {
		if (!cfg) return;
		setSaving(true);
		setError(null);
		try {
			const headers = getRequestHeaders();
			let etiquetasFinal = cfg.estados;
			let tiposFinal = cfg.tipos;
			if (cfg.canConfig && cambio(etiquetas, cfg.estados)) etiquetasFinal = await guardarEtiquetas(etiquetas);
			if (cfg.canConfig && cambio(tipos, cfg.tipos)) {
				const res = await axios.put(`${API}/api/seguimiento/tipos`, { tipos }, { headers });
				tiposFinal = res.data?.tipos || [];
			}
			if (cfg.canPermisos && quien !== cfg.quienConfigura)
				await axios.put(`${API}/api/seguimiento/config`, { quienConfigura: quien }, { headers });
			if (cfg.canPermisos && cambio(fijadas, { ...FIJADAS_DEFAULT, ...(cfg.fijadas || {}) }))
				await axios.put(`${API}/api/seguimiento/config`, { fijadas }, { headers });
			if (cfg.canPermisos && cambio(situacion, { ...SITUACION_DEFAULT, ...(cfg.situacion || {}) }))
				await axios.put(`${API}/api/seguimiento/config`, { situacion }, { headers });
			// Las preferencias personales las guarda cualquiera, también un lector.
			if (cambio(prefs, prefsGuardadas)) await axios.put(`${API}/api/seguimiento/preferencias`, prefs, { headers });
			dispatch(
				openSnackbar({ open: true, message: "Configuración guardada.", variant: "alert", alert: { color: "success" }, close: true }),
			);
			onSaved?.({ tipos: tiposFinal, etiquetas: etiquetasFinal });
			onClose();
		} catch (e: any) {
			setError(e?.response?.data?.message || "No se pudo guardar la configuración.");
		} finally {
			setSaving(false);
		}
	};

	return (
		<Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth data-testid="etiquetas-tipos-dialog">
			<DialogTitle sx={{ pb: 0.5 }}>Etiquetas y categorías</DialogTitle>
			<DialogContent>
				{error && (
					<Alert severity="error" sx={{ mb: 2 }}>
						{error}
					</Alert>
				)}
				{!cfg && !error && <Skeleton variant="rounded" height={220} />}
				{cfg && soloLectura && (
					<Alert severity="info" sx={{ mb: 2 }}>
						Tu rol en el equipo no permite modificar lo del equipo. Tus preferencias, al final, sí las podés cambiar.
					</Alert>
				)}
				{cfg && (
					<>
						{cfg.enEquipo && (
							<Bloque
								titulo="Del equipo"
								quien={cfg.quienConfigura === "editores" ? "Titular, administradores y editores" : "Titular y administradores"}
								ayuda={`Valen para todas las carpetas y todo el equipo.${soloLectura ? " Las podés ver, pero no modificar." : ""}`}
							/>
						)}
						<Seccion
							titulo="Etiquetas del expediente"
							ayuda="Se ponen en cada carpeta (por ejemplo «Haber reajustado» o «Embargo») para después filtrar Mis Carpetas y armar listados."
						>
							<Stack spacing={1}>
								{etiquetas.map((e, i) => (
									<Stack key={e._id || `nueva-${i}`} direction="row" spacing={1} alignItems="center" data-testid="etiqueta-config-fila">
										<ColorInput
											value={e.color}
											disabled={soloLectura}
											label={`Color de ${e.nombre || "etiqueta"}`}
											onChange={(color) => setEtiquetas((d) => d.map((x, j) => (j === i ? { ...x, color } : x)))}
										/>
										<TextField
											size="small"
											label="Nombre"
											value={e.nombre}
											InputProps={{ readOnly: soloLectura }}
											onChange={(ev) =>
												setEtiquetas((d) => d.map((x, j) => (j === i ? { ...x, nombre: ev.target.value.slice(0, 40) } : x)))
											}
											fullWidth
										/>
										{uso(e._id ? cfg.uso.estados[e._id] : 0, "carpeta", "carpetas")}
										{!soloLectura && (
											<Tooltip title="Quitar. Se saca también de las carpetas que la tenían.">
												<IconButton
													size="small"
													onClick={() => setEtiquetas((d) => d.filter((_, j) => j !== i))}
													aria-label="Quitar etiqueta"
												>
													<Trash size={16} />
												</IconButton>
											</Tooltip>
										)}
									</Stack>
								))}
							</Stack>
							{etiquetas.length === 0 && (
								<Typography sx={{ fontSize: "0.8rem", color: "text.secondary" }}>Todavía no hay etiquetas.</Typography>
							)}
							{!soloLectura && (
								<Button
									size="small"
									startIcon={<Add size={16} />}
									onClick={() => setEtiquetas((d) => [...d, { nombre: "", color: COLORES[d.length % COLORES.length] }])}
									disabled={etiquetas.length >= 60}
									sx={{ mt: 1 }}
								>
									Agregar etiqueta
								</Button>
							)}
						</Seccion>

						<Seccion
							titulo="Categorías de las anotaciones"
							ayuda="Se eligen al anotar en la solapa Seguimiento. Cada categoría tiene la letra de su botón y el color con que se ve la anotación."
						>
							<Stack spacing={1}>
								{tipos.map((t, i) => (
									<Stack key={t._id || `nuevo-${i}`} direction="row" spacing={1} alignItems="center" data-testid="tipo-config-fila">
										<ColorInput
											value={t.color}
											disabled={soloLectura}
											label={`Color de ${t.nombre || "categoría"}`}
											onChange={(color) => setTipos((d) => d.map((x, j) => (j === i ? { ...x, color } : x)))}
										/>
										<TextField
											size="small"
											label="Letra"
											value={t.letra}
											InputProps={{ readOnly: soloLectura }}
											onChange={(ev) =>
												setTipos((d) => d.map((x, j) => (j === i ? { ...x, letra: ev.target.value.slice(0, 2).toUpperCase() } : x)))
											}
											sx={{ width: 76, flexShrink: 0 }}
										/>
										<TextField
											size="small"
											label="Nombre"
											value={t.nombre}
											InputProps={{ readOnly: soloLectura }}
											onChange={(ev) => setTipos((d) => d.map((x, j) => (j === i ? { ...x, nombre: ev.target.value.slice(0, 30) } : x)))}
											fullWidth
										/>
										{uso(t._id ? cfg.uso.tipos[t._id] : 0, "anotación", "anotaciones")}
										{!soloLectura && (
											<Tooltip title="Quitar. Las anotaciones que la tenían quedan sin categoría.">
												<IconButton size="small" onClick={() => setTipos((d) => d.filter((_, j) => j !== i))} aria-label="Quitar categoría">
													<Trash size={16} />
												</IconButton>
											</Tooltip>
										)}
									</Stack>
								))}
							</Stack>
							{tipos.length === 0 && (
								<Typography sx={{ fontSize: "0.8rem", color: "text.secondary" }}>Todavía no hay categorías.</Typography>
							)}
							{!soloLectura && (
								<Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
									<Button
										size="small"
										startIcon={<Add size={16} />}
										onClick={() => setTipos((d) => [...d, { nombre: "", letra: "", color: "#1565c0" }])}
										disabled={tipos.length >= 12}
									>
										Agregar categoría
									</Button>
									{tipos.length === 0 && (
										<Button size="small" variant="outlined" onClick={() => setTipos(TIPOS_SUGERIDOS.map((t) => ({ ...t })))}>
											Usar Procesal, Extraprocesal y Pendiente
										</Button>
									)}
								</Stack>
							)}
						</Seccion>

						{cfg.canPermisos && (
							<Seccion
								titulo="Quién puede crearlas y modificarlas"
								ayuda="Un lector nunca puede. Poner y quitar etiquetas en una carpeta lo hace cualquiera que pueda editarla."
							>
								<TextField
									select
									size="small"
									value={quien}
									onChange={(e) => setQuien(e.target.value as "admins" | "editores")}
									inputProps={{ "data-testid": "quien-configura" }}
									sx={{ minWidth: 300 }}
								>
									<MenuItem value="admins">Solo el titular y los administradores</MenuItem>
									<MenuItem value="editores">También los editores</MenuItem>
								</TextField>
							</Seccion>
						)}

						{cfg.canPermisos && (
							<Seccion titulo="Anotaciones fijadas" ayuda="Las anotaciones fijadas quedan arriba en la solapa Seguimiento de cada carpeta.">
								<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
									<TextField
										select
										size="small"
										label="Quién las ve fijadas"
										value={fijadas.visibilidad}
										onChange={(e) => setFijadas((f) => ({ ...f, visibilidad: e.target.value as Fijadas["visibilidad"] }))}
										inputProps={{ "data-testid": "fijadas-visibilidad" }}
										sx={{ minWidth: 300 }}
									>
										<MenuItem value="todos">Todos los que acceden a la carpeta</MenuItem>
										<MenuItem value="propio">Solo quien la fijó</MenuItem>
									</TextField>
									{fijadas.visibilidad === "todos" && (
										<TextField
											select
											size="small"
											label="Quién puede quitarlas"
											value={fijadas.desfijan}
											onChange={(e) => setFijadas((f) => ({ ...f, desfijan: e.target.value as Fijadas["desfijan"] }))}
											inputProps={{ "data-testid": "fijadas-desfijan" }}
											sx={{ minWidth: 300 }}
										>
											<MenuItem value="admins">Solo el titular y los administradores</MenuItem>
											<MenuItem value="editores">También los editores</MenuItem>
										</TextField>
									)}
								</Stack>
							</Seccion>
						)}
						{cfg.enEquipo && (
							<Seccion
								titulo="Situación del expediente en Seguimiento"
								ayuda={`${AYUDA_SITUACION} ${
									situacion.regla === "equipo"
										? "Todo el equipo la ve igual en todas las carpetas."
										: "Cada integrante la elige en «Tus preferencias»."
								}`}
							>
								{cfg.canPermisos ? (
									<TextField
										select
										size="small"
										label="Quién la define"
										value={situacion.regla}
										onChange={(e) => setSituacion((v) => ({ ...v, regla: e.target.value as SituacionEquipo["regla"] }))}
										inputProps={{ "data-testid": "situacion-regla" }}
										sx={{ minWidth: 300, mb: situacion.regla === "equipo" ? 1 : 0 }}
									>
										<MenuItem value="equipo">Igual para todo el equipo</MenuItem>
										<MenuItem value="usuario">Cada integrante elige</MenuItem>
									</TextField>
								) : (
									<Typography sx={{ fontSize: "0.85rem", mb: 0.5 }} data-testid="situacion-regla-texto">
										{situacion.regla === "equipo" ? "La define el equipo para todos." : "Cada integrante la elige."}
									</Typography>
								)}
								{situacion.regla === "equipo" && (
									<OpcionesSituacion
										aviso={situacion.aviso}
										cambios={situacion.cambios}
										disabled={!cfg.canPermisos}
										onChange={(v) => setSituacion((x) => ({ ...x, ...v }))}
										testId="situacion-equipo"
									/>
								)}
							</Seccion>
						)}
						{(!cfg.enEquipo || situacion.regla === "usuario") && (
							<>
								{cfg.enEquipo ? (
									<Bloque
										titulo="Tus preferencias"
										quien="Solo para vos"
										ayuda="Cada integrante elige las suyas. Valen para todas tus carpetas y no cambian lo que ven los demás."
										separado
									/>
								) : (
									<Box sx={{ mb: 2, borderTop: 1, borderColor: "divider" }} />
								)}
								<Seccion titulo="Situación del expediente en Seguimiento" ayuda={AYUDA_SITUACION}>
									<OpcionesSituacion
										aviso={prefs.situacionAviso}
										cambios={prefs.situacionCambios}
										onChange={(v) => setPrefs({ situacionAviso: v.aviso, situacionCambios: v.cambios })}
										testId="preferencias-seguimiento"
									/>
								</Seccion>
							</>
						)}
					</>
				)}
			</DialogContent>
			<DialogActions sx={{ px: 3, pb: 2 }}>
				<Button onClick={onClose} disabled={saving} color="secondary">
					{soloLectura && !cambio(prefs, prefsGuardadas) ? "Cerrar" : "Cancelar"}
				</Button>
				{cfg && (!soloLectura || cfg.canPermisos || cambio(prefs, prefsGuardadas)) && (
					<Button onClick={guardar} disabled={saving || incompleto} variant="contained">
						{saving ? "Guardando…" : "Guardar"}
					</Button>
				)}
			</DialogActions>
		</Dialog>
	);
};

export default EtiquetasYTiposDialog;
