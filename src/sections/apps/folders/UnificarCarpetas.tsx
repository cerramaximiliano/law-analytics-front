import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import {
	Alert,
	Autocomplete,
	Box,
	Button,
	Chip,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	FormControlLabel,
	Radio,
	RadioGroup,
	Stack,
	TextField,
	Typography,
} from "@mui/material";
import { dispatch } from "store";
import { openSnackbar } from "store/reducers/snackbar";
import { useTeam } from "contexts/TeamContext";

// ==============================|| UNIFICAR UNA CARPETA MANUAL CON ESTA ||============================== //
// La carpeta manual (por ejemplo, la de la etapa administrativa) se une a la del expediente: todo lo cargado pasa
// a esta y la manual desaparece. El servidor sugiere candidatas por documento o por nombre; nunca unifica solo.
// El par es siempre una manual + una vinculada a un portal, y queda la vinculada. Se inicia desde cualquiera de las
// dos: el servidor dice qué es la carpeta abierta (`modo`) y devuelve las del otro tipo.
//   "recibe"  → carpeta vinculada: se elige la manual que se le une.
//   "se_une"  → carpeta manual: se elige la vinculada que queda; al terminar se navega a ella.
// Solo titular y administradores (`canUnificar`).

const API = import.meta.env.VITE_BASE_URL;

export type ModoUnificar = "recibe" | "se_une";

// Reglas del equipo en que las dos carpetas se contradicen (responsables, regla de avisos, nota de «importante»,
// creador de la manual). El servidor no las resuelve solo: hay que mandar una decisión por cada una.
interface Conflicto {
	tipo: "responsables" | "avisos" | "importante" | "creador";
	vinculada?: string[] | string;
	manual?: string[] | string;
	opciones: string[];
	nombres?: Record<string, string>;
}

// Mismos rótulos que el selector de avisos de la carpeta (FolderTeamPanel).
const POLITICA: Record<string, string> = { equipo: "Según el equipo", responsables: "Solo responsables", todos: "Todos" };

function textoConflicto(c: Conflicto): { titulo: string; ayuda: string; opciones: Record<string, string> } {
	const nombres = (v: unknown) => (Array.isArray(v) ? v.map((id) => c.nombres?.[id] || "Integrante").join(", ") : "");
	if (c.tipo === "responsables") {
		return {
			titulo: "Responsables",
			ayuda: "Son quienes reciben los avisos y, con visibilidad «Solo lo suyo», quienes ven la carpeta.",
			opciones: {
				unir: `Los de las dos (${[...new Set(`${nombres(c.vinculada)}, ${nombres(c.manual)}`.split(", "))].join(", ")})`,
				vinculada: `Solo los de la vinculada (${nombres(c.vinculada)})`,
				manual: `Solo los de la manual (${nombres(c.manual)})`,
			},
		};
	}
	if (c.tipo === "avisos") {
		return {
			titulo: "Avisos de la carpeta",
			ayuda: "A quién se le avisan los movimientos y vencimientos de esta carpeta.",
			opciones: {
				vinculada: `Como en la vinculada: «${POLITICA[String(c.vinculada)] || c.vinculada}»`,
				manual: `Como en la manual: «${POLITICA[String(c.manual)] || c.manual}»`,
			},
		};
	}
	if (c.tipo === "importante") {
		return {
			titulo: "Nota de expediente importante",
			ayuda: "Las dos están marcadas como importantes, con notas distintas.",
			opciones: { vinculada: `La de la vinculada: «${c.vinculada || "sin nota"}»`, manual: `La de la manual: «${c.manual}»` },
		};
	}
	const quien = c.nombres?.[String(c.manual)] || "Un integrante";
	return {
		titulo: "Quien creó la carpeta manual",
		ayuda: `${quien} creó la carpeta manual y no es responsable de ninguna de las dos. Si tiene visibilidad «Solo lo suyo», deja de ver lo que cargó.`,
		opciones: { sumar: `Sumar a ${quien} como responsable`, no: "No sumarlo" },
	};
}

export interface CarpetaManual {
	_id: string;
	folderName: string;
	materia?: string | null;
	archived?: boolean;
	motivo?: "documento" | "nombre";
	detalle?: string;
}

