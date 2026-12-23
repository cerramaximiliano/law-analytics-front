/**
 * Tabla comparativa de /plans: todos los cupos y funcionalidades de cada plan. Las tarjetas de
 * arriba muestran solo los cupos clave; el detalle completo vive acá.
 */

import { Fragment } from "react";
import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import { Minus, TickCircle } from "iconsax-react";

import type { Plan } from "store/reducers/ApiService";
import { cleanPlanDisplayName } from "utils/planPricingUtils";
import { comparisonRows, type ComparisonCell } from "utils/planComparison";

const BRAND_BLUE = "#3A7BFF";

const Cell = ({ value }: { value: ComparisonCell }) => {
	const theme = useTheme();
	if (value === true) return <TickCircle size={18} variant="Bulk" color={theme.palette.success.main} aria-label="Incluido" role="img" />;
	if (value === false) return <Minus size={16} color={theme.palette.text.disabled} aria-label="No incluido" role="img" />;
	return <>{value}</>;
};

const PlansComparison = ({ plans, highlightedPlanId }: { plans: Plan[]; highlightedPlanId?: string }) => {
	const theme = useTheme();
	const { resources, features } = comparisonRows(plans);
	const tint = (planId: string) =>
		planId === highlightedPlanId ? { bgcolor: alpha(BRAND_BLUE, theme.palette.mode === "dark" ? 0.1 : 0.05) } : {};
	// Primera columna fija: en el celular la tabla se desplaza de costado sin perder el nombre de la fila.
	const sticky = { position: "sticky", left: 0, zIndex: 1, bgcolor: "background.paper" } as const;

	return (
		<Box data-testid="plans-comparison">
			<Typography component="h2" sx={{ fontSize: { xs: "1.25rem", md: "1.5rem" }, fontWeight: 600, letterSpacing: "-0.02em", mb: 2 }}>
				Compará los planes en detalle
			</Typography>
			<TableContainer
				tabIndex={0}
				role="region"
				aria-label="Comparación de planes"
				sx={{ borderRadius: 2, border: `1px solid ${theme.palette.divider}`, bgcolor: "background.paper" }}
			>
				<Table
					size="small"
					sx={{
						tableLayout: "fixed",
						minWidth: { xs: 520, sm: 640 },
						"& th:first-of-type": { width: { xs: 150, sm: "36%" } },
						"& .MuiTableCell-root": { px: { xs: 1.5, sm: 3 } },
						"& .MuiTableHead-root .MuiTableCell-root:not([data-tint])": { bgcolor: "background.paper" },
						"& svg": { verticalAlign: "middle" },
					}}
				>
					<TableHead>
						<TableRow>
							<TableCell sx={{ ...sticky, textTransform: "none" }}>Qué incluye</TableCell>
							{plans.map((p) => (
								<TableCell
									key={p.planId}
									align="center"
									data-tint={p.planId === highlightedPlanId || undefined}
									sx={{ textTransform: "none", fontWeight: 600, ...tint(p.planId) }}
								>
									{cleanPlanDisplayName(p.displayName).replace(/^Plan\s+/i, "")}
								</TableCell>
							))}
						</TableRow>
					</TableHead>
					<TableBody>
						{[
							{ title: "Recursos", rows: resources },
							{ title: "Funcionalidades", rows: features },
						].map(({ title, rows }) => (
							<Fragment key={title}>
								<TableRow>
									<TableCell component="th" scope="rowgroup" sx={{ ...sticky, fontWeight: 600, color: "text.secondary" }}>
										{title}
									</TableCell>
									<TableCell colSpan={plans.length} />
								</TableRow>
								{rows.map((row) => (
									<TableRow key={row.name}>
										<TableCell component="th" scope="row" sx={sticky}>
											{row.label}
										</TableCell>
										{row.cells.map((value, i) => (
											<TableCell key={plans[i].planId} align="center" sx={{ fontVariantNumeric: "tabular-nums", ...tint(plans[i].planId) }}>
												<Cell value={value} />
											</TableCell>
										))}
									</TableRow>
								))}
							</Fragment>
						))}
					</TableBody>
				</Table>
			</TableContainer>
		</Box>
	);
};

export default PlansComparison;
