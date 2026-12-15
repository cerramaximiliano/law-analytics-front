/**
 * Diálogo «Re-sincronizar» de una cuenta de portal (PJN y SCBA; 2/11/2026, la-ads §2.2).
 *
 * Antes de hacer nada muestra qué va a pasar: las carpetas eliminadas que se pueden traer de vuelta (casilla
 * opcional, apagada por defecto), las causas que ya no figuran en el portal (solo informativo: siguen en
 * Law||Analytics y se actualizan mientras sean públicas), el cupo y la última sincronización.
 *
 * Las eliminadas se eligen una por una (11/12/2026): con más de una, ninguna viene marcada. Antes venían
 * todas, y una papelera de casi 2.000 carpetas se restauraba entera con un solo clic. Hay buscador,
 * «todas / ninguna» sobre lo filtrado y se dibujan como mucho MAX_FILAS filas.
 */
import { useEffect, useMemo, useState } from "react";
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
	Divider,
	FormControlLabel,
	InputAdornment,
	Link,
	List,
	ListItem,
	ListItemIcon,
	ListItemText,
	Stack,
	TextField,
	Typography,
} from "@mui/material";
import { Refresh2, SearchNormal1 } from "iconsax-react";

/** Tope de filas dibujadas: la papelera puede tener miles y el resto se alcanza con el buscador. */
export const MAX_FILAS = 100;
/** Desde cuántas eliminadas se muestra el buscador. */
const BUSCADOR_DESDE = 8;

const normalizar = (v: string) =>
	v
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "");
export interface ResyncPreviewFolder {
	_id: string;
	folderName: string;
	expediente: string | null;
	archived: boolean;
	deletedAt?: string | null;
	listRemovedAt?: string | null;
}

/** Exclusión anterior a la papelera (SCBA, S4): la carpeta ya no existe; el worker la recrea al restaurar. */
export interface ResyncExcludedCausa {
	key: { scbaIdCausa: string; scbaIdOrganismo: string };
	folderName: string;
	expediente: string | null;
	excludedAt?: string | null;
}

export interface ResyncPreview {
	syncInProgress: boolean;
	lastSync: string | null;
	trashed: { count: number; folders: ResyncPreviewFolder[] };
	excluded?: { count: number; causas: ResyncExcludedCausa[] };
	removed: { count: number; folders: ResyncPreviewFolder[] };
	quota: { remaining: number | null };
}

export interface ResyncSelection {
	restoreFolderIds: string[];
	restoreExcluded: { scbaIdCausa: string; scbaIdOrganismo: string }[];
}

interface Props {
	open: boolean;
	title: string;
	loading: boolean;
	submitting: boolean;
	preview: ResyncPreview | null;
	error?: string | null;
	onClose: () => void;
	onConfirm: (selection: ResyncSelection) => void;
}

const fecha = (v?: string | null) =>
	v ? new Date(v).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" }) : null;

