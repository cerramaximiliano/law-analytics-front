/**
 * Grilla de adicionales: dos tarjetas por fila en escritorio, una en celular. Cada sección decide si se
 * muestra (devuelve null si no): la que queda sola ocupa todo el ancho.
 */

import { ReactNode } from "react";
import { Box } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";

const AddonsGrid = ({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) => (
	<Box
		data-testid="addons-grid"
		sx={{
			display: "grid",
			gap: { xs: 2, md: 3 },
			gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
			alignItems: "stretch",
			"& > :only-child": { gridColumn: "1 / -1" },
			"&:empty": { display: "none" },
			...(sx as object),
		}}
	>
		{children}
	</Box>
);

export default AddonsGrid;
