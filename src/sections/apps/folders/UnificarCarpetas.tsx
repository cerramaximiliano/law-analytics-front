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
			.then((res) => vigente && setContenido(res.data?.contenido || {}))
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
			await axios.post(`${API}/api/folders/${destinoId}/unificar`, { origenId }, { headers: getRequestHeaders(), withCredentials: true });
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
				<Button variant="contained" onClick={unificar} disabled={!origen || !contenido || guardando} data-testid="unificar-confirmar">
					{guardando ? "Unificando…" : "Unificar carpetas"}
				</Button>
			</DialogActions>
		</Dialog>
	);
};
