// «Agregar trámite» de la lista de Etapa administrativa (29/12/2026). Un trámite siempre queda en una carpeta: se elige
// una que ya existe (y se abre en «Etapa previa» con el formulario listo) o se crea una nueva con el alta de siempre,
// que termina en el paso «Etapa previa». Acá no se cargan datos del trámite: los formularios son los de la carpeta.
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
	Alert,
	Autocomplete,
	Box,
	Button,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	FormControlLabel,
	Radio,
	RadioGroup,
	Stack,
	TextField,
	Typography,
} from "@mui/material";

import { useTeam } from "contexts/TeamContext";
import { dispatch, useSelector } from "store";
import { getFoldersByGroupId, getFoldersByUserId } from "store/reducers/folder";
import { enlaceEtapaPrevia } from "pages/apps/folders/details/tabParams";
import type { AgregarEtapaPrevia } from "pages/apps/folders/details/tabParams";

export interface AgregarTramiteProps {
	open: boolean;
	onClose: () => void;
	/** Tipo ya elegido al abrir (desde las tarjetas del estado vacío). */
	tipoInicial?: AgregarEtapaPrevia;
	/** La cuenta (o su equipo) tiene el Pack Previsional: puede vincular Mi ANSES. */
	conPack: boolean;
	/** Carpetas que ya tienen seguimiento de Mi ANSES (una clave por carpeta): no se ofrecen para vincular otra. */
	conSeguimiento: Set<string>;
	/** Abre el alta de carpeta nueva (la página la muestra). */
	onCarpetaNueva: () => void;
}

interface Opcion {
	_id: string;
	folderName: string;
}

const AgregarTramiteDialog = ({ open, onClose, tipoInicial = "manual", conPack, conSeguimiento, onCarpetaNueva }: AgregarTramiteProps) => {
	const navigate = useNavigate();
	const { activeTeam } = useTeam();
	const user = useSelector((s: any) => s.auth?.user);
	const folders = useSelector((s: any) => s.folder?.folders) as Opcion[] | undefined;
	const [tipo, setTipo] = useState<AgregarEtapaPrevia>(tipoInicial);
	const [destino, setDestino] = useState<"existente" | "nueva">("existente");
	const [carpeta, setCarpeta] = useState<Opcion | null>(null);
	const [cargando, setCargando] = useState(false);

	useEffect(() => {
		if (!open) return;
		setTipo(tipoInicial);
		setDestino("existente");
		setCarpeta(null);
		if ((folders || []).length || !user?._id) return;
		setCargando(true);
		Promise.resolve(dispatch(activeTeam?._id ? getFoldersByGroupId(activeTeam._id) : getFoldersByUserId(user._id)) as any).finally(() =>
			setCargando(false),
		);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	const opciones = useMemo(
		() =>
			[...(folders || [])]
				.filter((f) => f && f._id && f.folderName)
				.sort((a, b) => a.folderName.localeCompare(b.folderName, "es", { sensitivity: "base" })),
		[folders],
	);
	const yaTieneClave = tipo === "anses" && !!carpeta && conSeguimiento.has(carpeta._id);
	const listo = destino === "nueva" || (!!carpeta && !yaTieneClave);

	const continuar = () => {
		if (destino === "nueva") {
			onClose();
			onCarpetaNueva();
			return;
		}
		if (carpeta) navigate(enlaceEtapaPrevia(carpeta._id, tipo));
	};

	return (
		<Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" data-testid="etapa-agregar-dialogo">
			<DialogTitle sx={{ pb: 0.5 }}>Agregar trámite de ANSES</DialogTitle>
			<DialogContent>
				<Stack spacing={2.5} sx={{ pt: 1 }}>
					<Box>
						<Typography variant="subtitle2" sx={{ mb: 0.5 }}>
							Cómo lo vas a seguir
						</Typography>
						<RadioGroup value={tipo} onChange={(e) => setTipo(e.target.value as AgregarEtapaPrevia)}>
							<FormControlLabel
								value="manual"
								control={<Radio size="small" />}
								label={
									<Box>
										<Typography variant="body2">Carga manual</Typography>
										<Typography variant="caption" color="text.secondary">
											Cargás el expediente o el beneficio y sus documentos. En cualquier plan.
										</Typography>
									</Box>
								}
								sx={{ alignItems: "flex-start", "& .MuiRadio-root": { pt: 0.5 } }}
							/>
							<FormControlLabel
								value="anses"
								control={<Radio size="small" />}
								label={
									<Box>
										<Typography variant="body2">Seguimiento automático de Mi ANSES</Typography>
										<Typography variant="caption" color="text.secondary">
											Con el CUIL y la Clave de la Seguridad Social del cliente: expedientes, beneficios, historia laboral y recibos.
											{conPack ? "" : " Requiere el Pack Previsional."}
										</Typography>
									</Box>
								}
								sx={{ alignItems: "flex-start", mt: 0.5, "& .MuiRadio-root": { pt: 0.5 } }}
							/>
						</RadioGroup>
					</Box>

					<Box>
						<Typography variant="subtitle2" sx={{ mb: 0.5 }}>
							En qué carpeta
						</Typography>
						<RadioGroup row value={destino} onChange={(e) => setDestino(e.target.value as "existente" | "nueva")}>
							<FormControlLabel
								value="existente"
								control={<Radio size="small" />}
								label={<Typography variant="body2">Una que ya existe</Typography>}
							/>
							<FormControlLabel
								value="nueva"
								control={<Radio size="small" />}
								label={<Typography variant="body2">Una carpeta nueva</Typography>}
							/>
						</RadioGroup>
						{destino === "existente" ? (
							<Autocomplete
								size="small"
								sx={{ mt: 1 }}
								options={opciones}
								value={carpeta}
								loading={cargando}
								onChange={(_e, v) => setCarpeta(v)}
								getOptionLabel={(o) => o.folderName}
								isOptionEqualToValue={(a, b) => a._id === b._id}
								noOptionsText={cargando ? "Cargando carpetas…" : "Ninguna carpeta con ese nombre"}
								renderOption={(props, o) => (
									<li {...props} key={o._id}>
										{o.folderName}
									</li>
								)}
								renderInput={(params) => (
									<TextField
										{...params}
										placeholder="Buscar la carpeta por nombre"
										inputProps={{ ...params.inputProps, "aria-label": "Carpeta", "data-testid": "etapa-agregar-carpeta" }}
										InputProps={{
											...params.InputProps,
											endAdornment: (
												<>
													{cargando ? <CircularProgress size={16} /> : null}
													{params.InputProps.endAdornment}
												</>
											),
										}}
									/>
								)}
							/>
						) : (
							<Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
								Se abre el alta de carpeta. Su último paso, «Etapa previa», tiene la carga manual y el seguimiento de Mi ANSES.
							</Typography>
						)}
						{yaTieneClave && (
							<Alert severity="info" sx={{ mt: 1.5 }}>
								Esa carpeta ya tiene el seguimiento de Mi ANSES. Va una clave por carpeta: elegí otra o creá una nueva.
							</Alert>
						)}
					</Box>
				</Stack>
			</DialogContent>
			<DialogActions sx={{ px: 3, pb: 2 }}>
				<Button onClick={onClose} color="secondary">
					Cancelar
				</Button>
				<Button variant="contained" disableElevation disabled={!listo} onClick={continuar} data-testid="etapa-agregar-continuar">
					{destino === "nueva" ? "Crear la carpeta" : "Abrir la carpeta"}
				</Button>
			</DialogActions>
		</Dialog>
	);
};

export default AgregarTramiteDialog;
