import { useCallback, useEffect, useMemo, useState } from "react";
import {
	Alert,
	Box,
	Chip,
	IconButton,
	InputAdornment,
	Skeleton,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableRow,
	TextField,
	Tooltip,
	Typography,
} from "@mui/material";
import { DocumentDownload, DocumentText, Eye, Gallery, SearchNormal1 } from "iconsax-react";
import { useTeam } from "contexts/TeamContext";
import { dispatch } from "store";
import { openSnackbar } from "store/reducers/snackbar";
import { DocumentacionItem, formatBytes, getAttachmentUrl, getAttachmentViewUrl, listDocumentacion } from "api/folderAttachments";
import AttachmentViewer, { AttachmentToView } from "sections/apps/folders/attachments/AttachmentViewer";
import TabEmptyState from "./TabEmptyState";

// ==============================|| RECURSOS → DOCUMENTACIÓN ||============================== //
// Los archivos adjuntos a las anotaciones del seguimiento (CBU, DNI, resolución de pensión…), con la fecha y el
// texto de la anotación. Se suben y se borran desde la anotación, en Seguimiento (9/12/2026, pedido de Estudio FS).

interface Props {
	folderId: string;
}

const fechaCorta = (iso: string) => {
	const d = new Date(iso);
	return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
};

