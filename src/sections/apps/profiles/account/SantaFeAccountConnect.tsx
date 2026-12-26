import { useState, useEffect, useCallback } from "react";
import {
	Box,
	Stack,
	Typography,
	TextField,
	MenuItem,
	Button,
	InputAdornment,
	IconButton,
	Tooltip,
	CircularProgress,
	Skeleton,
	Chip,
	Dialog,
	DialogContent,
	DialogActions,
	alpha,
	useTheme,
} from "@mui/material";
import { Eye, EyeSlash, ShieldTick, Clock, Link1, Trash, Edit2 } from "iconsax-react";
import { useSnackbar } from "notistack";
import { BRAND_BLUE } from "themes/dashboardTokens";
import santaFeCredentialsService, { SantaFeCatalogItem, SantaFeCredentialData } from "api/santaFeCredentials";

// Respaldo si el hub no manda los catálogos (son los del portal: /iol/circunscripciones y /iol/colegios).
const CIRCUNSCRIPCIONES_DEFAULT: SantaFeCatalogItem[] = [
	{ id: 1, nombre: "Santa Fe" },
	{ id: 2, nombre: "Rosario" },
	{ id: 3, nombre: "Venado Tuerto" },
	{ id: 4, nombre: "Reconquista" },
	{ id: 5, nombre: "Rafaela" },
];
const COLEGIOS_DEFAULT: SantaFeCatalogItem[] = [{ id: 0, nombre: "Abogados" }];

// Patrón de la app: snackbars abajo a la derecha.
const SNACK_ANCHOR = { vertical: "bottom", horizontal: "right" } as const;

/**
 * Credencial de SISFE (Poder Judicial de Santa Fe), etapa 1: el usuario deja su usuario, clave,
 * circunscripción y colegio —lo que pide el login del portal—. Se guarda cifrada y queda a la espera:
 * todavía no hay validación ni sincronización, así que acá no hay estados de «conectado» ni polling.
 */
