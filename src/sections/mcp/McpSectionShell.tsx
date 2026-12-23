/**
 * Contenedor con el mismo look que las SectionCard de Cuenta (TabSettings /
 * TabPjnIntegration), pero definido a nivel módulo: las SectionCard de esas vistas
 * se declaran dentro del componente, así que cada render del padre desmonta a sus
 * hijos. El add-on tiene diálogos con estado (alta / baja) que no pueden perderse
 * cuando la suscripción del store se actualiza a mitad del flujo.
 */

import type { ReactNode } from "react";

import { Box, Stack, Typography } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";

const BRAND_BLUE = "#3A7BFF";

interface Props {
	eyebrow: string;
	title: string;
	subtitle?: string;
	icon: ReactNode;
	rightSlot?: ReactNode;
	children: ReactNode;
}

const McpSectionShell = ({ eyebrow, title, subtitle, icon, rightSlot, children }: Props) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	return (
		<Box
			sx={{
				borderRadius: 2,
				border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.32 : 0.22)}`,
				bgcolor: "background.paper",
				boxShadow: isDark ? "none" : `0 1px 2px ${alpha("#0F172A", 0.04)}, 0 4px 12px ${alpha("#0F172A", 0.04)}`,
				height: "100%",
				overflow: "hidden",
				display: "flex",
				flexDirection: "column",
			}}
		>
			<Box
				sx={{
					px: { xs: 2, sm: 2.5 },
					py: 1.75,
					bgcolor: alpha(BRAND_BLUE, isDark ? 0.1 : 0.06),
					borderBottom: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.26 : 0.18)}`,
				}}
			>
				<Stack direction="row" spacing={1.25} alignItems="center">
					<Box
						sx={{
							width: 32,
							height: 32,
							borderRadius: 1,
							display: "flex",
							alignItems: "center",
							justifyContent: "center",
							bgcolor: alpha(BRAND_BLUE, isDark ? 0.16 : 0.08),
							border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.28 : 0.18)}`,
							color: BRAND_BLUE,
							flexShrink: 0,
						}}
					>
						{icon}
					</Box>
					<Stack spacing={0.125} sx={{ flex: 1, minWidth: 0 }}>
						<Stack direction="row" spacing={0.625} alignItems="center">
							<Box sx={{ width: 4, height: 4, borderRadius: "50%", bgcolor: BRAND_BLUE }} />
							<Typography
								sx={{ fontSize: "0.6rem", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: "text.secondary" }}
							>
								{eyebrow}
							</Typography>
						</Stack>
						<Typography sx={{ fontSize: "0.95rem", fontWeight: 600, letterSpacing: "-0.01em", color: "text.primary" }}>{title}</Typography>
						{subtitle && (
							<Typography sx={{ fontSize: "0.74rem", color: "text.secondary", letterSpacing: "-0.005em" }}>{subtitle}</Typography>
						)}
					</Stack>
					{rightSlot}
				</Stack>
			</Box>
			{/* El cuerpo ocupa el alto que sobra y manda su último bloque (la acción) al pie: en una fila de dos
			    tarjetas, los botones quedan a la misma altura aunque una tenga menos contenido. */}
			<Box
				sx={{
					p: { xs: 2, sm: 2.5 },
					flex: 1,
					display: "flex",
					flexDirection: "column",
					"& > *": { flex: 1, display: "flex", flexDirection: "column" },
					"& > * > :last-child:not(:first-of-type)": { marginTop: "auto !important", pt: 2 },
				}}
			>
				{children}
			</Box>
		</Box>
	);
};

export default McpSectionShell;
