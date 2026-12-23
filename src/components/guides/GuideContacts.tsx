import React from "react";

// material-ui
import { Typography, Box, Alert, AlertTitle, Stack } from "@mui/material";
import { useTheme } from "@mui/material/styles";

// project imports
import { ArrowRight2, Profile2User } from "iconsax-react";
import GuideShell from "./GuideShell";

// ==============================|| CONTENIDOS DE CONTACTOS ||============================== //

const IntroductionContent = () => {
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>
				El módulo de Contactos te permite organizar y gestionar todas las personas y organizaciones relacionadas con tus casos legales.
			</Typography>
			<Alert severity="info">
				<AlertTitle>Con el módulo de Contactos puedes:</AlertTitle>
				<Typography component="div">
					<ul>
						<li>Crear perfiles detallados para clientes, oponentes, testigos y otros contactos</li>
						<li>Categorizar contactos para facilitar su búsqueda y organización</li>
						<li>Vincular contactos a carpetas específicas y casos</li>
					</ul>
				</Typography>
			</Alert>
		</Stack>
	);
};

const CreationEditingContent = () => {
	const theme = useTheme();
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>Para agregar un nuevo contacto a tu base de datos:</Typography>

			<Box sx={{ bgcolor: theme.palette.background.default, p: 2, borderRadius: "8px", mb: 2 }}>
				<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
					Creación de contacto
				</Typography>
				<Stack spacing={1.5}>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Navega a la sección "Contactos" y haz clic en el botón "Nuevo Contacto"</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Selecciona el tipo de contacto: Persona física o Persona jurídica/Organización</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>
							Solo el nombre (o la razón social) es obligatorio: el resto se puede completar después. En el último paso podés vincularlo a
							una o más carpetas
						</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>
							Al editar un contacto podés tocar directamente la solapa que querés cambiar y guardar desde ahí, sin pasar por todos los pasos
						</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>
							El teléfono se escribe con código de área (011 o 11 da lo mismo). El celular va en sus dos campos y se muestra aparte al ver
							el contacto
						</Typography>
					</Box>
				</Stack>
			</Box>

			<Box sx={{ bgcolor: theme.palette.background.default, p: 2, borderRadius: "8px" }}>
				<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
					Edición de contactos
				</Typography>
				<Stack spacing={1.5}>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Para ver el detalle de un contacto, hacé clic en su nombre en la lista (o en el botón "Ver")</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Localiza el contacto en la lista y haz clic en el ícono de edición</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Modifica los campos necesarios en el formulario de edición</Typography>
					</Box>
				</Stack>
			</Box>
		</Stack>
	);
};

const SearchOrganizationContent = () => {
	const theme = useTheme();
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>El sistema de contactos ofrece potentes herramientas de búsqueda y organización:</Typography>

			<Box sx={{ bgcolor: theme.palette.background.default, p: 2, borderRadius: "8px", mb: 2 }}>
				<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
					Búsqueda avanzada
				</Typography>
				<Stack spacing={1.5}>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Utiliza la barra de búsqueda para encontrar contactos por nombre, email o teléfono</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Filtra contactos por tipo, categoría, carpeta asociada o fecha de creación</Typography>
					</Box>
				</Stack>
			</Box>

			<Box sx={{ bgcolor: theme.palette.background.default, p: 2, borderRadius: "8px" }}>
				<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
					Categorización
				</Typography>
				<Stack spacing={1.5}>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Asigna etiquetas personalizadas a los contactos para organizarlos por área legal, estado, etc.</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Crea grupos de contactos relacionados para casos o proyectos específicos</Typography>
					</Box>
				</Stack>
			</Box>
		</Stack>
	);
};

