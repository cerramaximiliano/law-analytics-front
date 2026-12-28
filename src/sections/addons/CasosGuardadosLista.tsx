import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
	Alert,
	Box,
	Button,
	Chip,
	Paper,
	Skeleton,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	Typography,
	IconButton,
	Tooltip,
	useMediaQuery,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { enqueueSnackbar } from "notistack";
import { Trash } from "iconsax-react";

import useConfirmacion from "sections/addons/ConfirmarCaso";
import { borrarCasoGuardado, fechaCorta, listarCasosGuardados } from "services/casosGuardadosService";
import type { CasoGuardado } from "services/casosGuardadosService";

interface Props {
	/** Qué casos se listan: los de haber (haber de caja, con su reajustado) o los que tienen un retroactivo calculado. */
	vista: "haber" | "retroactivo";
	/** Ruta de la calculadora donde se reabren (`?caso=<id>`). */
	ruta: string;
}

// En el celular quedan titular, plazo y acciones: el resto se ve al abrir el caso
const SOLO_ANCHO = { display: { xs: "none", sm: "table-cell" } } as const;

/**
 * Casos calculados que se guardaron solos (no ocupan lugar de los cálculos guardados del plan). Se reabren con lo último
 * calculado; mientras dura el plazo, el reajustado y el retroactivo se varían sin costo.
 */