const SantaFeAccountConnect = () => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const { enqueueSnackbar } = useSnackbar();

	const [loading, setLoading] = useState(true);
	const [credential, setCredential] = useState<SantaFeCredentialData | null>(null);
	const [circunscripciones, setCircunscripciones] = useState<SantaFeCatalogItem[]>(CIRCUNSCRIPCIONES_DEFAULT);
	const [colegios, setColegios] = useState<SantaFeCatalogItem[]>(COLEGIOS_DEFAULT);

	const [editing, setEditing] = useState(false);
	const [username, setUsername] = useState("");
	const [password, setPassword] = useState("");
	const [idCircunscripcion, setIdCircunscripcion] = useState<number | "">("");
	const [idColegio, setIdColegio] = useState<number>(0);
	const [showPassword, setShowPassword] = useState(false);
	const [submitting, setSubmitting] = useState(false);

	const [removeOpen, setRemoveOpen] = useState(false);
	const [removing, setRemoving] = useState(false);

	const fetchStatus = useCallback(async () => {
		setLoading(true);
		const res = await santaFeCredentialsService.getStatus();
		const data = res.success ? res.data : undefined;
		setCredential(data?.credential ?? null);
		if (data?.circunscripciones?.length) setCircunscripciones(data.circunscripciones);
		if (data?.colegios?.length) setColegios(data.colegios);
		setLoading(false);
	}, []);

	useEffect(() => {
		fetchStatus();
	}, [fetchStatus]);

	const startEdit = () => {
		// Se precarga lo guardado y queda editable: como todavía no validamos contra el portal,
		// un usuario mal tipeado tiene que poder corregirse.
		setUsername(credential?.username || "");
		setIdCircunscripcion(credential?.idCircunscripcion ?? "");
		setIdColegio(credential?.idColegio ?? 0);
		setPassword("");
		setShowPassword(false);
		setEditing(true);
	};
	const cancelEdit = () => {
		setEditing(false);
		setUsername("");
		setPassword("");
		setIdCircunscripcion("");
	};

	const handleSave = async () => {
		if (!username.trim() || !password) {
			enqueueSnackbar("Ingresá tu usuario y tu clave de SISFE", { variant: "warning", anchorOrigin: SNACK_ANCHOR });
			return;
		}
		if (idCircunscripcion === "") {
			enqueueSnackbar("Elegí la circunscripción con la que ingresás a SISFE", { variant: "warning", anchorOrigin: SNACK_ANCHOR });
			return;
		}
		try {
			setSubmitting(true);
			const res = await santaFeCredentialsService.save({ username: username.trim(), password, idCircunscripcion, idColegio });
			if (res.success) {
				enqueueSnackbar(res.message || "Guardamos tu clave de SISFE.", { variant: "success", anchorOrigin: SNACK_ANCHOR });
				setCredential(res.data?.credential ?? null);
				cancelEdit();
			} else {
				enqueueSnackbar(res.error || "No se pudo guardar la clave", { variant: "error", anchorOrigin: SNACK_ANCHOR });
			}
		} finally {
			setSubmitting(false);
		}
	};

	const confirmRemove = async () => {
		try {
			setRemoving(true);
			const res = await santaFeCredentialsService.remove();
			if (res.success) {
				enqueueSnackbar(res.message || "Eliminamos tu clave de SISFE.", { variant: "success", anchorOrigin: SNACK_ANCHOR });
				setRemoveOpen(false);
				setCredential(null);
			} else {
				enqueueSnackbar(res.error || "No se pudo eliminar la clave", { variant: "error", anchorOrigin: SNACK_ANCHOR });
				await fetchStatus();
			}
		} finally {
			setRemoving(false);
		}
	};

	if (loading) {
		return (
			<Stack spacing={1.25} sx={{ py: 0.5 }}>
				<Skeleton variant="rounded" height={56} />
				<Skeleton variant="text" width="60%" />
				<Skeleton variant="text" width="35%" />
			</Stack>
		);
	}

	const renderForm = () => (
		<Stack spacing={1.5}>
			<Typography sx={{ fontSize: "0.82rem", color: "text.secondary" }}>
				Cargá los mismos datos con los que ingresás a SISFE (sisfe.justiciasantafe.gov.ar) como profesional matriculado. La integración con
				Santa Fe está en desarrollo: con tu clave la construimos y la probamos sobre tus causas, y vas a ser de los primeros en usarla. Se
				guarda encriptada (AES-256) y podés eliminarla cuando quieras.
			</Typography>
			<Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
				<TextField
					select
					fullWidth
					size="small"
					label="Circunscripción"
					value={idCircunscripcion}
					onChange={(e) => setIdCircunscripcion(e.target.value === "" ? "" : Number(e.target.value))}
				>
					{circunscripciones.map((c) => (
						<MenuItem key={c.id} value={c.id}>
							{c.nombre}
						</MenuItem>
					))}
				</TextField>
				<TextField
					select
					fullWidth
					size="small"
					label="Colegio"
					value={idColegio}
					onChange={(e) => setIdColegio(Number(e.target.value))}
					disabled={colegios.length <= 1}
					helperText={colegios.length <= 1 ? "Por ahora, solo matriculados del Colegio de Abogados." : undefined}
				>
					{colegios.map((c) => (
						<MenuItem key={c.id} value={c.id}>
							{c.nombre}
						</MenuItem>
					))}
				</TextField>
			</Stack>
			<TextField
				fullWidth
				size="small"
				label="Usuario de SISFE"
				placeholder="El usuario con el que ingresás al portal"
				value={username}
				onChange={(e) => setUsername(e.target.value)}
				autoComplete="off"
				inputProps={{ autoCapitalize: "none", autoCorrect: "off", spellCheck: false, maxLength: 120 }}
			/>
			<TextField
				fullWidth
				size="small"
				label="Clave de SISFE"
				type={showPassword ? "text" : "password"}
				value={password}
				onChange={(e) => setPassword(e.target.value)}
				autoComplete="new-password"
				helperText="Todavía no la verificamos contra el portal: revisá que esté bien escrita (distingue mayúsculas)."
				inputProps={{ maxLength: 120 }}
				InputProps={{
					endAdornment: (
						<InputAdornment position="end">
							<Tooltip title="Se almacena encriptada (AES-256)">
								<ShieldTick size={16} variant="Bulk" color={BRAND_BLUE} />
							</Tooltip>
							<IconButton onClick={() => setShowPassword((s) => !s)} edge="end" size="small">
								{showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
							</IconButton>
						</InputAdornment>
					),
				}}
			/>
			<Stack direction="row" spacing={1}>
				<Button
					variant="contained"
					size="small"
					onClick={handleSave}
					disabled={submitting}
					startIcon={submitting ? <CircularProgress size={14} color="inherit" /> : <Link1 size={16} />}
					sx={{ bgcolor: BRAND_BLUE, textTransform: "none", "&:hover": { bgcolor: alpha(BRAND_BLUE, 0.88) } }}
				>
					{submitting ? "Guardando…" : credential ? "Actualizar clave" : "Guardar clave de SISFE"}
				</Button>
				{editing && credential && (
					<Button size="small" onClick={cancelEdit} disabled={submitting} sx={{ color: "text.secondary", textTransform: "none" }}>
						Cancelar
					</Button>
				)}
			</Stack>
		</Stack>
	);

	const renderCard = (c: SantaFeCredentialData) => (
		<Stack spacing={1.5}>
			<Box
				sx={{
					p: 1.5,
					borderRadius: 1.25,
					bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.04),
					border: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.2 : 0.14)}`,
				}}
			>
				<Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
					<Clock size={18} variant="Bulk" color={BRAND_BLUE} />
					<Typography sx={{ fontSize: "0.88rem", fontWeight: 600 }}>Clave de SISFE guardada</Typography>
					<Chip size="small" label="Integración en desarrollo" sx={{ ml: "auto" }} />
				</Stack>
				<Typography sx={{ fontSize: "0.76rem", color: "text.secondary" }}>
					{c.username && (
						<>
							Usuario{" "}
							<Box component="span" sx={{ fontWeight: 600, color: "text.primary" }}>
								{c.username}
							</Box>{" "}
							·{" "}
						</>
					)}
					{[c.circunscripcion && `Circunscripción ${c.circunscripcion}`, c.colegio && `Colegio de ${c.colegio}`]
						.filter(Boolean)
						.join(" · ")}
				</Typography>
				<Typography sx={{ fontSize: "0.76rem", color: "text.secondary", mt: 0.5 }}>
					Tus causas de Santa Fe todavía no se sincronizan. Te avisamos por correo cuando la integración esté activa.
				</Typography>
			</Box>
			<Stack direction="row" spacing={1}>
				<Button
					size="small"
					variant="outlined"
					onClick={startEdit}
					startIcon={<Edit2 size={15} />}
					sx={{ borderColor: BRAND_BLUE, color: BRAND_BLUE, textTransform: "none" }}
				>
					Actualizar clave
				</Button>
				<Button
					size="small"
					color="error"
					onClick={() => setRemoveOpen(true)}
					startIcon={<Trash size={16} />}
					sx={{ textTransform: "none" }}
				>
					Eliminar
				</Button>
			</Stack>
		</Stack>
	);

	return (
		<>
			{editing || !credential ? renderForm() : renderCard(credential)}

			<Dialog open={removeOpen} onClose={() => !removing && setRemoveOpen(false)} maxWidth="xs" fullWidth>
				<DialogContent sx={{ pt: 2.5 }}>
					<Stack spacing={1}>
						<Typography sx={{ fontSize: "1rem", fontWeight: 700 }}>¿Eliminar tu clave de SISFE?</Typography>
						<Typography sx={{ fontSize: "0.8rem", color: "text.secondary" }}>
							La borramos de nuestros servidores. Podés volver a cargarla cuando quieras.
						</Typography>
					</Stack>
				</DialogContent>
				<DialogActions sx={{ px: 3, pb: 2 }}>
					<Button onClick={() => setRemoveOpen(false)} disabled={removing} sx={{ color: "text.secondary", textTransform: "none" }}>
						Cancelar
					</Button>
					<Button
						variant="contained"
						color="error"
						onClick={confirmRemove}
						disabled={removing}
						startIcon={removing ? <CircularProgress size={14} color="inherit" /> : <Trash size={16} />}
						sx={{ textTransform: "none" }}
					>
						{removing ? "Eliminando…" : "Eliminar"}
					</Button>
				</DialogActions>
			</Dialog>
		</>
	);
};

export default SantaFeAccountConnect;