const LinkingContent = () => {
	const theme = useTheme();
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>
				Para aprovechar al máximo el sistema, vincula tus contactos con las carpetas de casos correspondientes:
			</Typography>

			<Box sx={{ bgcolor: theme.palette.background.default, p: 2, borderRadius: "8px", mb: 2 }}>
				<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
					Vinculación desde la vista de contacto
				</Typography>
				<Stack spacing={1.5}>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Abre el perfil del contacto que deseas vincular</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Navega a la sección "Carpetas asociadas"</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Haz clic en "Vincular a carpeta" y selecciona la carpeta deseada</Typography>
					</Box>
				</Stack>
			</Box>

			<Box sx={{ bgcolor: theme.palette.background.default, p: 2, borderRadius: "8px" }}>
				<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
					Vinculación desde la vista de carpeta
				</Typography>
				<Stack spacing={1.5}>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Abre la carpeta a la que deseas agregar contactos</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Navega a la pestaña "Contactos" dentro de la carpeta</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Haz clic en "Agregar contacto" y selecciona de tu lista de contactos existentes</Typography>
					</Box>
				</Stack>
			</Box>
		</Stack>
	);
};

const ImportExportContent = () => {
	const theme = useTheme();
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>
				El sistema permite importar y exportar contactos para facilitar la migración desde otros sistemas o compartir datos:
			</Typography>

			<Box sx={{ bgcolor: theme.palette.background.default, p: 2, borderRadius: "8px", mb: 2 }}>
				<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
					Exportación de contactos
				</Typography>
				<Stack spacing={1.5}>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>
							Filtrá la lista con el buscador, «Origen» y «Filtros» (tipo, rol, provincia, ciudad, estado civil y más; podés elegir varios
							valores en cada uno), o seleccioná los contactos que quieras
						</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Abrí el menú «Más opciones» (los tres puntos) y elegí «Exportar Excel» (o «Exportar CSV»)</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>
							Se descarga una planilla con lo que ves en la lista, en el orden elegido; si seleccionaste contactos, solo esos
						</Typography>
					</Box>
				</Stack>
			</Box>

			<Box sx={{ bgcolor: theme.palette.background.default, p: 2, borderRadius: "8px" }}>
				<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
					Importación de contactos
				</Typography>
				<Stack spacing={1.5}>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Abrí el menú «Más opciones» (los tres puntos) y elegí «Importar contactos»</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>
							Subí un Excel (.xlsx) o un CSV con un contacto por fila, hasta 2.000 por archivo. Sirve la exportación de otro programa tal
							como sale, incluido el listado de contactos de Lex Doctor (.xls), que se reconoce solo y trae también la fecha de nacimiento y
							las observaciones; también podés descargar la planilla de ejemplo
						</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>Revisá qué columna va a cada dato: el sistema las propone por el título. Solo el nombre es obligatorio</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>
							Después podés separar el listado con el selector «Origen»: cargados a mano, del expediente (partes y letrados que la app trajo
							de tus causas) o importados de un archivo
						</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>
							Antes de importar ves un resumen: cuántos entran, cuáles ya existen (mismo CUIT/CUIL, DNI o nombre) y se omiten, y cuáles no
							entran por el tope de contactos de tu plan
						</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
						<Typography>
							Si el archivo no trae rol entran como «Cliente», y pueden entrar sin domicilio: se completan después desde cada contacto
						</Typography>
					</Box>
				</Stack>
			</Box>
		</Stack>
	);
};

// ==============================|| CONTENIDO PARA LA GUÍA DE CONTACTOS ||============================== //

interface GuideContactsProps {
	open: boolean;
	onClose: () => void;
}

const GuideContacts: React.FC<GuideContactsProps> = ({ open, onClose }) => {
	const steps = [
		{ title: "Gestión de Contactos", content: <IntroductionContent /> },
		{ title: "Creación y Edición de Contactos", content: <CreationEditingContent /> },
		{ title: "Búsqueda y Organización", content: <SearchOrganizationContent /> },
		{ title: "Vinculación con Carpetas y Casos", content: <LinkingContent /> },
		{ title: "Exportación e Importación", content: <ImportExportContent /> },
	];

	return (
		<GuideShell
			open={open}
			onClose={onClose}
			icon={<Profile2User size={18} variant="Bulk" />}
			eyebrow="Guía"
			title="Guía de Contactos"
			subtitle="Aprendé a gestionar clientes, oponentes y testigos"
			steps={steps}
		/>
	);
};

export default GuideContacts;
