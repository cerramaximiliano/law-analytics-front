import React, { useCallback, useEffect, useRef, useState } from "react";
import {
	Alert,
	Box,
	Button,
	Chip,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	LinearProgress,
	Stack,
	Typography,
} from "@mui/material";
import { DocumentUpload, TickCircle, Warning2 } from "iconsax-react";
import {
	HojaPrpa,
	LecturaPrpa,
	TIPOS_ACEPTADOS,
	consultarLecturaPrpa,
	iniciarLecturaPrpa,
	lectorPrpaDisponible,
	mensajeDeError,
} from "services/prpaLectorService";
import {
	ALCANCE_CARGA_PRPA,
	CargaPrpa,
	valoresDesdePrpa,
} from "sections/forms/wizard/calc-previsional/haber-caja/formModel/valoresDesdePrpa";

const CADA_MS = 3000;
const pesos = (n?: number) =>
	typeof n === "number" ? n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—";

interface Props {
	/** Vuelca en el formulario lo leído. */
	onCargar: (carga: CargaPrpa, hoja: HojaPrpa) => void;
	/** Hay datos cargados que la lectura va a reemplazar. */
	hayDatos?: boolean;
	/** Intervalo entre consultas (pruebas). */
	cadaMs?: number;
}

type Paso = "elegir" | "subiendo" | "leyendo" | "resultado" | "error";

