/**
 * Tarjeta compacta de un adicional en /plans: nombre, precio y una línea de qué es, con el resto
 * del contenido plegado en «Ver detalle». El detalle queda montado aunque esté cerrado.
 */

import { ReactNode, useId, useState } from "react";
import { Box, Button, Collapse, Stack, Typography } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import { ArrowDown2, TickCircle } from "iconsax-react";

const BRAND_BLUE = "#3A7BFF";

interface AddonStripCardProps {
	icon: ReactNode;
	title: string;
	price?: string | null;
	description: string;
	/** Estado del adicional para quien ya lo tiene (activo, pago pendiente…). */
	status?: ReactNode;
	/** Botones de acción. */
	actions?: ReactNode;
	/** Beneficios que se despliegan con «Ver detalle». */
	details?: string[];
	/** Contenido libre al pie del detalle. */
	detailsExtra?: ReactNode;
	dataTestId?: string;
}

const AddonStripCard = ({
	icon,
	title,
	price,
	description,
	status,
	actions,
	details = [],
	detailsExtra,
	dataTestId,
}: AddonStripCardProps) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const [open, setOpen] = useState(false);
	const detailsId = useId();
	const hasDetails = details.length > 0 || !!detailsExtra;

	return (
		<Stack
			data-testid={dataTestId}
			spacing={1}
			sx={{
				height: "100%",
				minWidth: 0,
				p: 2,
				borderRadius: 2,
				bgcolor: "background.paper",
				border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.3 : 0.2)}`,
			}}
		>
			<Stack direction="row" spacing={1} alignItems="center">
				<Box sx={{ flexShrink: 0, display: "flex", color: BRAND_BLUE }}>{icon}</Box>
				<Typography component="h3" sx={{ flex: 1, minWidth: 0, fontSize: "1rem", fontWeight: 600, lineHeight: 1.3 }}>
					{title}
				</Typography>
				{price && <Typography sx={{ fontWeight: 700, color: BRAND_BLUE, whiteSpace: "nowrap" }}>{price}</Typography>}
			</Stack>
			{/* Dos renglones reservados: los botones quedan alineados entre tarjetas aunque una abra su detalle. */}
			<Typography sx={{ minHeight: { sm: "2.9em" }, fontSize: "0.84rem", lineHeight: 1.45, color: "text.secondary" }}>
				{description}
			</Typography>
			{status}
			{(actions || hasDetails) && (
				<Stack direction="row" alignItems="center" sx={{ flexWrap: "wrap", gap: 1 }}>
					{actions}
					{hasDetails && (
						<Button
							size="small"
							onClick={() => setOpen((v) => !v)}
							aria-expanded={open}
							aria-controls={detailsId}
							aria-label={`${open ? "Ocultar" : "Ver"} detalle de ${title}`}
							endIcon={<ArrowDown2 size={14} style={{ transform: open ? "rotate(180deg)" : undefined }} />}
							sx={{ textTransform: "none", fontWeight: 600 }}
						>
							{open ? "Ocultar detalle" : "Ver detalle"}
						</Button>
					)}
				</Stack>
			)}
			{hasDetails && (
				<Collapse in={open} id={detailsId}>
					<Stack spacing={0.75} component="ul" sx={{ m: 0, p: 0, listStyle: "none" }}>
						{details.map((t) => (
							<Stack key={t} component="li" direction="row" spacing={0.75} alignItems="flex-start">
								<TickCircle size={15} variant="Bulk" color={BRAND_BLUE} style={{ flexShrink: 0, marginTop: 2 }} />
								<Typography variant="body2" color="text.secondary">
									{t}
								</Typography>
							</Stack>
						))}
					</Stack>
					{detailsExtra && <Box sx={{ mt: 1 }}>{detailsExtra}</Box>}
				</Collapse>
			)}
		</Stack>
	);
};

export default AddonStripCard;