const PortalResyncDialog = ({ open, title, loading, submitting, preview, error, onClose, onConfirm }: Props) => {
	const [restaurar, setRestaurar] = useState(false);
	const [elegidas, setElegidas] = useState<Set<string>>(new Set());
	const [busqueda, setBusqueda] = useState("");
	const exclKey = (k: { scbaIdCausa: string; scbaIdOrganismo: string }) => `excl:${k.scbaIdCausa}|${k.scbaIdOrganismo}`;

	// Cada vez que se abre arranca con la casilla apagada. Con una sola eliminada queda marcada (no hay nada que
	// elegir); con varias no se marca ninguna: las elige quien re-sincroniza.
	useEffect(() => {
		if (!open) return;
		setRestaurar(false);
		setBusqueda("");
		const ids = [...(preview?.trashed.folders || []).map((f) => f._id), ...(preview?.excluded?.causas || []).map((c) => exclKey(c.key))];
		setElegidas(new Set(ids.length === 1 ? ids : []));
	}, [open, preview]);

	const eliminadas = useMemo(
		() => [
			...(preview?.trashed.folders || []).map((f) => ({
				id: f._id,
				folderName: f.folderName,
				expediente: f.expediente,
				fecha: f.deletedAt,
				archived: f.archived,
				anterior: false,
			})),
			...(preview?.excluded?.causas || []).map((c) => ({
				id: exclKey(c.key),
				folderName: c.folderName,
				expediente: c.expediente,
				fecha: c.excludedAt,
				archived: false,
				anterior: true,
			})),
		],
		[preview],
	);
	const filtradas = useMemo(() => {
		const q = normalizar(busqueda.trim());
		if (!q) return eliminadas;
		return eliminadas.filter((f) => normalizar(`${f.folderName || ""} ${f.expediente || ""}`).includes(q));
	}, [eliminadas, busqueda]);
	const visibles = filtradas.slice(0, MAX_FILAS);
	const bajas = preview?.removed.folders || [];
	const seleccionadas = useMemo(() => (restaurar ? eliminadas.filter((f) => elegidas.has(f.id)) : []), [restaurar, eliminadas, elegidas]);
	const seleccion = (): ResyncSelection => ({
		restoreFolderIds: seleccionadas.filter((f) => !f.anterior).map((f) => f.id),
		restoreExcluded: (preview?.excluded?.causas || []).filter((c) => elegidas.has(exclKey(c.key))).map((c) => c.key),
	});
	const cupo = preview?.quota.remaining;
	const activasARestaurar = seleccionadas.filter((f) => !f.archived).length;
	const sinCupo = typeof cupo === "number" && activasARestaurar > cupo;

	/** Marca o desmarca todo lo filtrado (no solo las filas dibujadas), sin tocar el resto de la selección. */
	const marcarFiltradas = (marcar: boolean) =>
		setElegidas((prev) => {
			const next = new Set(prev);
			for (const f of filtradas) {
				if (marcar) next.add(f.id);
				else next.delete(f.id);
			}
			return next;
		});

	const toggle = (id: string) =>
		setElegidas((prev) => {
			const next = new Set(prev);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});

	return (
		<Dialog open={open} onClose={() => !submitting && onClose()} maxWidth="sm" fullWidth>
			<DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1, fontSize: "1rem" }}>
				<Refresh2 size={20} /> {title}
			</DialogTitle>
			<DialogContent dividers>
				{loading && (
					<Stack alignItems="center" sx={{ py: 3 }}>
						<CircularProgress size={28} />
					</Stack>
				)}
				{!loading && error && <Alert severity="error">{error}</Alert>}
				{!loading && preview && (
					<Stack spacing={2}>
						<Typography variant="body2" color="text.secondary">
							Se vuelve a leer la lista completa de tu cuenta del portal y se agregan las causas que todavía no están en Law||Analytics. Si
							superan el cupo del plan, quedan archivadas.
							{preview.lastSync && <> Última sincronización: {fecha(preview.lastSync)}.</>}
						</Typography>

						{preview.syncInProgress && <Alert severity="warning">Ya hay una sincronización en curso. Esperá a que termine.</Alert>}

						{eliminadas.length > 0 && (
							<Box>
								<FormControlLabel
									control={
										<Checkbox checked={restaurar} onChange={(e) => setRestaurar(e.target.checked)} data-testid="pjn-resync-restore" />
									}
									label={
										<Typography variant="body2">
											{eliminadas.length === 1
												? "Traer de vuelta la carpeta que eliminaste (con sus tareas, eventos y notas)"
												: `Traer de vuelta carpetas que eliminaste: elegí cuáles entre las ${eliminadas.length} (vuelven con sus tareas, eventos y notas)`}
										</Typography>
									}
								/>
								{restaurar && eliminadas.length > 1 && (
									<Stack spacing={1} sx={{ pl: 1, mb: 0.5 }}>
										{eliminadas.length >= BUSCADOR_DESDE && (
											<TextField
												size="small"
												fullWidth
												placeholder="Buscar por carátula o número de expediente"
												value={busqueda}
												onChange={(e) => setBusqueda(e.target.value)}
												inputProps={{ "data-testid": "pjn-resync-search", "aria-label": "Buscar carpetas eliminadas" }}
												InputProps={{
													startAdornment: (
														<InputAdornment position="start">
															<SearchNormal1 size={16} />
														</InputAdornment>
													),
												}}
											/>
										)}
										<Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
											<Typography variant="caption" color="text.secondary" data-testid="pjn-resync-count">
												{seleccionadas.length === 0
													? "Ninguna elegida"
													: seleccionadas.length === 1
													? "1 elegida"
													: `${seleccionadas.length} elegidas`}
												{busqueda.trim() ? ` · ${filtradas.length} ${filtradas.length === 1 ? "coincide" : "coinciden"}` : ""}
											</Typography>
											<Link
												component="button"
												type="button"
												variant="caption"
												underline="hover"
												onClick={() => marcarFiltradas(true)}
												disabled={filtradas.length === 0}
												data-testid="pjn-resync-all"
											>
												{busqueda.trim() ? `Marcar las ${filtradas.length} que coinciden` : `Marcar las ${eliminadas.length}`}
											</Link>
											<Link
												component="button"
												type="button"
												variant="caption"
												underline="hover"
												onClick={() => (busqueda.trim() ? marcarFiltradas(false) : setElegidas(new Set()))}
												data-testid="pjn-resync-none"
											>
												Desmarcar
											</Link>
										</Stack>
									</Stack>
								)}
								<List dense disablePadding sx={{ maxHeight: 220, overflowY: "auto", pl: 1 }}>
									{visibles.map((f) => (
										<ListItem key={f.id} disablePadding sx={{ opacity: restaurar ? 1 : 0.55 }}>
											<ListItemIcon sx={{ minWidth: 32 }}>
												<Checkbox
													edge="start"
													size="small"
													disabled={!restaurar}
													checked={restaurar && elegidas.has(f.id)}
													onChange={() => toggle(f.id)}
												/>
											</ListItemIcon>
											<ListItemText
												primaryTypographyProps={{ variant: "body2", noWrap: true }}
												secondaryTypographyProps={{ variant: "caption" }}
												primary={f.folderName}
												secondary={[
													f.expediente,
													f.fecha ? `eliminada el ${fecha(f.fecha)}` : null,
													f.archived ? "archivada" : null,
													f.anterior ? "la carpeta se vuelve a crear" : null,
												]
													.filter(Boolean)
													.join(" · ")}
											/>
										</ListItem>
									))}
								</List>
								{filtradas.length === 0 && (
									<Typography variant="caption" color="text.secondary" sx={{ pl: 1 }}>
										Ninguna carpeta eliminada coincide con la búsqueda.
									</Typography>
								)}
								{filtradas.length > MAX_FILAS && (
									<Typography variant="caption" color="text.secondary" sx={{ pl: 1 }}>
										Se muestran {MAX_FILAS} de {filtradas.length}. Usá el buscador para encontrar las demás.
									</Typography>
								)}
								{sinCupo && (
									<Alert severity="info" sx={{ mt: 1 }}>
										Tu plan tiene lugar para {cupo} {cupo === 1 ? "carpeta activa más" : "carpetas activas más"}: las que no entren vuelven
										archivadas y podés desarchivarlas cuando quieras.
									</Alert>
								)}
							</Box>
						)}

						{bajas.length > 0 && (
							<>
								<Divider />
								<Box>
									<Typography variant="body2" sx={{ fontWeight: 600 }}>
										{bajas.length === 1 ? "1 causa ya no figura" : `${bajas.length} causas ya no figuran`} en tu cuenta del portal
									</Typography>
									<Typography variant="caption" color="text.secondary">
										Siguen en Law||Analytics y se actualizan mientras sean públicas. No se tocan.
									</Typography>
									<List dense disablePadding sx={{ maxHeight: 120, overflowY: "auto", pl: 1 }}>
										{bajas.map((f) => (
											<ListItem key={f._id} disablePadding>
												<ListItemText
													primaryTypographyProps={{ variant: "body2", noWrap: true }}
													secondaryTypographyProps={{ variant: "caption" }}
													primary={f.folderName}
													secondary={[f.expediente, f.listRemovedAt ? `desde el ${fecha(f.listRemovedAt)}` : null]
														.filter(Boolean)
														.join(" · ")}
												/>
											</ListItem>
										))}
									</List>
								</Box>
							</>
						)}
					</Stack>
				)}
			</DialogContent>
			<DialogActions sx={{ px: 3, py: 1.5 }}>
				<Button onClick={onClose} disabled={submitting} color="inherit">
					Cancelar
				</Button>
				<Button
					variant="contained"
					onClick={() => onConfirm(seleccion())}
					disabled={loading || submitting || !preview || preview.syncInProgress || !!error}
					startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : <Refresh2 size={16} />}
					data-testid="pjn-resync-confirm"
				>
					{seleccionadas.length ? `Re-sincronizar y traer ${seleccionadas.length}` : "Re-sincronizar"}
				</Button>
			</DialogActions>
		</Dialog>
	);
};

export default PortalResyncDialog;