const ETIQUETAS: [string, string, string][] = [
	["anotaciones", "anotación", "anotaciones"],
	["movimientos", "movimiento", "movimientos"],
	["eventos", "evento o vencimiento", "eventos y vencimientos"],
	["tareas", "tarea", "tareas"],
	["calculos", "cálculo", "cálculos"],
	["contactos", "contacto", "contactos"],
	["documentos", "documento", "documentos"],
	["escritos", "escrito", "escritos"],
	["cartas", "carta", "cartas"],
	["miAnses", "seguimiento de Mi ANSES (con lo leído)", "seguimientos de Mi ANSES"],
	["tramitesAnses", "trámite de ANSES cargado a mano", "trámites de ANSES cargados a mano"],
];

export function useUnificarCarpetas(folderId: string | undefined, habilitado: boolean, onUnificada: (quedaId: string) => void) {
	const { getRequestHeaders } = useTeam();
	const [canUnificar, setCanUnificar] = useState(false);
	const [modo, setModo] = useState<ModoUnificar>("recibe");
	const [sugerencias, setSugerencias] = useState<CarpetaManual[]>([]);
	const [open, setOpen] = useState(false);
	const [inicial, setInicial] = useState<CarpetaManual | null>(null);

	const cargar = useCallback(async () => {
		if (!folderId || !habilitado) {
			setCanUnificar(false);
			setSugerencias([]);
			return;
		}
		try {
			const res = await axios.get(`${API}/api/folders/${folderId}/unificar/candidatas?sugerencias=1`, {
				headers: getRequestHeaders(),
				withCredentials: true,
			});
			setCanUnificar(!!res.data?.canUnificar);
			setModo(res.data?.modo === "se_une" ? "se_une" : "recibe");
			setSugerencias(res.data?.sugerencias || []);
		} catch {
			setCanUnificar(false);
			setSugerencias([]);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [folderId, habilitado]);

	useEffect(() => {
		cargar();
	}, [cargar]);

	const abrir = (origen: CarpetaManual | null = null) => {
		setInicial(origen);
		setOpen(true);
	};

	const descartar = async (origen: CarpetaManual) => {
		setSugerencias((prev) => prev.filter((s) => s._id !== origen._id));
		// La marca se guarda en la vinculada, se descarte desde el lado que sea.
		const [vinculadaId, manualId] = modo === "se_une" ? [origen._id, folderId] : [folderId, origen._id];
		try {
			await axios.post(
				`${API}/api/folders/${vinculadaId}/unificar/descartar`,
				{ origenId: manualId },
				{ headers: getRequestHeaders(), withCredentials: true },
			);
		} catch {
			cargar();
		}
	};

	const dialog =
		folderId && open ? (
			<UnificarDialog
				folderId={folderId}
				modo={modo}
				inicial={inicial}
				onClose={() => setOpen(false)}
				onUnificada={(quedaId) => {
					setOpen(false);
					onUnificada(quedaId);
				}}
			/>
		) : null;

	return { canUnificar, modo, sugerencias, abrir, descartar, dialog };
}

export const UnificarSugerencia: React.FC<{
	modo: ModoUnificar;
	sugerencias: CarpetaManual[];
	onUnificar: (c: CarpetaManual) => void;
	onDescartar: (c: CarpetaManual) => void;
}> = ({ modo, sugerencias, onUnificar, onDescartar }) => (
	<Stack spacing={1} sx={{ mb: 1.5 }}>
		{sugerencias.map((s) => (
			<Alert
				key={s._id}
				severity="info"
				data-testid="unificar-sugerencia"
				action={
					<Stack direction="row" spacing={0.5}>
						<Button color="inherit" size="small" onClick={() => onDescartar(s)} sx={{ textTransform: "none" }}>
							Son distintas
						</Button>
						<Button
							variant="contained"
							size="small"
							onClick={() => onUnificar(s)}
							sx={{ textTransform: "none" }}
							data-testid="unificar-sugerencia-ok"
						>
							Unificar
						</Button>
					</Stack>
				}
			>
				{modo === "se_une"
					? "Hay una carpeta vinculada que parece de la misma persona: "
					: "Tenés una carpeta manual que parece de la misma persona: "}
				<strong>{s.folderName}</strong>
				{s.archived ? " (archivada)" : ""}
				{s.motivo === "documento" ? ` — mismo CUIT/DNI que ${s.detalle}. ` : " — mismo nombre que la parte actora. "}
				{modo === "se_une"
					? "Podés unir esta carpeta a esa y conservar todo lo que cargaste."
					: "Podés unirla a esta y conservar todo lo que cargaste."}
			</Alert>
		))}
	</Stack>
);

const UnificarDialog: React.FC<{
	folderId: string;
	modo: ModoUnificar;
	inicial: CarpetaManual | null;
	onClose: () => void;
	onUnificada: (quedaId: string) => void;
}> = ({ folderId, modo, inicial, onClose, onUnificada }) => {
	const { getRequestHeaders } = useTeam();
	const [opciones, setOpciones] = useState<CarpetaManual[]>(inicial ? [inicial] : []);
	const [buscar, setBuscar] = useState("");
	const [origen, setOrigen] = useState<CarpetaManual | null>(inicial);
	const [contenido, setContenido] = useState<Record<string, number> | null>(null);
	const [cargando, setCargando] = useState(false);
	const [guardando, setGuardando] = useState(false);
	const [error, setError] = useState("");
	const [conflictos, setConflictos] = useState<Conflicto[]>([]);
	const [decisiones, setDecisiones] = useState<Record<string, string>>({});
	const faltaDecidir = conflictos.some((c) => !decisiones[c.tipo]);
	const seUne = modo === "se_une";
	// Quién queda (la vinculada) y quién se une (la manual), según desde dónde se abrió.
	const par = (otra: CarpetaManual) => (seUne ? { destinoId: otra._id, origenId: folderId } : { destinoId: folderId, origenId: otra._id });

	useEffect(() => {
		let vigente = true;
		const t = setTimeout(async () => {
			setCargando(true);
			try {
				const res = await axios.get(`${API}/api/folders/${folderId}/unificar/candidatas`, {
					params: { buscar },
					headers: getRequestHeaders(),
					withCredentials: true,
				});
				if (vigente) setOpciones(res.data?.carpetas || []);
			} catch {
				if (vigente) setOpciones([]);
			} finally {
				if (vigente) setCargando(false);
			}
		}, 300);
		return () => {
			vigente = false;
			clearTimeout(t);
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [folderId, buscar]);

	useEffect(() => {
		setContenido(null);
		setConflictos([]);
		setDecisiones({});
		setError("");
		if (!origen) return;
		let vigente = true;
		const { destinoId, origenId } = par(origen);
		axios
			.get(`${API}/api/folders/${destinoId}/unificar/previa`, {
				params: { origen: origenId },
				headers: getRequestHeaders(),
				withCredentials: true,
			})
			.then((res) => {
				if (!vigente) return;
				setConflictos(res.data?.conflictos || []);
				setContenido(res.data?.contenido || {});
			})
			.catch((e) => vigente && setError(e?.response?.data?.message || "No se pudo leer la carpeta."));
		return () => {
			vigente = false;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [folderId, origen?._id]);

	const unificar = async () => {
		if (!origen) return;
		setGuardando(true);
		setError("");
		const { destinoId, origenId } = par(origen);
		try {
			await axios.post(
				`${API}/api/folders/${destinoId}/unificar`,
				{ origenId, decisiones },
				{ headers: getRequestHeaders(), withCredentials: true },
			);
			dispatch(
				openSnackbar({
					open: true,
					message: seUne ? `Esta carpeta quedó unida a «${origen.folderName}».` : `«${origen.folderName}» quedó unida a esta carpeta.`,
					variant: "alert",
					alert: { color: "success" },
					close: true,
				}),
			);
			onUnificada(destinoId);
		} catch (e: any) {
			if (Array.isArray(e?.response?.data?.conflictos)) setConflictos(e.response.data.conflictos);
			setError(e?.response?.data?.message || "No se pudieron unificar las carpetas.");
		} finally {
			setGuardando(false);
		}
	};

	const partes = contenido
		? ETIQUETAS.filter(([k]) => contenido[k] > 0).map(([k, uno, varios]) => `${contenido[k]} ${contenido[k] === 1 ? uno : varios}`)
		: [];

	return (
		<Dialog open onClose={guardando ? undefined : onClose} maxWidth="sm" fullWidth data-testid="unificar-dialog">
			<DialogTitle>{seUne ? "Unir esta carpeta a una vinculada" : "Unir una carpeta manual a esta"}</DialogTitle>
			<DialogContent dividers>
				<Stack spacing={2}>
					<Typography variant="body2" color="text.secondary">
						{seUne
							? "Elegí la carpeta vinculada a un portal judicial a la que querés unir esta. Todo lo que cargaste acá pasa a esa carpeta y esta deja de existir."
							: "Elegí la carpeta manual que querés unir a esta (por ejemplo, la de la etapa administrativa). Todo lo que cargaste ahí pasa a esta carpeta y la manual deja de existir."}
					</Typography>
					<Autocomplete
						options={opciones}
						value={origen}
						loading={cargando}
						onChange={(_e, v) => setOrigen(v)}
						onInputChange={(_e, v, motivo) => motivo === "input" && setBuscar(v)}
						filterOptions={(x) => x}
						getOptionLabel={(o) => o.folderName || ""}
						isOptionEqualToValue={(a, b) => a._id === b._id}
						noOptionsText={seUne ? "No hay carpetas vinculadas con ese nombre" : "No hay carpetas manuales con ese nombre"}
						loadingText="Buscando…"
						renderOption={(props, o) => (
							<li {...props} key={o._id}>
								<Box sx={{ flex: 1, minWidth: 0 }}>
									<Typography variant="body2" noWrap>
										{o.folderName}
									</Typography>
									{o.materia && (
										<Typography variant="caption" color="text.secondary" noWrap>
											{o.materia}
										</Typography>
									)}
								</Box>
								{o.archived && <Chip size="small" label="Archivada" sx={{ ml: 1 }} />}
							</li>
						)}
						renderInput={(params) => (
							<TextField
								{...params}
								label={seUne ? "Carpeta vinculada" : "Carpeta manual"}
								placeholder="Buscá por nombre"
								inputProps={{ ...params.inputProps, "data-testid": "unificar-buscar" }}
							/>
						)}
					/>
					{origen && !contenido && !error && <CircularProgress size={20} />}
					{origen && contenido && (
						<Alert severity="warning" data-testid="unificar-previa">
							{partes.length
								? `Pasan a ${seUne ? "esa" : "esta"} carpeta: ${partes.join(", ")}.`
								: `${seUne ? "Esta carpeta" : "La carpeta manual"} no tiene nada cargado.`}{" "}
							La carpeta queda con los datos del expediente (carátula, número, fuero, jurisdicción y juzgado). De la manual se conserva el
							historial y una ficha con su nombre, descripción y fechas. {seUne ? "Esta carpeta deja de existir. " : ""}
							<strong>No se puede deshacer.</strong>
						</Alert>
					)}
					{origen && contenido && conflictos.length > 0 && (
						<Stack spacing={1.5} data-testid="unificar-conflictos">
							<Typography variant="subtitle2">Las dos carpetas tienen reglas del equipo distintas. Elegí cuál queda:</Typography>
							{conflictos.map((c) => {
								const t = textoConflicto(c);
								return (
									<Box key={c.tipo} sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1.5 }}>
										<Typography variant="body2" sx={{ fontWeight: 600 }}>
											{t.titulo}
										</Typography>
										<Typography variant="caption" color="text.secondary">
											{t.ayuda}
										</Typography>
										<RadioGroup
											value={decisiones[c.tipo] || ""}
											onChange={(e) => setDecisiones((prev) => ({ ...prev, [c.tipo]: e.target.value }))}
											aria-label={t.titulo}
										>
											{c.opciones.map((o) => (
												<FormControlLabel
													key={o}
													value={o}
													control={<Radio size="small" inputProps={{ "data-testid": `unificar-${c.tipo}-${o}` } as any} />}
													label={<Typography variant="body2">{t.opciones[o] || o}</Typography>}
												/>
											))}
										</RadioGroup>
									</Box>
								);
							})}
						</Stack>
					)}
					{error && (
						<Alert severity="error" data-testid="unificar-error">
							{error}
						</Alert>
					)}
				</Stack>
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose} disabled={guardando} color="inherit">
					Cancelar
				</Button>
				<Button
					variant="contained"
					onClick={unificar}
					disabled={!origen || !contenido || guardando || faltaDecidir}
					data-testid="unificar-confirmar"
				>
					{guardando ? "Unificando…" : "Unificar carpetas"}
				</Button>
			</DialogActions>
		</Dialog>
	);
};
