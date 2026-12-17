import { useState } from "react";
import { Autocomplete, Box, Button, Grid, Stack, TextField, Typography, useTheme } from "@mui/material";
import { Edit2 } from "iconsax-react";
import { guardarDatosCaso } from "api/anses";
import { dispatch } from "store";
import { openSnackbar } from "store/reducers/snackbar";
import { DatosCaso as Datos, LEYES_PREVISIONALES, PROCESOS_PREVISIONALES, formatoCuil } from "utils/datosCaso";
import { BTN_SECUNDARIO } from "./MiAnses";

/**
 * Datos del caso (17/12/2026, pedido de Estudio FS Abogados): tipo de proceso, referente, ley aplicable, DNI y CUIL.
 * Viven en la carpeta: filtran Mis Carpetas y, al unir la carpeta administrativa con la judicial, pasan a la que queda.
 */

const CAMPOS: { k: keyof Datos; label: string }[] = [
	{ k: "proceso", label: "Tipo de proceso" },
	{ k: "ley", label: "Ley aplicable" },
	{ k: "referente", label: "Referente" },
	{ k: "dni", label: "DNI" },
	{ k: "cuil", label: "CUIL" },
];

const avisar = (message: string, color: "success" | "error" = "success") =>
	dispatch(openSnackbar({ open: true, message, variant: "alert", alert: { color }, close: true }));

const mostrar = (k: keyof Datos, v?: string) =>
	k === "cuil" ? formatoCuil(v) : k === "dni" && v ? Number(v).toLocaleString("es-AR") : v || "";

export function DatosCaso({
	folderId,
	datos,
	onCambio,
	soloLectura,
}: {
	folderId: string;
	datos?: Datos | null;
	onCambio: () => void;
	soloLectura?: boolean;
}) {
	const theme = useTheme();
	const [editando, setEditando] = useState(false);
	const [form, setForm] = useState<Datos>({});
	const [guardando, setGuardando] = useState(false);
	const [error, setError] = useState("");
	const hay = CAMPOS.some((c) => datos?.[c.k]);

	const abrir = () => {
		setForm({ ...(datos || {}), cuil: formatoCuil(datos?.cuil) });
		setError("");
		setEditando(true);
	};
	const cambiar = (k: keyof Datos) => (v: string | null) => setForm((f) => ({ ...f, [k]: v ?? "" }));
	const guardar = async () => {
		setGuardando(true);
		setError("");
		try {
			await guardarDatosCaso(folderId, form);
			setEditando(false);
			avisar("Datos del caso guardados");
			onCambio();
		} catch (e: any) {
			setError(e?.response?.data?.message || "No se pudieron guardar los datos. Probá de nuevo.");
		} finally {
			setGuardando(false);
		}
	};

	if (soloLectura && !hay) return null;

	return (
		<Box data-testid="datos-caso" sx={{ p: 2, borderTop: `1px solid ${theme.palette.divider}` }}>
			<Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1.25 }}>
				<Typography
					sx={{ fontSize: "0.68rem", fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "text.secondary" }}
				>
					Datos del caso
				</Typography>
				{!soloLectura && !editando && (
					<Button
						size="small"
						variant="outlined"
						startIcon={<Edit2 size={14} />}
						onClick={abrir}
						sx={BTN_SECUNDARIO}
						data-testid="datos-caso-editar"
					>
						{hay ? "Editar" : "Completar"}
					</Button>
				)}
			</Stack>

			{editando ? (
				<Stack spacing={2}>
					<Grid container spacing={1.5}>
						<Grid item xs={12} sm={6}>
							<Autocomplete
								freeSolo
								options={PROCESOS_PREVISIONALES}
								value={form.proceso || ""}
								onChange={(_, v) => cambiar("proceso")(v)}
								onInputChange={(_, v) => cambiar("proceso")(v)}
								renderInput={(p) => (
									<TextField {...p} size="small" label="Tipo de proceso" inputProps={{ ...p.inputProps, maxLength: 120 }} />
								)}
							/>
						</Grid>
						<Grid item xs={12} sm={6}>
							<Autocomplete
								freeSolo
								options={LEYES_PREVISIONALES}
								value={form.ley || ""}
								onChange={(_, v) => cambiar("ley")(v)}
								onInputChange={(_, v) => cambiar("ley")(v)}
								renderInput={(p) => (
									<TextField {...p} size="small" label="Ley aplicable" inputProps={{ ...p.inputProps, maxLength: 120 }} />
								)}
							/>
						</Grid>
						<Grid item xs={12} sm={4}>
							<TextField
								fullWidth
								size="small"
								label="Referente"
								value={form.referente || ""}
								onChange={(e) => cambiar("referente")(e.target.value)}
								inputProps={{ maxLength: 120 }}
							/>
						</Grid>
						<Grid item xs={12} sm={4}>
							<TextField
								fullWidth
								size="small"
								label="DNI"
								value={form.dni || ""}
								onChange={(e) => cambiar("dni")(e.target.value.replace(/[^\d.]/g, ""))}
								inputProps={{ inputMode: "numeric", maxLength: 10 }}
								helperText={form.cuil && !form.dni ? "Se completa con el del CUIL" : " "}
							/>
						</Grid>
						<Grid item xs={12} sm={4}>
							<TextField
								fullWidth
								size="small"
								label="CUIL"
								placeholder="20-12345678-6"
								value={form.cuil || ""}
								onChange={(e) => cambiar("cuil")(e.target.value.replace(/[^\d-]/g, ""))}
								onBlur={() => setForm((f) => ({ ...f, cuil: formatoCuil(f.cuil) }))}
								inputProps={{ inputMode: "numeric", maxLength: 13 }}
								helperText=" "
							/>
						</Grid>
					</Grid>
					{error && (
						<Typography variant="body2" color="error" data-testid="datos-caso-error">
							{error}
						</Typography>
					)}
					<Stack direction="row" spacing={1} justifyContent="flex-end">
						<Button size="small" onClick={() => setEditando(false)} disabled={guardando}>
							Cancelar
						</Button>
						<Button size="small" variant="contained" onClick={guardar} disabled={guardando} data-testid="datos-caso-guardar">
							Guardar
						</Button>
					</Stack>
				</Stack>
			) : hay ? (
				<Grid container spacing={1.5}>
					{CAMPOS.map(({ k, label }) => (
						<Grid item xs={6} sm={4} md={k === "proceso" || k === "ley" ? 6 : 4} key={k}>
							<Typography variant="caption" color="text.secondary" display="block">
								{label}
							</Typography>
							<Typography variant="body2" sx={{ fontWeight: datos?.[k] ? 500 : 400, color: datos?.[k] ? "text.primary" : "text.disabled" }}>
								{mostrar(k, datos?.[k]) || "—"}
							</Typography>
						</Grid>
					))}
				</Grid>
			) : (
				<Typography variant="body2" color="text.secondary">
					Tipo de proceso, ley aplicable, referente, DNI y CUIL del cliente. Sirven para filtrar Mis Carpetas y pasan a la carpeta judicial
					cuando las unís.
				</Typography>
			)}
		</Box>
	);
}
