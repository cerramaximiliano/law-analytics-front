import React, { SyntheticEvent, useCallback, useEffect, useRef, useState } from "react";
// material-ui
import { Box, Button, Grid, Skeleton, Stack, Tab, Tabs } from "@mui/material";
import { Link as RouterLink, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { enqueueSnackbar } from "notistack";

// project-imports
import MainCard from "components/MainCard";
import DowngradeGracePeriodAlert from "components/DowngradeGracePeriodAlert";
import HaberCajaCalculadora from "./components/HaberCajaCalculadora";
import SavedHaberCaja from "./components/SavedHaberCaja";
import CasosGuardadosLista from "sections/addons/CasosGuardadosLista";
import { dispatch } from "store";
import { getFoldersByUserId } from "store/reducers/folder";
import { esHaberCajaGuardado } from "sections/forms/wizard/calc-previsional/haber-caja/formModel/valoresDesdeGuardado";
import { obtenerCalculoGuardado } from "services/haberCajaService";
import { obtenerCasoGuardado } from "services/casosGuardadosService";
import type { CasoGuardadoDetalle } from "services/casosGuardadosService";

// assets
import { ArrowLeft, Calculator, DocumentCloud } from "iconsax-react";

// ==============================|| HABER DE CAJA (Ley 24.241) ||============================== //

function HaberCajaLayout() {
	const [pestana, setPestana] = useState(0);
	// Cada cálculo nuevo o reabierto monta el formulario de cero
	const [version, setVersion] = useState(0);
	const [searchParams, setSearchParams] = useSearchParams();
	const { folders } = useSelector((state: any) => state.folder);
	const user = useSelector((state: any) => state.auth?.user);
	const id = user?._id || user?.id;

	const folderParam = searchParams.get("folder");
	const editParam = searchParams.get("edit");
	// Caso guardado solo al calcular (`?caso=<id>`): al recargar la página se recupera, sin volver a cobrarlo
	const casoParam = editParam ? null : searchParams.get("caso");
	const [casoAbierto, setCasoAbierto] = useState<{ id: string; caso: CasoGuardadoDetalle | null; fallo: boolean } | null>(null);
	// los casos que nacieron en esta pantalla ya están a la vista: no se vuelven a pedir
	const nacidosAca = useRef<Set<string>>(new Set());
	const casoReabierto = casoParam && casoAbierto?.id === casoParam ? casoAbierto.caso : null;
	const esperandoCaso = !!casoParam && !nacidosAca.current.has(casoParam) && casoAbierto?.id !== casoParam;
	const carpeta = folderParam ? folders.find((f: any) => f._id === folderParam) : null;

	// Haber de caja guardado que se reabre (`?edit=<id>`): se pide completo al hub. Los listados lo traen sin las
	// remuneraciones ni el detalle por fila, que es lo que hace falta para editarlo.
	const [reabierto, setReabierto] = useState<{ id: string; calc: any | null; fallo: boolean } | null>(null);
	const enEdicion = editParam && reabierto?.id === editParam ? reabierto.calc : null;

	const actualizarParams = useCallback(
		(cambios: { folder?: string | null; edit?: string | null; caso?: string | null }) => {
			const next = new URLSearchParams(searchParams);
			(["folder", "edit", "caso"] as const).forEach((k) => {
				if (!(k in cambios)) return;
				const v = cambios[k];
				if (v) next.set(k, v);
				else next.delete(k);
			});
			setSearchParams(next, { replace: true });
		},
		[searchParams, setSearchParams],
	);
	const salirEdicion = useCallback(() => {
		actualizarParams({ edit: null });
		setVersion((v) => v + 1);
	}, [actualizarParams]);
	const alGuardarEdicion = useCallback(() => {
		actualizarParams({ edit: null });
		setVersion((v) => v + 1);
		setPestana(1);
	}, [actualizarParams]);

	useEffect(() => {
		if (id && folderParam) dispatch(getFoldersByUserId(id));
	}, [id, folderParam]);

	// Con `?edit=` siempre se muestra el formulario, con el cálculo pedido al hub
	useEffect(() => {
		if (!editParam) return setReabierto(null);
		setPestana(0);
		let cancelado = false;
		obtenerCalculoGuardado(editParam)
			.then((calc) => {
				if (!cancelado) setReabierto({ id: editParam, calc: esHaberCajaGuardado(calc) ? calc : null, fallo: !esHaberCajaGuardado(calc) });
			})
			.catch(() => {
				if (!cancelado) setReabierto({ id: editParam, calc: null, fallo: true });
			});
		return () => {
			cancelado = true;
		};
	}, [editParam]);

	useEffect(() => {
		if (!casoParam) return setCasoAbierto(null);
		if (nacidosAca.current.has(casoParam)) return undefined;
		setPestana(0);
		let cancelado = false;
		obtenerCasoGuardado(casoParam)
			.then((caso) => {
				if (!cancelado) setCasoAbierto({ id: casoParam, caso: caso?.tipo === "haber" ? caso : null, fallo: caso?.tipo !== "haber" });
			})
			.catch(() => {
				if (!cancelado) setCasoAbierto({ id: casoParam, caso: null, fallo: true });
			});
		return () => {
			cancelado = true;
		};
	}, [casoParam]);
	useEffect(() => {
		if (casoParam && casoAbierto?.id === casoParam && casoAbierto.fallo) {
			enqueueSnackbar("No se encontró el caso guardado", { variant: "warning" });
			actualizarParams({ caso: null });
		}
	}, [casoParam, casoAbierto, actualizarParams]);
	const alCambiarCaso = useCallback(
		(idCaso: string | null) => {
			if (idCaso) {
				nacidosAca.current.add(idCaso);
				actualizarParams({ caso: idCaso });
			} else {
				actualizarParams({ caso: null });
				setVersion((v) => v + 1);
			}
		},
		[actualizarParams],
	);

	// El id no existe (borrado, de otro usuario o no es un haber de caja): se avisa y se sale de la edición
	useEffect(() => {
		if (editParam && reabierto?.id === editParam && reabierto.fallo) {
			enqueueSnackbar("No se encontró el haber de caja guardado que querés editar", { variant: "warning" });
			actualizarParams({ edit: null });
		}
	}, [editParam, reabierto, actualizarParams]);

	return (
		<>
			<DowngradeGracePeriodAlert />
			<Grid container spacing={3}>
				<Grid item xs={12}>
					<MainCard
						title="Haber de caja"
						secondary={
							<Button component={RouterLink} to="/apps/calc/previsional" size="small" startIcon={<ArrowLeft size={16} />}>
								Calculadora previsional
							</Button>
						}
					>
						<Box sx={{ borderBottom: 1, borderColor: "divider", mb: 3 }}>
							<Tabs value={pestana} onChange={(_e: SyntheticEvent, v: number) => setPestana(v)} aria-label="haber de caja">
								<Tab label="Calcular" icon={<Calculator />} iconPosition="start" />
								<Tab label="Guardados" icon={<DocumentCloud />} iconPosition="start" />
							</Tabs>
						</Box>
						{/* El formulario queda montado al mirar los guardados: no se pierde lo cargado */}
						<Box hidden={pestana !== 0}>
							{(editParam && !enEdicion) || esperandoCaso ? (
								<Stack spacing={2}>
									<Skeleton variant="rounded" height={48} />
									<Skeleton variant="rounded" height={200} />
								</Stack>
							) : (
								<HaberCajaCalculadora
									key={`${enEdicion?._id || casoReabierto?.id || "nuevo"}-${version}`}
									casoGuardado={casoReabierto}
									onCaso={alCambiarCaso}
									folder={carpeta}
									onFolderChange={(folderId) => actualizarParams({ folder: folderId })}
									calculadoraEnEdicion={enEdicion}
									onSalirEdicion={salirEdicion}
									onGuardado={alGuardarEdicion}
								/>
							)}
						</Box>
						{pestana === 1 && (
							<>
								<CasosGuardadosLista vista="haber" ruta="/apps/calc/previsional/haber-caja" />
								<SavedHaberCaja />
							</>
						)}
					</MainCard>
				</Grid>
			</Grid>
		</>
	);
}

export default HaberCajaLayout;