const FolderDocumentacionTab = ({ folderId }: Props) => {
	const { getRequestHeaders } = useTeam();
	const [items, setItems] = useState<DocumentacionItem[] | null>(null);
	const [totalBytes, setTotalBytes] = useState(0);
	const [error, setError] = useState<string | null>(null);
	const [busqueda, setBusqueda] = useState("");
	const [ver, setVer] = useState<(AttachmentToView & { id: string }) | null>(null);

	useEffect(() => {
		let vivo = true;
		setItems(null);
		setError(null);
		listDocumentacion(folderId, getRequestHeaders())
			.then((r) => {
				if (!vivo) return;
				setItems(r.items);
				setTotalBytes(r.totalBytes);
			})
			.catch(() => vivo && setError("No pudimos traer la documentación de la carpeta."));
		return () => {
			vivo = false;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [folderId]);

	const filtrados = useMemo(() => {
		const q = busqueda.trim().toLowerCase();
		if (!items || !q) return items || [];
		return items.filter((i) => i.fileName.toLowerCase().includes(q) || i.noteText.toLowerCase().includes(q));
	}, [items, busqueda]);

	const abrir = useCallback(
		async (item: DocumentacionItem) => {
			try {
				const url = await getAttachmentViewUrl(folderId, item, getRequestHeaders());
				setVer({ id: item._id, url, fileName: item.fileName, contentType: item.contentType });
			} catch {
				dispatch(
					openSnackbar({ open: true, message: "No pudimos abrir el archivo.", variant: "alert", alert: { color: "error" }, close: true }),
				);
			}
		},
		[folderId, getRequestHeaders],
	);

	const descargar = useCallback(
		async (attachmentId: string) => {
			try {
				window.location.assign(await getAttachmentUrl(folderId, attachmentId, true, getRequestHeaders()));
			} catch {
				dispatch(
					openSnackbar({
						open: true,
						message: "No pudimos descargar el archivo.",
						variant: "alert",
						alert: { color: "error" },
						close: true,
					}),
				);
			}
		},
		[folderId, getRequestHeaders],
	);

	if (error) return <Alert severity="error">{error}</Alert>;
	if (!items) {
		return (
			<Stack spacing={1}>
				{[0, 1, 2].map((i) => (
					<Skeleton key={i} variant="rounded" height={44} />
				))}
			</Stack>
		);
	}
	if (items.length === 0) {
		return (
			<TabEmptyState
				icon={<DocumentText size={28} variant="Bulk" />}
				title="Todavía no hay documentación"
				subtitle="Adjuntá un PDF o una foto (DNI, CBU, resolución…) a una anotación en la solapa Seguimiento y aparece acá, con la fecha de la anotación."
			/>
		);
	}

	return (
		<Box data-testid="folder-documentacion">
			<Stack
				direction={{ xs: "column", sm: "row" }}
				spacing={1.5}
				alignItems={{ sm: "center" }}
				justifyContent="space-between"
				sx={{ mb: 1.5 }}
			>
				<Typography variant="body2" color="text.secondary">
					{items.length} {items.length === 1 ? "archivo" : "archivos"} · {formatBytes(totalBytes)}. Se suben y se borran desde su origen: la
					anotación, en Seguimiento, o el trámite de ANSES, en Etapa previa.
				</Typography>
				<TextField
					size="small"
					placeholder="Buscar archivo o anotación…"
					value={busqueda}
					onChange={(e) => setBusqueda(e.target.value)}
					InputProps={{
						startAdornment: (
							<InputAdornment position="start">
								<SearchNormal1 size={16} />
							</InputAdornment>
						),
					}}
					sx={{ minWidth: { sm: 260 } }}
				/>
			</Stack>

			<Box sx={{ overflowX: "auto" }}>
				<Table size="small">
					<TableHead>
						<TableRow>
							<TableCell sx={{ width: 110 }}>Fecha</TableCell>
							<TableCell>Archivo</TableCell>
							<TableCell>Origen</TableCell>
							<TableCell sx={{ width: 140 }}>Subido por</TableCell>
							<TableCell align="right" sx={{ width: 96 }} />
						</TableRow>
					</TableHead>
					<TableBody>
						{filtrados.map((i) => (
							<TableRow key={i._id} hover>
								<TableCell sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{fechaCorta(i.noteDate)}</TableCell>
								<TableCell>
									<Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
										<Box sx={{ color: "text.secondary", display: "flex", flexShrink: 0 }}>
											{i.contentType === "application/pdf" ? <DocumentText size={18} /> : <Gallery size={18} />}
										</Box>
										<Typography
											component="button"
											onClick={() => abrir(i)}
											variant="body2"
											sx={{
												all: "unset",
												cursor: "pointer",
												fontWeight: 500,
												overflow: "hidden",
												textOverflow: "ellipsis",
												whiteSpace: "nowrap",
												"&:hover": { textDecoration: "underline" },
											}}
											title={i.fileName}
										>
											{i.fileName}
										</Typography>
										<Chip
											label={formatBytes(i.size)}
											size="small"
											variant="outlined"
											sx={{ height: 20, fontSize: "0.7rem", flexShrink: 0 }}
										/>
									</Stack>
								</TableCell>
								<TableCell>
									<Typography
										variant="body2"
										color="text.secondary"
										sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
									>
										{i.noteText}
									</Typography>
								</TableCell>
								<TableCell>
									<Typography variant="body2" color="text.secondary" noWrap>
										{i.uploadedByName || "—"}
									</Typography>
								</TableCell>
								<TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
									<Tooltip title="Ver">
										<IconButton size="small" aria-label={`Ver ${i.fileName}`} onClick={() => abrir(i)}>
											<Eye size={18} />
										</IconButton>
									</Tooltip>
									<Tooltip title="Descargar">
										<IconButton size="small" aria-label={`Descargar ${i.fileName}`} onClick={() => descargar(i._id)}>
											<DocumentDownload size={18} />
										</IconButton>
									</Tooltip>
								</TableCell>
							</TableRow>
						))}
						{filtrados.length === 0 && (
							<TableRow>
								<TableCell colSpan={5}>
									<Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: "center" }}>
										Ningún archivo coincide con la búsqueda.
									</Typography>
								</TableCell>
							</TableRow>
						)}
					</TableBody>
				</Table>
			</Box>

			<AttachmentViewer attachment={ver} onClose={() => setVer(null)} onDownload={ver ? () => descargar(ver.id) : undefined} />
		</Box>
	);
};

export default FolderDocumentacionTab;
