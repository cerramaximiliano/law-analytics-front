import React, { useMemo, useRef, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import {
	Alert,
	Box,
	Button,
	Checkbox,
	Chip,
	CircularProgress,
	Dialog,
	DialogActions,
	DialogContent,
	DialogTitle,
	FormControlLabel,
	Grid,
	Link,
	MenuItem,
	Stack,
	TextField,
	Typography,
} from "@mui/material";
import { DocumentUpload } from "iconsax-react";
import { useTeam } from "contexts/TeamContext";
import {
	CAMPOS,
	CampoContacto,
	Emparejado,
	PLANTILLA_CSV,
	armarFilas,
	decodificar,
	type OrigenImportacion,
	esFichaLex,
	fichasLexATabla,
	emparejar,
	leerDelimitado,
	limpiarMatriz,
	nombresDeColumnas,
	tieneEncabezado,
} from "utils/contactImport";
import { esXlsViejo, leerXlsViejo } from "utils/xlsViejo";

// ==============================|| IMPORTAR CONTACTOS DESDE UN ARCHIVO ||============================== //
const FORMATOS = [
	{
		titulo: "Lex Doctor",
		extension: ".xls",
		detalle:
			"El listado de contactos tal como lo exporta Lex Doctor, sin tocarlo. Se reconoce solo y trae nombre, DNI, estado civil, nacionalidad, domicilio, teléfonos, email, fecha de nacimiento y observaciones.",
	},
	{
		titulo: "Excel o CSV",
		extension: ".xlsx · .csv",
		detalle:
			"Un contacto por fila, con los títulos de las columnas en la primera. Sirve la exportación de cualquier otro programa o la planilla de ejemplo.",
	},
];
const CONDICIONES = [
	"Hasta 2.000 contactos y 10 MB por archivo; si tenés más, importalos en partes.",
	"Los que ya existen (mismo CUIT, DNI o nombre) se saltean, salvo que elijas incluirlos: no se pisa nada.",
	"Entran como «Cliente» salvo que el archivo indique el rol, y cuentan para el límite de contactos de tu plan.",
];

// Excel (.xlsx) o texto delimitado (CSV). El archivo se lee en el navegador; al servidor van las filas ya
// emparejadas. Tres pasos: elegir archivo → emparejar columnas → revisar (simulación) e importar.

const API = import.meta.env.VITE_BASE_URL;
const MAX_FILAS = 2000;
const MAX_BYTES = 10 * 1024 * 1024;

interface Detalle {
	fila: number;
	nombre?: string;
	motivo?: string;
	con?: string;
	error?: string;
}
interface Resumen {
	total: number;
	aImportar: number;
	importados: number;
	duplicados: number;
	duplicadosDetalle: Detalle[];
	invalidos: number;
	invalidosDetalle: Detalle[];
	sinCupo: number;
	conAvisos: { fila: number; avisos: string[] }[];
	cupo: { limit: number; usados: number; disponibles: number };
}

interface Props {
	open: boolean;
	onClose: () => void;
	onImported: () => void;
}

const MOTIVO: Record<string, string> = { cuit: "mismo CUIT/CUIL", documento: "mismo DNI", nombre: "mismo nombre" };

const ImportContactsDialog: React.FC<Props> = ({ open, onClose, onImported }) => {
	const navigate = useNavigate();
	const { getRequestHeaders } = useTeam();
	const inputRef = useRef<HTMLInputElement>(null);
	const [paso, setPaso] = useState<"archivo" | "columnas" | "revisar" | "listo">("archivo");
	const [archivo, setArchivo] = useState("");
	const [origen, setOrigen] = useState<OrigenImportacion>("csv");
	const [matriz, setMatriz] = useState<string[][]>([]);
	const [conEncabezado, setConEncabezado] = useState(true);
	const [emparejado, setEmparejado] = useState<Emparejado>({});
	const [incluirDuplicados, setIncluirDuplicados] = useState(false);
	const [resumen, setResumen] = useState<Resumen | null>(null);
	const [cargando, setCargando] = useState(false);
	const [error, setError] = useState("");

	const columnas = useMemo(() => nombresDeColumnas(matriz, conEncabezado), [matriz, conEncabezado]);
	const datos = useMemo(() => (conEncabezado ? matriz.slice(1) : matriz), [matriz, conEncabezado]);
	const filas = useMemo(() => armarFilas(datos, emparejado), [datos, emparejado]);

	const reiniciar = () => {
		setPaso("archivo");
		setArchivo("");
		setMatriz([]);
		setEmparejado({});
		setIncluirDuplicados(false);
		setResumen(null);
		setError("");
	};
	const cerrar = () => {
		if (cargando) return;
		const importo = paso === "listo";
		reiniciar();
		onClose();
		if (importo) onImported();
	};

	const leerArchivo = async (file: File) => {
		setError("");
		if (file.size > MAX_BYTES) return setError("El archivo supera los 10 MB. Dividilo en partes.");
		const nombre = file.name.toLowerCase();
		setCargando(true);
		try {
			let m: string[][];
			let crudo: unknown[][] | null = null;
			if (nombre.endsWith(".xlsx")) {
				const { readSheet } = await import("read-excel-file/browser");
				crudo = (await readSheet(file)) as unknown[][];
			} else if (nombre.endsWith(".xls")) {
				const buffer = await file.arrayBuffer();
				if (!esXlsViejo(buffer)) {
					return setError("Este tipo de .xls no se puede leer. Abrilo en Excel y guardalo como .xlsx o como CSV.");
				}
				crudo = leerXlsViejo(buffer);
			}
			const esLex = !!crudo && esFichaLex(crudo);
			if (crudo) m = esLex ? fichasLexATabla(crudo) : limpiarMatriz(crudo);
			else m = leerDelimitado(decodificar(await file.arrayBuffer()));
			if (!m.length) return setError("El archivo no tiene filas.");
			const encabezado = tieneEncabezado(m);
			if (m.length - (encabezado ? 1 : 0) > MAX_FILAS) {
				return setError(`El archivo tiene más de ${MAX_FILAS} contactos. Dividilo en partes e importalas de a una.`);
			}
			setArchivo(file.name);
			setOrigen(esLex ? "lex-doctor" : crudo ? "excel" : "csv");
			setMatriz(m);
			setConEncabezado(encabezado);
			setEmparejado(encabezado ? emparejar(m[0]) : {});
			setPaso("columnas");
		} catch {
			setError("No se pudo leer el archivo. Probá guardarlo como .xlsx o como CSV.");
		} finally {
			setCargando(false);
		}
	};

	const enviar = async (dryRun: boolean, conDuplicados = incluirDuplicados) => {
		setCargando(true);
		setError("");
		try {
			const res = await axios.post(
				`${API}/api/contacts/import`,
				{ filas, dryRun, incluirDuplicados: conDuplicados, origen, archivo },
				{ headers: getRequestHeaders(), withCredentials: true },
			);
			setResumen(res.data);
			setPaso(dryRun ? "revisar" : "listo");
		} catch (e: any) {
			setError(e?.response?.data?.message || "No se pudo procesar el archivo.");
		} finally {
			setCargando(false);
		}
	};

	const cambiarColumna = (campo: CampoContacto, valor: string) => {
		setEmparejado((prev) => {
			const next = { ...prev };
			if (valor === "") delete next[campo];
			else next[campo] = Number(valor);
			return next;
		});
	};

	const descargarPlantilla = () => {
		const url = URL.createObjectURL(new Blob([PLANTILLA_CSV], { type: "text/csv;charset=utf-8" }));
		const a = document.createElement("a");
		a.href = url;
		a.download = "plantilla-contactos.csv";
		a.click();
		URL.revokeObjectURL(url);
	};

	const muestra = (campo: CampoContacto) => {
		const col = emparejado[campo];
		if (col === undefined) return "";
		return datos
			.slice(0, 3)
			.map((f) => f[col])
			.filter(Boolean)
			.join(" · ");
	};

	return (
		<Dialog open={open} onClose={cerrar} maxWidth="md" fullWidth data-testid="importar-contactos">
			<DialogTitle>Importar contactos · Excel, CSV o Lex Doctor</DialogTitle>
			<DialogContent dividers>
				<Stack spacing={2}>
					{error && (
						<Alert severity="error" data-testid="importar-error">
							{error}
						</Alert>
					)}

					{paso === "archivo" && (
						<>
							<Typography variant="body2" color="text.secondary">
								Traé tus contactos desde otro programa sin cargarlos uno por uno. Antes de guardar vas a ver qué columna va a cada dato y un
								resumen de lo que entra.
							</Typography>
							<Grid container spacing={1.5} data-testid="importar-formatos">
								{FORMATOS.map((f) => (
									<Grid item xs={12} sm={6} key={f.titulo}>
										<Box sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: 1.5, height: "100%" }}>
											<Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
												<Typography variant="subtitle2">{f.titulo}</Typography>
												<Chip size="small" variant="outlined" label={f.extension} />
											</Stack>
											<Typography variant="caption" color="text.secondary" display="block">
												{f.detalle}
											</Typography>
										</Box>
									</Grid>
								))}
							</Grid>
							<Box component="ul" sx={{ m: 0, pl: 2.5, color: "text.secondary", typography: "caption" }}>
								{CONDICIONES.map((c) => (
									<li key={c}>{c}</li>
								))}
							</Box>
							<Box
								onDragOver={(e) => e.preventDefault()}
								onDrop={(e) => {
									e.preventDefault();
									const f = e.dataTransfer.files?.[0];
									if (f) leerArchivo(f);
								}}
								sx={{ border: "1px dashed", borderColor: "divider", borderRadius: 2, p: 4, textAlign: "center" }}
							>
								<input
									ref={inputRef}
									type="file"
									hidden
									accept=".xlsx,.xls,.csv,.txt,.tsv"
									aria-label="Archivo de contactos"
									data-testid="importar-archivo"
									onChange={(e) => {
										const f = e.target.files?.[0];
										e.target.value = "";
										if (f) leerArchivo(f);
									}}
								/>
								<Button
									variant="contained"
									startIcon={cargando ? <CircularProgress size={16} color="inherit" /> : <DocumentUpload size={18} />}
									disabled={cargando}
									onClick={() => inputRef.current?.click()}
								>
									Elegir archivo
								</Button>
								<Typography variant="caption" display="block" color="text.secondary" sx={{ mt: 1 }}>
									o arrastralo acá · hasta {MAX_FILAS.toLocaleString("es-AR")} contactos por archivo
								</Typography>
							</Box>
							<Typography variant="body2">
								¿No tenés un archivo armado?{" "}
								<Link component="button" type="button" onClick={descargarPlantilla}>
									Descargá la planilla de ejemplo
								</Link>
								.
							</Typography>
						</>
					)}

					{paso === "columnas" && (
						<>
							<Typography variant="body2" color="text.secondary">
								<strong>{archivo}</strong> · {datos.length.toLocaleString("es-AR")} filas. Revisá qué columna del archivo va a cada dato;
								las que no elijas no se importan.
							</Typography>
							<FormControlLabel
								control={
									<Checkbox
										checked={conEncabezado}
										onChange={(e) => {
											setConEncabezado(e.target.checked);
											setEmparejado(e.target.checked ? emparejar(matriz[0] || []) : {});
										}}
									/>
								}
								label="La primera fila tiene los títulos de las columnas"
							/>
							<Grid container spacing={1.5}>
								{CAMPOS.map(({ campo, label, ayuda }) => (
									<Grid item xs={12} sm={6} key={campo}>
										<TextField
											select
											fullWidth
											size="small"
											label={label}
											value={emparejado[campo] === undefined ? "" : String(emparejado[campo])}
											onChange={(e) => cambiarColumna(campo, e.target.value)}
											helperText={muestra(campo) || ayuda || " "}
											inputProps={{ "data-testid": `importar-col-${campo}` }}
											SelectProps={{ displayEmpty: true }}
											InputLabelProps={{ shrink: true }}
										>
											<MenuItem value="">
												<em>No importar</em>
											</MenuItem>
											{columnas.map((c, i) => (
												<MenuItem key={i} value={String(i)}>
													{c}
												</MenuItem>
											))}
										</TextField>
									</Grid>
								))}
							</Grid>
						</>
					)}

					{paso === "revisar" && resumen && (
						<>
							<Alert severity={resumen.aImportar ? "info" : "warning"} data-testid="importar-resumen">
								{resumen.aImportar
									? `Se van a importar ${resumen.aImportar.toLocaleString("es-AR")} de ${resumen.total.toLocaleString("es-AR")} contactos.`
									: "No hay contactos para importar de este archivo."}
							</Alert>
							{resumen.sinCupo > 0 && (
								<Alert
									severity="warning"
									data-testid="importar-sin-cupo"
									action={
										<Button color="inherit" size="small" onClick={() => navigate("/suscripciones/tables?source=importar_contactos")}>
											Ver planes
										</Button>
									}
								>
									{resumen.sinCupo.toLocaleString("es-AR")} no entran en tu plan: tenés {resumen.cupo.usados.toLocaleString("es-AR")} de{" "}
									{resumen.cupo.limit.toLocaleString("es-AR")} contactos activos. Se importan los primeros del archivo.
								</Alert>
							)}
							{resumen.duplicados > 0 && (
								<Box>
									<Typography variant="subtitle2">
										{resumen.duplicados.toLocaleString("es-AR")} ya {resumen.duplicados === 1 ? "existe" : "existen"} en tus contactos o{" "}
										{resumen.duplicados === 1 ? "está repetido" : "están repetidos"} en el archivo
									</Typography>
									<Lista
										items={resumen.duplicadosDetalle.map(
											(d) => `Fila ${d.fila}: ${d.nombre} — ${MOTIVO[d.motivo || ""] || "repetido"} que «${d.con}»`,
										)}
										total={resumen.duplicados}
									/>
									<FormControlLabel
										control={
											<Checkbox
												checked={incluirDuplicados}
												disabled={cargando}
												onChange={(e) => {
													setIncluirDuplicados(e.target.checked);
													enviar(true, e.target.checked);
												}}
											/>
										}
										label="Importarlos igual (quedan duplicados)"
									/>
								</Box>
							)}
							{resumen.invalidos > 0 && (
								<Box>
									<Typography variant="subtitle2">{resumen.invalidos.toLocaleString("es-AR")} sin nombre: no se importan</Typography>
									<Lista items={resumen.invalidosDetalle.map((d) => `Fila ${d.fila}: ${d.error}`)} total={resumen.invalidos} />
								</Box>
							)}
							{resumen.conAvisos.length > 0 && (
								<Box>
									<Typography variant="subtitle2">
										{resumen.conAvisos.length.toLocaleString("es-AR")} con datos para revisar después
									</Typography>
									<Lista items={resumen.conAvisos.map((a) => `Fila ${a.fila}: ${a.avisos.join(" ")}`)} total={resumen.conAvisos.length} />
								</Box>
							)}
							<Typography variant="caption" color="text.secondary">
								Los contactos entran como «Cliente» si el archivo no trae rol, y sin domicilio si no lo trae. Podés completarlos después.
							</Typography>
						</>
					)}

					{paso === "listo" && resumen && (
						<Alert severity="success" data-testid="importar-listo">
							Se importaron {resumen.importados.toLocaleString("es-AR")} contactos.
							{resumen.duplicados > 0 && !incluirDuplicados
								? ` ${resumen.duplicados.toLocaleString("es-AR")} ya existían y se omitieron.`
								: ""}
							{resumen.sinCupo > 0 ? ` ${resumen.sinCupo.toLocaleString("es-AR")} quedaron afuera por el tope del plan.` : ""}
						</Alert>
					)}
				</Stack>
			</DialogContent>
			<DialogActions>
				{paso === "columnas" && (
					<Button onClick={reiniciar} disabled={cargando}>
						Elegir otro archivo
					</Button>
				)}
				{paso === "revisar" && (
					<Button onClick={() => setPaso("columnas")} disabled={cargando}>
						Volver
					</Button>
				)}
				<Box sx={{ flex: 1 }} />
				<Button onClick={cerrar} disabled={cargando} color={paso === "listo" ? "primary" : "inherit"}>
					{paso === "listo" ? "Cerrar" : "Cancelar"}
				</Button>
				{paso === "columnas" && (
					<Button
						variant="contained"
						disabled={cargando || emparejado.name === undefined}
						onClick={() => enviar(true)}
						data-testid="importar-revisar"
					>
						{cargando ? "Revisando…" : "Revisar"}
					</Button>
				)}
				{paso === "revisar" && resumen && (
					<Button
						variant="contained"
						disabled={cargando || !resumen.aImportar}
						onClick={() => enviar(false)}
						data-testid="importar-confirmar"
					>
						{cargando ? "Importando…" : `Importar ${resumen.aImportar.toLocaleString("es-AR")} contactos`}
					</Button>
				)}
			</DialogActions>
		</Dialog>
	);
};

const Lista: React.FC<{ items: string[]; total: number }> = ({ items, total }) => (
	<Box sx={{ maxHeight: 140, overflowY: "auto", my: 0.5, pl: 1 }}>
		{items.slice(0, 50).map((t, i) => (
			<Typography key={i} variant="caption" display="block" color="text.secondary">
				{t}
			</Typography>
		))}
		{total > 50 && (
			<Typography variant="caption" display="block" color="text.secondary">
				… y {(total - 50).toLocaleString("es-AR")} más.
			</Typography>
		)}
	</Box>
);

export default ImportContactsDialog;
