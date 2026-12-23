import React, { useEffect, useMemo, useState } from "react";
import { Autocomplete, Chip, CircularProgress, InputLabel, Stack, TextField, Typography } from "@mui/material";
import { useFormikContext } from "formik";
import { useDispatch, useSelector } from "store";
import { getFoldersByGroupId, getFoldersByUserId } from "store/reducers/folder";
import { useTeam } from "contexts/TeamContext";
import { Folder } from "types/folders";

// Vincular el contacto a una o más carpetas al crearlo, sin tener que entrar a cada carpeta.
// Es opcional: sin elegir nada el contacto se crea suelto, como siempre.
const FolderLinkField = () => {
	const dispatch = useDispatch();
	const { values, setFieldValue } = useFormikContext<{ folderIds?: string[] }>();
	const { folders } = useSelector((state) => state.folder);
	const { user } = useSelector((state) => state.auth);
	const { isTeamMode, activeTeam } = useTeam();
	const [loading, setLoading] = useState(false);

	useEffect(() => {
		if (folders.length > 0) return;
		let cancelled = false;
		const load = async () => {
			setLoading(true);
			try {
				if (isTeamMode && activeTeam?._id) await dispatch(getFoldersByGroupId(activeTeam._id));
				else if (user?._id) await dispatch(getFoldersByUserId(user._id));
			} catch (error) {
				// Sin carpetas el campo queda vacío; el contacto se puede crear igual.
			} finally {
				if (!cancelled) setLoading(false);
			}
		};
		load();
		return () => {
			cancelled = true;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	const options = useMemo(
		() =>
			(folders as Folder[])
				.filter((folder) => !(folder as any).archived)
				.slice()
				.sort((a, b) => (a.folderName || "").localeCompare(b.folderName || "", "es")),
		[folders],
	);
	const selected = useMemo(() => options.filter((folder) => (values.folderIds || []).includes(folder._id)), [options, values.folderIds]);

	return (
		<Stack spacing={1}>
			<InputLabel htmlFor="contact-folder-link">Vincular a carpetas</InputLabel>
			<Autocomplete
				multiple
				id="contact-folder-link"
				data-testid="contact-folder-link"
				size="small"
				options={options}
				value={selected}
				loading={loading}
				disableCloseOnSelect
				getOptionLabel={(folder) => folder.folderName || "Carpeta sin nombre"}
				isOptionEqualToValue={(a, b) => a._id === b._id}
				onChange={(_event, value) =>
					setFieldValue(
						"folderIds",
						value.map((folder) => folder._id),
					)
				}
				noOptionsText="No hay carpetas que coincidan"
				loadingText="Cargando carpetas…"
				renderTags={(value, getTagProps) =>
					value.map((folder, index) => (
						<Chip {...getTagProps({ index })} key={folder._id} size="small" label={folder.folderName} sx={{ maxWidth: 220 }} />
					))
				}
				renderInput={(params) => (
					<TextField
						{...params}
						placeholder={selected.length ? "" : "Buscá por carátula"}
						InputProps={{
							...params.InputProps,
							endAdornment: (
								<>
									{loading ? <CircularProgress color="inherit" size={16} /> : null}
									{params.InputProps.endAdornment}
								</>
							),
						}}
					/>
				)}
			/>
			<Typography variant="caption" color="text.secondary">
				Opcional. Podés elegir más de una.
			</Typography>
		</Stack>
	);
};

export default FolderLinkField;
