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
} from "@mui/material";
import { enqueueSnackbar } from "notistack";

import useConfirmacion from "sections/addons/ConfirmarCaso";
import { borrarCasoGuardado, fechaCorta, listarCasosGuardados } from "services/casosGuardadosService";
import type { CasoGuardado } from "services/casosGuardadosService";

interface Props {
	/** Qué casos se listan: los de haber (haber de caja, con su reajustado) o los que tienen un retroactivo calculado. */
	vista: "haber" | "retroactivo";
	/** Ruta de la calculadora donde se reabren (`?caso=<id>`). */
	ruta: string;
}

/**
 * Casos calculados que se guardaron solos (no ocupan lugar de los cálculos guardados del plan). Se reabren con lo último
 * calculado; mientras dura el plazo, el reajustado y el retroactivo se varían sin costo.
 */
export default function CasosGuardadosLista({ vista, ruta }: Props) {
	const navigate = useNavigate();
	const [casos, setCasos] = useState<CasoGuardado[] | null>(null);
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
			) : (
				<TableContainer component={Paper} variant="outlined">
					<Table size="small">
						<TableHead>
							<TableRow>
								<TableCell>Titular / Carpeta</TableCell>
								<TableCell>Calculado</TableCell>
								{vista === "haber" && <TableCell>FAD</TableCell>}
								<TableCell>Contiene</TableCell>
								<TableCell>Variantes sin costo</TableCell>
								<TableCell align="right">Acciones</TableCell>
							</TableRow>
						</TableHead>
						<TableBody>
							{casos.map((c) => (
								<TableRow key={c.id} hover>
									<TableCell>
										<Typography noWrap sx={{ maxWidth: 260 }}>
											{c.titular}
										</Typography>
										{c.folderName && (
											<Typography noWrap variant="caption" color="text.secondary" sx={{ maxWidth: 260, display: "block" }}>
												{c.folderName}
											</Typography>
										)}
									</TableCell>
									<TableCell sx={{ whiteSpace: "nowrap" }}>{fechaCorta(c.pagadoEl) || "-"}</TableCell>
									{vista === "haber" && <TableCell sx={{ whiteSpace: "nowrap" }}>{fechaCorta(c.fad) || "-"}</TableCell>}
									<TableCell>
										{[c.tipo === "haber" ? "Haber de caja" : "", c.tieneHR ? "reajustado" : "", c.tieneR ? "retroactivo" : ""]
											.filter(Boolean)
											.join(" · ") || "Retroactivo"}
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
											<Button size="small" color="error" sx={{ textTransform: "none" }} onClick={() => borrar(c)}>
												Borrar
											</Button>
										</Stack>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</TableContainer>
			)}
		</Box>
	);
}
