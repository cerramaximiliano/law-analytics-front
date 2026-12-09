import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, Typography } from "@mui/material";
import { CloseCircle, DocumentDownload } from "iconsax-react";
import PDFViewer from "components/shared/PDFViewer";

// Visor de un adjunto de anotación (9/12/2026): los PDF con el visor de la app; las imágenes en un diálogo.

export interface AttachmentToView {
	url: string;
	fileName: string;
	contentType: string;
	downloadUrl?: string;
}

interface Props {
	attachment: AttachmentToView | null;
	onClose: () => void;
	onDownload?: () => void;
}

const AttachmentViewer = ({ attachment, onClose, onDownload }: Props) => {
	if (!attachment) return null;
	if (attachment.contentType === "application/pdf") {
		return <PDFViewer open onClose={onClose} url={attachment.url} title={attachment.fileName} />;
	}
	return (
		<Dialog open onClose={onClose} maxWidth="lg" fullWidth>
			<DialogTitle sx={{ pr: 6 }}>
				<Typography variant="subtitle1" noWrap title={attachment.fileName}>
					{attachment.fileName}
				</Typography>
				<IconButton aria-label="Cerrar" onClick={onClose} sx={{ position: "absolute", right: 12, top: 12 }}>
					<CloseCircle size={20} />
				</IconButton>
			</DialogTitle>
			<DialogContent dividers sx={{ display: "flex", justifyContent: "center", bgcolor: "background.default" }}>
				<Box
					component="img"
					src={attachment.url}
					alt={attachment.fileName}
					sx={{ maxWidth: "100%", maxHeight: "75vh", objectFit: "contain" }}
				/>
			</DialogContent>
			{onDownload && (
				<DialogActions>
					<Stack direction="row" spacing={1}>
						<Button onClick={onDownload} startIcon={<DocumentDownload size={16} />} sx={{ textTransform: "none" }}>
							Descargar
						</Button>
					</Stack>
				</DialogActions>
			)}
		</Dialog>
	);
};

export default AttachmentViewer;