export default function CasosGuardadosLista({ vista, ruta }: Props) {
	const navigate = useNavigate();
	const [casos, setCasos] = useState<CasoGuardado[] | null>(null);
	// En el celular la tabla no entra: un renglón por caso, con titular, plazo y acciones
	const theme = useTheme();
	const angosto = useMediaQuery(theme.breakpoints.down("sm"));
	const [fallo, setFallo] = useState(false);
	const [confirmar, dialogo] = useConfirmacion();

	const cargar = useCallback(() => {
		setFallo(false);
		listarCasosGuardados()
			.then((lista) => setCasos(lista.filter((c) => (vista === "haber" ? c.tipo === "haber" : c.tipo === "retroactivo" || c.tieneR))))
			.catch(() => {
				setCasos([]);
				setFallo(true);
			});
	}, [vista]);
	useEffect(() => {
		cargar();
	}, [cargar]);

	const borrar = async (c: CasoGuardado) => {
		const sigue = await confirmar({
			titulo: "Borrar el caso guardado",
			texto: (
				<>
					Se borra lo guardado del caso de <strong>{c.titular}</strong>. El caso ya usado no se recupera: volver a calcularlo usa otro.
				</>
			),
			aceptar: "Borrar",
		});
		if (!sigue) return;
		try {
			await borrarCasoGuardado(c.id);
			setCasos((previos) => (previos || []).filter((x) => x.id !== c.id));
		} catch {
			enqueueSnackbar("No se pudo borrar el caso guardado", { variant: "error" });
		}
	};

	if (casos === null) return <Skeleton variant="rounded" height={44} sx={{ mb: 3 }} />;
	if (!casos.length && !fallo) return null;

	return (
		<Box sx={{ mb: 4 }} data-testid="casos-guardados">
			{dialogo}
			<Typography variant="h5" sx={{ mb: 0.5 }}>
				Casos calculados
			</Typography>
			<Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
				Se guardan solos al calcular y no ocupan lugar de tus cálculos guardados. De cada caso queda el último cálculo.
			</Typography>
			{fallo ? (
				<Alert severity="warning" action={<Button onClick={cargar}>Reintentar</Button>}>
					No se pudieron traer los casos calculados.
				</Alert>
			) : angosto ? (
				<Stack spacing={1} data-testid="casos-guardados-angosto">
					{casos.map((c) => (
						<Paper key={c.id} variant="outlined" sx={{ p: 1.5 }}>
							<Typography noWrap>{c.titular}</Typography>
							{c.folderName && (
								<Typography noWrap variant="caption" color="text.secondary" sx={{ display: "block" }}>
									{c.folderName}
								</Typography>
							)}
							<Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 1 }}>
								<Chip
									size="small"
									variant="outlined"
									color={c.vigente ? "success" : "default"}
									label={`${c.vigente ? "hasta el" : "terminó el"} ${fechaCorta(c.gratisHasta)}`}
								/>
								<Box sx={{ flex: 1 }} />
								<Button size="small" sx={{ textTransform: "none" }} onClick={() => navigate(`${ruta}?caso=${c.id}`)}>
									Abrir
								</Button>
								<IconButton size="small" color="secondary" aria-label={`Borrar el caso de ${c.titular}`} onClick={() => borrar(c)}>
									<Trash size={16} />
								</IconButton>
							</Stack>
						</Paper>
					))}
				</Stack>
			) : (
				<TableContainer component={Paper} variant="outlined">
					<Table
						size="small"
						sx={{ "& th, & td": { px: { xs: 1, sm: 2 } }, "& th:first-of-type, & td:first-of-type": { pl: { xs: 1.5, sm: 2 } } }}
					>
						<TableHead>
							<TableRow>
								<TableCell>Titular / Carpeta</TableCell>
								<TableCell sx={SOLO_ANCHO}>Calculado</TableCell>
								{vista === "haber" && <TableCell sx={SOLO_ANCHO}>FAD</TableCell>}
								<TableCell sx={SOLO_ANCHO}>Contiene</TableCell>
								<TableCell>
									<Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
										Variantes sin costo
									</Box>
									<Box component="span" sx={{ display: { xs: "inline", sm: "none" } }}>
										Sin costo
									</Box>
								</TableCell>
								<TableCell align="right" sx={{ "& span": { display: { xs: "none", sm: "inline" } } }}>
									<span>Acciones</span>
								</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{casos.map((c) => (
								<TableRow key={c.id} hover>
									<TableCell>
										<Typography noWrap sx={{ maxWidth: { xs: 96, sm: 260 } }}>
											{c.titular}
										</Typography>
										{c.folderName && (
											<Typography noWrap variant="caption" color="text.secondary" sx={{ maxWidth: 260, display: "block" }}>
												{c.folderName}
											</Typography>
										)}
									</TableCell>
									<TableCell sx={{ whiteSpace: "nowrap", ...SOLO_ANCHO }}>{fechaCorta(c.pagadoEl) || "-"}</TableCell>
									{vista === "haber" && <TableCell sx={{ whiteSpace: "nowrap", ...SOLO_ANCHO }}>{fechaCorta(c.fad) || "-"}</TableCell>}
									<TableCell sx={SOLO_ANCHO}>
										<Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
											{(
												[
													["Haber de caja", c.tipo === "haber"],
													["Reajustado", !!c.tieneHR],
													["Retroactivo", !!c.tieneR || c.tipo === "retroactivo"],
												] as [string, boolean][]
											)
												.filter(([, esta]) => esta)
												.map(([nombre]) => (
													<Chip key={nombre} size="small" label={nombre} sx={{ borderRadius: 1 }} />
												))}
										</Stack>
									</TableCell>
									<TableCell>
										{c.vigente ? (
											<Chip size="small" color="success" variant="outlined" label={`hasta el ${fechaCorta(c.gratisHasta)}`} />
										) : (
											<Chip size="small" variant="outlined" label={`terminó el ${fechaCorta(c.gratisHasta)}`} />
										)}
									</TableCell>
									<TableCell align="right">
										<Stack direction="row" spacing={0.5} justifyContent="flex-end">
											<Button size="small" sx={{ textTransform: "none" }} onClick={() => navigate(`${ruta}?caso=${c.id}`)}>
												Abrir
											</Button>
											<Tooltip title="Borrar el caso guardado">
												<IconButton size="small" color="secondary" aria-label={`Borrar el caso de ${c.titular}`} onClick={() => borrar(c)}>
													<Trash size={16} />
												</IconButton>
											</Tooltip>
										</Stack>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</TableContainer>
			)}
			<Typography variant="h5" sx={{ mt: 4, mb: 0.5 }}>
				Copias guardadas
			</Typography>
			<Typography variant="body2" color="text.secondary">
				Las que guardaste con «Guardar copia». Cuentan en el límite de cálculos guardados de tu plan.
			</Typography>
		</Box>
	);
}
