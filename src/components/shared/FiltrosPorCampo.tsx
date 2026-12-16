// Botón «Filtros» con un panel de selección múltiple por campo (16/12/2026). Las opciones y sus cantidades salen de
// los datos que recibe; la lógica de filtrado vive en utils/filtrosPorCampo para poder probarla aparte.
import { useMemo, useState, MouseEvent } from "react";
import { alpha, useTheme } from "@mui/material/styles";
import { Autocomplete, Badge, Box, Button, Checkbox, Chip, Popover, Stack, TextField, Typography } from "@mui/material";
import { Filter } from "iconsax-react";
import { BRAND_BLUE } from "themes/dashboardTokens";
import { CampoFiltro, OpcionFiltro, SeleccionFiltros, cantidadFiltrosActivos, opcionesDe } from "utils/filtrosPorCampo";

interface Props<T> {
	campos: CampoFiltro<T>[];
	/** Registros sobre los que se calculan las opciones (sin aplicar estos filtros). */
	filas: T[];
	seleccion: SeleccionFiltros;
	onChange: (s: SeleccionFiltros) => void;
	/** Cuántos registros quedan con los filtros aplicados (se muestra en el panel). */
	resultado?: number;
	testId?: string;
}

function FiltrosPorCampo<T>({ campos, filas, seleccion, onChange, resultado, testId = "filtros-por-campo" }: Props<T>) {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const [anchor, setAnchor] = useState<HTMLElement | null>(null);
	const activos = cantidadFiltrosActivos(seleccion);
	const opciones = useMemo(
		() => (anchor ? Object.fromEntries(campos.map((c) => [c.id, opcionesDe(c, filas)])) : {}),
		[anchor, campos, filas],
	) as Record<string, OpcionFiltro[]>;

	const cambiar = (id: string, valores: string[]) => {
		const sig = { ...seleccion, [id]: valores };
		if (!valores.length) delete sig[id];
		onChange(sig);
	};

	return (
		<>
			<Badge color="primary" badgeContent={activos} invisible={!activos} overlap="rectangular">
				<Button
					variant="outlined"
					size="small"
					startIcon={<Filter size={18} variant={activos ? "Bold" : "Linear"} />}
					onClick={(e: MouseEvent<HTMLElement>) => setAnchor(e.currentTarget)}
					data-testid={testId}
					aria-haspopup="dialog"
					sx={{
						textTransform: "none",
						fontWeight: 600,
						whiteSpace: "nowrap",
						color: activos ? BRAND_BLUE : "text.secondary",
						borderRadius: 1.25,
						borderColor: alpha(BRAND_BLUE, activos ? 0.5 : isDark ? 0.22 : 0.16),
						"&:hover": { color: BRAND_BLUE, bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.04), borderColor: alpha(BRAND_BLUE, 0.32) },
					}}
				>
					Filtros
				</Button>
			</Badge>
			<Popover
				open={Boolean(anchor)}
				anchorEl={anchor}
				onClose={() => setAnchor(null)}
				anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
				transformOrigin={{ vertical: "top", horizontal: "left" }}
				slotProps={{ paper: { sx: { p: 2, width: { xs: "calc(100vw - 32px)", sm: 380 }, maxHeight: "70vh", overflowY: "auto" } } }}
			>
				<Stack spacing={1.75} data-testid={`${testId}-panel`}>
					<Stack direction="row" alignItems="center" justifyContent="space-between">
						<Typography variant="subtitle1">Filtros</Typography>
						<Button
							size="small"
							onClick={() => onChange({})}
							disabled={!activos}
							sx={{ textTransform: "none" }}
							data-testid={`${testId}-limpiar`}
						>
							Limpiar
						</Button>
					</Stack>
					<Typography variant="caption" color="text.secondary">
						Podés elegir varios valores en cada campo. Se combinan: aparecen los que cumplen todos los campos elegidos.
					</Typography>
					{campos.map((c) => {
						const ops = opciones[c.id] || [];
						const elegidos = (seleccion[c.id] || []).map((v) => ops.find((o) => o.valor === v) || { valor: v, label: v, cantidad: 0 });
						return (
							<Autocomplete
								key={c.id}
								multiple
								size="small"
								disableCloseOnSelect
								options={ops}
								value={elegidos}
								onChange={(_, v) =>
									cambiar(
										c.id,
										v.map((o) => o.valor),
									)
								}
								isOptionEqualToValue={(a, b) => a.valor === b.valor}
								getOptionLabel={(o) => o.label}
								noOptionsText="Sin valores"
								renderOption={(props, o, { selected }) => (
									<li {...props} key={o.valor}>
										<Checkbox size="small" checked={selected} sx={{ mr: 1, p: 0.25 }} />
										<Box sx={{ flex: 1, fontStyle: o.label.startsWith("(") ? "italic" : undefined }}>{o.label}</Box>
										<Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
											{o.cantidad}
										</Typography>
									</li>
								)}
								renderTags={(vals, getTagProps) =>
									vals.map((o, i) => <Chip {...getTagProps({ index: i })} key={o.valor} size="small" label={o.label} />)
								}
								renderInput={(params) => <TextField {...params} label={c.label} placeholder={elegidos.length ? "" : "Todos"} />}
								data-testid={`${testId}-${c.id}`}
							/>
						);
					})}
					{typeof resultado === "number" && (
						<Typography variant="body2" color="text.secondary" data-testid={`${testId}-resultado`}>
							{resultado === 1 ? "1 resultado" : `${resultado.toLocaleString("es-AR")} resultados`}
						</Typography>
					)}
				</Stack>
			</Popover>
		</>
	);
}

export default FiltrosPorCampo;