/** Botón «Leer constancia de ANSES» y su diálogo: sube el PDF o las fotos, espera la lectura y deja revisar antes de cargar. */
export default function ImportarPrpa({ onCargar, hayDatos, cadaMs = CADA_MS }: Props) {
	const [disponible, setDisponible] = useState(false);
	const [limites, setLimites] = useState({ maxArchivos: 12, maxMB: 30 });
	const [abierto, setAbierto] = useState(false);
	const [paso, setPaso] = useState<Paso>("elegir");
	const [archivos, setArchivos] = useState<File[]>([]);
	const [lectura, setLectura] = useState<LecturaPrpa | null>(null);
	const [error, setError] = useState<string | null>(null);
	const vigente = useRef(0);
	const input = useRef<HTMLInputElement>(null);

	useEffect(() => {
		let vivo = true;
		lectorPrpaDisponible()
			.then((r) => {
				if (!vivo) return;
				setDisponible(r.disponible);
				setLimites({ maxArchivos: r.maxArchivos, maxMB: r.maxMB });
			})
			.catch(() => undefined);
		return () => {
			vivo = false;
			vigente.current++;
		};
	}, []);

	const cerrar = useCallback(() => {
		vigente.current++;
		setAbierto(false);
		setPaso("elegir");
		setArchivos([]);
		setLectura(null);
		setError(null);
	}, []);

	const fallar = (mensaje: string) => {
		setError(mensaje);
		setPaso("error");
	};

	const elegir = (lista: FileList | null) => {
		const nuevos = Array.from(lista || []);
		if (!nuevos.length) return;
		const todos = [...archivos, ...nuevos];
		if (todos.length > limites.maxArchivos) return setError(`Se pueden subir hasta ${limites.maxArchivos} archivos por lectura.`);
		if (todos.reduce((s, a) => s + a.size, 0) > limites.maxMB * 1024 * 1024)
			return setError(`Los archivos superan los ${limites.maxMB} MB. Subí solo las hojas de la constancia.`);
		setError(null);
		setArchivos(todos);
	};

	const leer = async () => {
		const turno = ++vigente.current;
		setError(null);
		setPaso("subiendo");
		try {
			let l = await iniciarLecturaPrpa(archivos);
			if (turno !== vigente.current) return;
			setLectura(l);
			setPaso("leyendo");
			while (l.estado === "en_espera" || l.estado === "leyendo") {
				await new Promise((r) => setTimeout(r, cadaMs));
				if (turno !== vigente.current) return;
				l = await consultarLecturaPrpa(l.id);
				if (turno !== vigente.current) return;
				setLectura(l);
			}
			if (l.estado === "error") return fallar(l.message || "No se pudo leer la constancia. Podés cargar los datos a mano.");
			const hoja = l.hojas?.[0];
			if (!l.encontrada || !hoja || hoja.estado === "ilegible")
				return fallar(
					"No encontramos la constancia «Detalle del beneficio» en lo que subiste, o no se pudo leer. Probá con un escaneo más nítido o cargá los datos a mano.",
				);
			setPaso("resultado");
		} catch (e) {
			if (turno === vigente.current) fallar(mensajeDeError(e));
		}
	};

	if (!disponible) return null;
	const hoja = lectura?.hojas?.[0];
	const soloRemuneraciones = ALCANCE_CARGA_PRPA === "remuneraciones";
	const carga = paso === "resultado" && hoja ? valoresDesdePrpa(hoja, ALCANCE_CARGA_PRPA) : null;
	// Con solo remuneraciones, lo que no se carga (autónomos, fechas, tiempos) no decide si la lectura está bien
	const controles = hoja ? hoja.controles.filter((c) => !soloRemuneraciones || /remuneraciones/i.test(c.control)) : [];
	const cierra = !!hoja && (soloRemuneraciones ? controles.length > 0 && controles.every((c) => c.cierra) : hoja.estado === "completa");

	return (
		<>
			<Button
				size="small"
				variant="outlined"
				startIcon={<DocumentUpload size={16} />}
				onClick={() => setAbierto(true)}
				data-testid="hc-leer-prpa"
			>
				Leer constancia de ANSES
			</Button>
			<Dialog open={abierto} onClose={paso === "subiendo" ? undefined : cerrar} maxWidth="sm" fullWidth>
				<DialogTitle>Leer la constancia de ANSES</DialogTitle>
				<DialogContent dividers>
					{(paso === "elegir" || paso === "error") && (
						<Stack spacing={2}>
							<Typography variant="body2">
								Subí el «Detalle del beneficio» (la liquidación de primeros pagos) en PDF o en fotos, solo las hojas de la constancia.
								{soloRemuneraciones
									? " Leemos las remuneraciones de la constancia para precargar la grilla. Las fechas, los tiempos de servicio y los aportes autónomos se cargan a mano."
									: " Leemos las fechas, las remuneraciones, los aportes autónomos y los tiempos de servicio para precargar el formulario."}
							</Typography>
							<Typography variant="body2" color="text.secondary">
								El archivo se usa solo para la lectura y se borra al terminar; no queda guardado. La lectura puede tardar hasta un par de
								minutos.
							</Typography>
							<input
								ref={input}
								type="file"
								hidden
								multiple
								accept={TIPOS_ACEPTADOS}
								data-testid="hc-prpa-archivos"
								onChange={(e) => {
									elegir(e.target.files);
									e.target.value = "";
								}}
							/>
							<Box>
								<Button variant="outlined" onClick={() => input.current?.click()}>
									{archivos.length ? "Agregar otro archivo" : "Elegir archivos"}
								</Button>
							</Box>
							{archivos.length > 0 && (
								<Stack direction="row" flexWrap="wrap" sx={{ gap: 1 }}>
									{archivos.map((a, i) => (
										<Chip
											key={`${a.name}-${i}`}
											label={a.name}
											size="small"
											onDelete={() => setArchivos(archivos.filter((_, j) => j !== i))}
										/>
									))}
								</Stack>
							)}
							{error && <Alert severity="error">{error}</Alert>}
						</Stack>
					)}
					{(paso === "subiendo" || paso === "leyendo") && (
						<Stack spacing={2} sx={{ py: 2 }} data-testid="hc-prpa-leyendo">
							<Typography variant="body2">
								{paso === "subiendo"
									? "Subiendo los archivos…"
									: lectura?.estado === "en_espera"
									? `En espera${
											lectura.posicion && lectura.posicion > 1
												? `: hay ${lectura.posicion - 1} lectura${lectura.posicion > 2 ? "s" : ""} antes`
												: ""
									  }…`
									: `Leyendo la constancia${lectura?.paginas ? ` (${lectura.paginas} página${lectura.paginas > 1 ? "s" : ""})` : ""}…`}
							</Typography>
							<LinearProgress />
							<Typography variant="caption" color="text.secondary">
								Puede tardar hasta un par de minutos. Podés dejar esta ventana abierta.
							</Typography>
						</Stack>
					)}
					{paso === "resultado" && hoja && carga && (
						<Stack spacing={1.5} data-testid="hc-prpa-resultado">
							<Alert
								severity={cierra && !carga.filasARevisar.length ? "success" : "warning"}
								icon={cierra && !carga.filasARevisar.length ? <TickCircle size={20} /> : <Warning2 size={20} />}
							>
								{cierra
									? carga.filasARevisar.length
										? `Los totales cierran, pero hay ${carga.filasARevisar.length} ${
												carga.filasARevisar.length === 1 ? "fila que conviene" : "filas que conviene"
										  } mirar contra el papel: el importe pudo leerse mal.`
										: "La lectura cierra con los totales que imprime la constancia."
									: "La lectura no cierra con los totales de la constancia: revisá los datos contra el papel antes de calcular."}
							</Alert>
							<Typography variant="body2">
								{hoja.tipoPrestacionImpreso ? `Prestación impresa: ${hoja.tipoPrestacionImpreso}. ` : ""}
								Remuneraciones leídas: {hoja.remuneraciones.length}
								{hoja.filas.esperadas
									? ` (el período del promedio tiene ${hoja.filas.esperadas} meses, ${hoja.filas.cubiertas ?? 0} cubiertos)`
									: ""}
								.{soloRemuneraciones ? "" : ` Períodos de autónomos: ${hoja.autonomos.length}.`}
							</Typography>
							{controles.map((c) => (
								<Typography key={c.control} variant="body2" color={c.cierra ? "success.main" : "warning.main"}>
									{c.cierra ? "✓" : "✗"} {c.control}: leído {pesos(c.suma ?? c.calculado)} · impreso {pesos(c.impreso)}
								</Typography>
							))}
							{!soloRemuneraciones && !hoja.fechas.fad && (
								<Typography variant="body2" color="warning.main">
									✗ No se leyó la fecha de adquisición del derecho.
								</Typography>
							)}
							{!soloRemuneraciones && !hoja.servicios && (
								<Typography variant="body2" color="warning.main">
									✗ No se leyeron los tiempos de servicio.
								</Typography>
							)}
							{carga.filasARevisar.length > 0 && (
								<Typography variant="body2">
									Filas a mirar contra el papel ({carga.filasARevisar.length}): {carga.filasARevisar.slice(0, 24).join(", ")}
									{carga.filasARevisar.length > 24 ? "…" : ""}
								</Typography>
							)}
							{carga.mesesSinLeer.length > 0 && (
								<Typography variant="body2">
									Meses del promedio sin leer ({carga.mesesSinLeer.length}): {carga.mesesSinLeer.slice(0, 24).join(", ")}
									{carga.mesesSinLeer.length > 24 ? "…" : ""}
								</Typography>
							)}
							{carga.aCompletar.length > 0 && (
								<Typography variant="body2">Falta completar a mano: {carga.aCompletar.join("; ")}.</Typography>
							)}
							{hayDatos && (
								<Alert severity="info">
									{soloRemuneraciones
										? "Al cargar se reemplazan las remuneraciones que ya estén en la grilla. Lo demás no se toca."
										: "Al cargar se reemplazan las fechas, las remuneraciones, los autónomos y los tiempos que ya estén en el formulario."}
								</Alert>
							)}
						</Stack>
					)}
				</DialogContent>
				<DialogActions>
					<Button color="secondary" onClick={cerrar} disabled={paso === "subiendo"}>
						{paso === "resultado" ? "Descartar" : "Cancelar"}
					</Button>
					{(paso === "elegir" || paso === "error") && (
						<Button variant="contained" onClick={leer} disabled={!archivos.length} data-testid="hc-prpa-leer">
							Leer
						</Button>
					)}
					{paso === "resultado" && hoja && carga && (
						<Button
							variant="contained"
							data-testid="hc-prpa-cargar"
							onClick={() => {
								onCargar(carga, hoja);
								cerrar();
							}}
						>
							{soloRemuneraciones ? "Cargar las remuneraciones" : "Cargar en el formulario"}
						</Button>
					)}
				</DialogActions>
			</Dialog>
		</>
	);
}
