import React from "react";
import { Grid, Stack, InputLabel } from "@mui/material";
import { useFormikContext } from "formik";
import data from "data/folder.json";
import InputField from "components/UI/InputField";
import SelectField from "components/UI/SelectField";
import PatternField from "components/UI/PatternField";
import DateInputField from "components/UI/DateInputField";
import FolderLinkField from "./FolderLinkField";

const customInputStyles = {
	"& .MuiInputBase-root": {
		height: 39.91,
	},
	"& .MuiInputBase-input": {
		fontSize: 12,
	},
	"& input::placeholder": {
		color: "#000000",
		opacity: 0.6,
	},
};

const ThirdStep = ({ showFolderLink = false }: { showFolderLink?: boolean }) => {
	const { values } = useFormikContext<{ type: string }>();
	const isJuridica = values.type?.toLowerCase().includes("jurídica");

	return (
		<Grid container spacing={2} justifyContent="center">
			<Grid item xs={12} md={8}>
				<Grid container spacing={2}>
					{!isJuridica && (
						<>
							<Grid item xs={12}>
								<Stack spacing={1}>
									<InputLabel htmlFor="nationality">Nacionalidad</InputLabel>
									<InputField fullWidth sx={customInputStyles} id="nationality" name="nationality" placeholder="Ingrese una Nacionalidad" />
								</Stack>
							</Grid>

							<Grid item xs={12}>
								<Stack spacing={1}>
									<InputLabel htmlFor="document">Documento (DNI)</InputLabel>
									<PatternField
										fullWidth
										mask="_"
										sx={customInputStyles}
										id="document"
										name="document"
										placeholder="Ingrese el número de documento"
										format={"##.###.###"}
									/>
								</Stack>
							</Grid>

							<Grid item xs={12}>
								<Stack spacing={1}>
									<InputLabel htmlFor="birthDate">Fecha de nacimiento</InputLabel>
									<DateInputField name="birthDate" customInputStyles={customInputStyles} />
								</Stack>
							</Grid>

							<Grid item xs={12}>
								<Stack spacing={1}>
									<InputLabel htmlFor="status">Estado Civil</InputLabel>
									<SelectField label="Seleccione el estado civil" data={data.estadoCivil} name="status" style={{ maxHeight: "39.91px" }} />
								</Stack>
							</Grid>
						</>
					)}

					<Grid item xs={12}>
						<Stack spacing={1}>
							<InputLabel htmlFor="cuit">{isJuridica ? "CUIT" : "CUIL/CUIT"}</InputLabel>
							<PatternField
								fullWidth
								mask="_"
								sx={customInputStyles}
								id="cuit"
								name="cuit"
								placeholder={isJuridica ? "Ingrese el CUIT" : "Ingrese el CUIL o CUIT"}
								format={"##-########-#"}
							/>
						</Stack>
					</Grid>

					{!isJuridica && (
						<Grid item xs={12}>
							<Stack spacing={1}>
								<InputLabel htmlFor="activity">Profesión/Oficio</InputLabel>
								<InputField fullWidth sx={customInputStyles} id="activity" name="activity" placeholder="Ingrese una profesión" />
							</Stack>
						</Grid>
					)}

					{isJuridica && (
						<Grid item xs={12}>
							<Stack spacing={1}>
								<InputLabel htmlFor="activity">Actividad / Rubro</InputLabel>
								<InputField fullWidth sx={customInputStyles} id="activity" name="activity" placeholder="Ingrese la actividad o rubro" />
							</Stack>
						</Grid>
					)}

					<Grid item xs={12}>
						<Stack spacing={1}>
							<InputLabel htmlFor="fiscal">Condición Fiscal</InputLabel>
							<SelectField
								label="Seleccione la condición fiscal"
								data={data.condicionFiscal}
								name="fiscal"
								style={{ maxHeight: "39.91px" }}
							/>
						</Stack>
					</Grid>

					<Grid item xs={12}>
						<Stack spacing={1}>
							<InputLabel htmlFor="notes">Observaciones</InputLabel>
							<InputField
								fullWidth
								multiline
								minRows={2}
								maxRows={6}
								id="notes"
								name="notes"
								placeholder="Cónyuge, apoderado, cómo ubicarlo…"
								inputProps={{ maxLength: 2000 }}
							/>
						</Stack>
					</Grid>

					{showFolderLink && (
						<Grid item xs={12}>
							<FolderLinkField />
						</Grid>
					)}
				</Grid>
			</Grid>
		</Grid>
	);
};
export default ThirdStep;
