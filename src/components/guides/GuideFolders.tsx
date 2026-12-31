import React from "react";

// material-ui
import { Typography, Box, Alert, AlertTitle, Stack, Paper, Grid, styled, alpha } from "@mui/material";
import { useTheme } from "@mui/material/styles";

// project imports
import {
	FolderAdd,
	ArrowRight2,
	Maximize,
	Edit,
	Trash,
	DocumentText,
	Archive,
	Box1,
	Eye,
	Sms,
	Calculator,
	Link21,
	DocumentUpload,
} from "iconsax-react";
import GuideShell from "./GuideShell";

// ==============================|| GUÍA CARPETAS - ESTILOS ||============================== //

const StyledPaper = styled(Paper)(({ theme }) => ({
	margin: "16px 0",
	overflow: "hidden",
	borderRadius: "12px",
	boxShadow: "0 4px 20px rgba(0,0,0,0.1)",
}));

// ==============================|| GUÍA CARPETAS - COMPONENTES DE CONTENIDO ||============================== //

const IntroductionContent = () => {
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>
				Esta guía te mostrará cómo utilizar el sistema de gestión de carpetas para administrar eficientemente los expedientes legales,
				realizar seguimiento de casos y organizar toda la información relacionada con tus asuntos jurídicos.
			</Typography>
			<Alert severity="info">
				<AlertTitle>Aprenderás a:</AlertTitle>
				<Typography component="div">
					<ul>
						<li>Crear y gestionar carpetas judiciales</li>
						<li>Importar carpetas automáticamente desde el Poder Judicial</li>
						<li>Vincular carpetas existentes con el Poder Judicial para sincronización automática</li>
						<li>Organizar documentos y cálculos asociados a cada carpeta</li>
						<li>Manejar el estado y seguimiento de tus expedientes</li>
						<li>Archivar carpetas finalizadas y mantener tu sistema organizado</li>
					</ul>
				</Typography>
			</Alert>
		</Stack>
	);
};

const CreationContent = () => {
	const theme = useTheme();
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>Para crear una nueva carpeta en el sistema, sigue estos pasos:</Typography>
			<Paper variant="outlined" sx={{ p: 2, bgcolor: alpha(theme.palette.primary.lighter, 0.2) }}>
				<Stack spacing={2}>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={20} style={{ marginRight: "8px", color: theme.palette.primary.main }} />
						<Typography>Haz clic en el botón "Agregar Carpeta" en la parte superior derecha de la tabla</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={20} style={{ marginRight: "8px", color: theme.palette.primary.main }} />
						<Typography>Completa el formulario con los datos básicos de la carpeta</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={20} style={{ marginRight: "8px", color: theme.palette.primary.main }} />
						<Typography>Haz clic en "Guardar" para crear la nueva carpeta en el sistema</Typography>
					</Box>
				</Stack>
			</Paper>
			<Typography paragraph>
				Para crear una carpeta manual solo hace falta la carátula. La parte, el estado y la materia son opcionales: si los dejás vacíos, la
				carpeta se guarda con estado «Nueva» y parte y materia «Sin definir», y los podés completar después desde la carpeta.
			</Typography>
		</Stack>
	);
};

const ImportContent = () => {
	const theme = useTheme();
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>
				Ahora puedes importar carpetas directamente desde el Poder Judicial de la Nación de forma automática:
			</Typography>
			<Paper variant="outlined" sx={{ p: 2, bgcolor: alpha(theme.palette.info.lighter, 0.2) }}>
				<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
					Proceso de Importación:
				</Typography>
				<Stack spacing={2}>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={20} style={{ marginRight: "8px", color: theme.palette.info.main }} />
						<Typography>Haz clic en el botón "Agregar Carpeta" en la parte superior derecha de la tabla</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={20} style={{ marginRight: "8px", color: theme.palette.info.main }} />
						<Typography>En el formulario, selecciona la pestaña "Importar Automáticamente"</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={20} style={{ marginRight: "8px", color: theme.palette.info.main }} />
						<Typography>Selecciona la jurisdicción del Poder Judicial (ej. Civil, Laboral, Seguridad Social)</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={20} style={{ marginRight: "8px", color: theme.palette.info.main }} />
						<Typography>Ingresa el número de expediente y el año</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={20} style={{ marginRight: "8px", color: theme.palette.info.main }} />
						<Typography>Haz clic en "Siguiente" y luego "Guardar" para importar la carpeta</Typography>
					</Box>
				</Stack>
			</Paper>

			<Alert severity="warning" sx={{ mt: 2 }}>
				<AlertTitle>Carpetas Pendientes de Verificación</AlertTitle>
				<Typography paragraph>
					Las carpetas importadas automáticamente aparecerán con estado <strong>"Pendiente de verificación"</strong> hasta que la
					información sea validada por el sistema. Esto se indica visualmente en la tabla de carpetas.
				</Typography>
				<Typography>
					Una vez que los datos hayan sido verificados y procesados, se actualizarán automáticamente con la información completa del
					expediente.
				</Typography>
			</Alert>

			<Typography variant="subtitle1" fontWeight="bold" gutterBottom sx={{ mt: 3 }}>
				Jurisdicciones disponibles para importación automática:
			</Typography>
			<Stack spacing={1} sx={{ mb: 2 }}>
				<Typography>• Cámara Nacional de Apelaciones en lo Civil</Typography>
				<Typography>• Cámara Federal de la Seguridad Social</Typography>
				<Typography>• Cámara Nacional de Apelaciones del Trabajo</Typography>
			</Stack>

			<Typography paragraph>
				La importación automática te permite ahorrar tiempo en la carga de datos y reducir errores de transcripción, facilitando la gestión
				de múltiples expedientes.
			</Typography>
		</Stack>
	);
};

const LinkingContent = () => {
	const theme = useTheme();
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>
				Si ya tienes carpetas creadas en el sistema, puedes vincularlas con el Poder Judicial de la Nación para sincronizar movimientos
				automáticamente:
			</Typography>

			<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
				🔗 Proceso de vinculación:
			</Typography>

			<Paper variant="outlined" sx={{ p: 2, bgcolor: alpha(theme.palette.info.lighter, 0.2), mb: 3 }}>
				<Stack spacing={2}>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={20} style={{ marginRight: "8px", color: theme.palette.info.main }} />
						<Typography>Abre la carpeta que deseas vincular</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={20} style={{ marginRight: "8px", color: theme.palette.info.main }} />
						<Typography>En la vista detallada, busca el botón "Vincular con Poder Judicial"</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={20} style={{ marginRight: "8px", color: theme.palette.info.main }} />
						<Typography>Se abrirá un modal con las opciones disponibles</Typography>
					</Box>
				</Stack>
			</Paper>

			<StyledPaper>
				<Box sx={{ p: 2, bgcolor: alpha(theme.palette.primary.lighter, 0.2), borderBottom: `1px solid ${theme.palette.divider}` }}>
					<Typography variant="subtitle1" fontWeight="bold">
						Primera pantalla - Selección del Poder Judicial
					</Typography>
				</Box>
				<Box sx={{ p: 2 }}>
					<Typography variant="body2" gutterBottom>
						Verás las siguientes opciones:
					</Typography>
					<Stack spacing={1.5} sx={{ mt: 1 }}>
						<Box display="flex" alignItems="flex-start">
							<Typography fontWeight="bold" sx={{ minWidth: "24px" }}>
								⚖️
							</Typography>
							<Box>
								<Typography fontWeight="bold">Poder Judicial de la Nación</Typography>
								<Typography variant="body2">Vincule carpetas del fuero federal</Typography>
							</Box>
						</Box>
						<Box display="flex" alignItems="flex-start">
							<Typography fontWeight="bold" sx={{ minWidth: "24px" }}>
								🏛️
							</Typography>
							<Box>
								<Typography fontWeight="bold">Poder Judicial de Buenos Aires</Typography>
								<Typography variant="body2">[Próximamente] - Vincule carpetas del fuero provincial</Typography>
							</Box>
						</Box>
					</Stack>
				</Box>
			</StyledPaper>

			<StyledPaper>
				<Box sx={{ p: 2, bgcolor: alpha(theme.palette.warning.lighter, 0.2), borderBottom: `1px solid ${theme.palette.divider}` }}>
					<Typography variant="subtitle1" fontWeight="bold">
						Segunda pantalla - Formulario de vinculación
					</Typography>
				</Box>
				<Box sx={{ p: 2 }}>
					<Typography variant="body2" gutterBottom>
						Al seleccionar "Poder Judicial de la Nación", deberás completar:
					</Typography>
					<Stack spacing={1.5} sx={{ mt: 1 }}>
						<Box display="flex" alignItems="center">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.warning.main }} />
							<Typography>
								<strong>Jurisdicción:</strong> Tribunal específico del PJN (ej. "Cámara Civil")
							</Typography>
						</Box>
						<Box display="flex" alignItems="center">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.warning.main }} />
							<Typography>
								<strong>Número de Expediente:</strong> Identificador numérico del caso (ej. "12345")
							</Typography>
						</Box>
						<Box display="flex" alignItems="center">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.warning.main }} />
							<Typography>
								<strong>Año del Expediente:</strong> Año de inicio del expediente (ej. "2024")
							</Typography>
						</Box>
						<Box display="flex" alignItems="center">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.warning.main }} />
							<Typography>
								<strong>Sobrescribir datos:</strong> Actualiza información local con la del PJN (activado por defecto)
							</Typography>
						</Box>
					</Stack>
				</Box>
			</StyledPaper>

			<Typography variant="subtitle1" fontWeight="bold" gutterBottom sx={{ mt: 3 }}>
				📊 Estados visuales post-vinculación:
			</Typography>

			<Grid container spacing={2}>
				<Grid item xs={12} md={4}>
					<Paper sx={{ p: 2, height: "100%", bgcolor: alpha(theme.palette.warning.lighter, 0.1) }}>
						<Box display="flex" alignItems="center" mb={1}>
							<Typography sx={{ fontSize: "20px", mr: 1 }}>🟡</Typography>
							<Typography variant="subtitle2" fontWeight="bold">
								Pendiente de verificación
							</Typography>
						</Box>
						<Typography variant="body2">
							El sistema está validando la información con el Poder Judicial. Puedes hacer clic en el botón 🔄 para verificar el estado.
						</Typography>
					</Paper>
				</Grid>
				<Grid item xs={12} md={4}>
					<Paper sx={{ p: 2, height: "100%", bgcolor: alpha(theme.palette.success.lighter, 0.1) }}>
						<Box display="flex" alignItems="center" mb={1}>
							<Typography sx={{ fontSize: "20px", mr: 1 }}>✅</Typography>
							<Typography variant="subtitle2" fontWeight="bold">
								Verificación exitosa
							</Typography>
						</Box>
						<Typography variant="body2">
							El expediente fue encontrado y validado exitosamente. La sincronización automática está activa.
						</Typography>
					</Paper>
				</Grid>
				<Grid item xs={12} md={4}>
					<Paper sx={{ p: 2, height: "100%", bgcolor: alpha(theme.palette.error.lighter, 0.1) }}>
						<Box display="flex" alignItems="center" mb={1}>
							<Typography sx={{ fontSize: "20px", mr: 1 }}>❌</Typography>
							<Typography variant="subtitle2" fontWeight="bold">
								Verificación fallida
							</Typography>
						</Box>
						<Typography variant="body2">Los datos no coinciden con ningún expediente. Verifica el número y año del expediente.</Typography>
					</Paper>
				</Grid>
			</Grid>

			<Alert severity="success" sx={{ mt: 3 }}>
				<AlertTitle>🎯 Beneficios de la vinculación</AlertTitle>
				<Stack spacing={1}>
					<Typography>
						✅ <strong>Actualizaciones automáticas:</strong> No necesitas revisar manualmente el expediente
					</Typography>
					<Typography>
						✅ <strong>Validación oficial:</strong> Confirma que el expediente existe en el sistema judicial
					</Typography>
					<Typography>
						✅ <strong>Historial completo:</strong> Todos los movimientos procesales en un solo lugar
					</Typography>
					<Typography>
						✅ <strong>Notificaciones:</strong> Alertas de movimientos importantes (si está habilitado)
					</Typography>
					<Typography>
						✅ <strong>Documentos sincronizados:</strong> Acceso a documentos públicos del expediente
					</Typography>
				</Stack>
			</Alert>

			<Alert severity="info" sx={{ mt: 2 }}>
				<AlertTitle>⚠️ Notas importantes</AlertTitle>
				<Stack spacing={0.5}>
					<Typography variant="body2">• Solo disponible para el Poder Judicial de la Nación actualmente</Typography>
					<Typography variant="body2">• Los indicadores visuales solo se muestran si la carpeta está vinculada</Typography>
					<Typography variant="body2">• La verificación inicial puede tomar algunos segundos</Typography>
					<Typography variant="body2">• Los movimientos sincronizados son de solo lectura para mantener la integridad</Typography>
				</Stack>
			</Alert>
		</Stack>
	);
};

const FormFieldsContent = () => {
	const theme = useTheme();
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>El formulario para crear o editar una carpeta contiene los siguientes campos:</Typography>
			<StyledPaper>
				<Box sx={{ p: 2, bgcolor: alpha(theme.palette.primary.lighter, 0.2), borderBottom: `1px solid ${theme.palette.divider}` }}>
					<Typography variant="subtitle1" fontWeight="bold">
						Datos Básicos
					</Typography>
				</Box>
				<Box sx={{ p: 2 }}>
					<Stack spacing={1.5}>
						<Box display="flex" alignItems="center">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
							<Typography>
								<strong>Carátula:</strong> Nombre identificativo del expediente (ej. "Pérez c/ González s/ Daños")
							</Typography>
						</Box>
						<Box display="flex" alignItems="center">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
							<Typography>
								<strong>Parte:</strong> Rol que representa (Actora, Demandada, Tercero, etc.)
							</Typography>
						</Box>
						<Box display="flex" alignItems="center">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main }} />
							<Typography>
								<strong>Descripción:</strong> Resumen o notas sobre la carpeta
							</Typography>
						</Box>
					</Stack>
				</Box>
			</StyledPaper>

			<StyledPaper>
				<Box sx={{ p: 2, bgcolor: alpha(theme.palette.warning.lighter, 0.2), borderBottom: `1px solid ${theme.palette.divider}` }}>
					<Typography variant="subtitle1" fontWeight="bold">
						Información Jurisdiccional
					</Typography>
				</Box>
				<Box sx={{ p: 2 }}>
					<Stack spacing={1.5}>
						<Box display="flex" alignItems="center">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.warning.main }} />
							<Typography>
								<strong>Jurisdicción:</strong> Ámbito territorial (ej. CABA, Provincia de Buenos Aires)
							</Typography>
						</Box>
						<Box display="flex" alignItems="center">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.warning.main }} />
							<Typography>
								<strong>Fuero:</strong> Especialidad del tribunal (Civil, Laboral, Comercial, etc.)
							</Typography>
						</Box>
						<Box display="flex" alignItems="center">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.warning.main }} />
							<Typography>
								<strong>Materia:</strong> Tipo de proceso (Daños y Perjuicios, Despido, etc.)
							</Typography>
						</Box>
					</Stack>
				</Box>
			</StyledPaper>

			<StyledPaper>
				<Box sx={{ p: 2, bgcolor: alpha(theme.palette.success.lighter, 0.2), borderBottom: `1px solid ${theme.palette.divider}` }}>
					<Typography variant="subtitle1" fontWeight="bold">
						Estado y Fechas
					</Typography>
				</Box>
				<Box sx={{ p: 2 }}>
					<Stack spacing={1.5}>
						<Box display="flex" alignItems="center">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.success.main }} />
							<Typography>
								<strong>Fecha de Inicio:</strong> Cuándo comenzó la carpeta
							</Typography>
						</Box>
						<Box display="flex" alignItems="center">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.success.main }} />
							<Typography>
								<strong>Fecha Final:</strong> Estimación de finalización o fecha de cierre
							</Typography>
						</Box>
						<Box display="flex" alignItems="center">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.success.main }} />
							<Typography>
								<strong>Estado:</strong> Situación actual (Nueva, En Progreso, Cerrada, Pendiente)
							</Typography>
						</Box>
					</Stack>
				</Box>
			</StyledPaper>
		</Stack>
	);
};

const ManagementContent = () => {
	const theme = useTheme();
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>
				Una vez creadas las carpetas, puedes gestionar tus expedientes de manera eficiente utilizando las siguientes funciones:
			</Typography>

			<Grid container spacing={2}>
				<Grid item xs={12} md={6}>
					<Paper sx={{ p: 2, height: "100%", bgcolor: alpha(theme.palette.primary.lighter, 0.1) }}>
						<Box display="flex" alignItems="flex-start" mb={1}>
							<Eye size={24} style={{ color: theme.palette.primary.main, marginRight: "8px", marginTop: "2px" }} />
							<Typography variant="subtitle1" fontWeight="bold">
								Ver Carpeta
							</Typography>
						</Box>
						<Typography variant="body2">
							Haz clic en el icono de ojo para desplegar una vista previa con toda la información detallada de la carpeta directamente en la
							tabla.
						</Typography>
					</Paper>
				</Grid>
				<Grid item xs={12} md={6}>
					<Paper sx={{ p: 2, height: "100%", bgcolor: alpha(theme.palette.primary.lighter, 0.1) }}>
						<Box display="flex" alignItems="flex-start" mb={1}>
							<Edit size={24} style={{ color: theme.palette.primary.main, marginRight: "8px", marginTop: "2px" }} />
							<Typography variant="subtitle1" fontWeight="bold">
								Editar Carpeta
							</Typography>
						</Box>
						<Typography variant="body2">
							Utiliza el botón de edición para modificar cualquier dato de la carpeta, actualizar su estado o añadir nueva información.
						</Typography>
					</Paper>
				</Grid>
				<Grid item xs={12} md={6}>
					<Paper sx={{ p: 2, height: "100%", bgcolor: alpha(theme.palette.primary.lighter, 0.1) }}>
						<Box display="flex" alignItems="flex-start" mb={1}>
							<Trash size={24} style={{ color: theme.palette.primary.main, marginRight: "8px", marginTop: "2px" }} />
							<Typography variant="subtitle1" fontWeight="bold">
								Eliminar Carpeta
							</Typography>
						</Box>
						<Typography variant="body2">
							Permite eliminar carpetas del sistema. Esta acción requiere confirmación y es irreversible, por lo que se recomienda archivar
							en lugar de eliminar.
						</Typography>
					</Paper>
				</Grid>
				<Grid item xs={12} md={6}>
					<Paper sx={{ p: 2, height: "100%", bgcolor: alpha(theme.palette.primary.lighter, 0.1) }}>
						<Box display="flex" alignItems="flex-start" mb={1}>
							<Maximize size={24} style={{ color: theme.palette.primary.main, marginRight: "8px", marginTop: "2px" }} />
							<Typography variant="subtitle1" fontWeight="bold">
								Abrir Carpeta
							</Typography>
						</Box>
						<Typography variant="body2">
							Abre la vista detallada de la carpeta donde podrás gestionar documentos, cálculos y toda la información relacionada con el
							expediente.
						</Typography>
					</Paper>
				</Grid>
			</Grid>

			<Typography variant="subtitle1" fontWeight="bold" sx={{ mt: 3, mb: 2 }}>
				Acciones Adicionales:
			</Typography>

			<Box sx={{ bgcolor: alpha(theme.palette.info.lighter, 0.1), p: 2, borderRadius: "8px" }}>
				<Stack spacing={1.5}>
					<Box display="flex" alignItems="center">
						<Archive size={20} style={{ marginRight: "8px", color: theme.palette.info.main }} />
						<Typography>
							<strong>Archivar Carpetas:</strong> Selecciona una o varias carpetas y haz clic en "Archivar" para moverlas al archivo
						</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<Box1 size={20} style={{ marginRight: "8px", color: theme.palette.info.main }} />
						<Typography>
							<strong>Ver Archivados:</strong> Accede a las carpetas archivadas y recupera aquellas que necesites
						</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<DocumentText size={20} style={{ marginRight: "8px", color: theme.palette.info.main }} />
						<Typography>
							<strong>Exportar:</strong> Descarga la lista de carpetas en Excel, CSV o PDF, con los filtros y las columnas visibles
						</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<DocumentText size={20} style={{ marginRight: "8px", color: theme.palette.info.main }} />
						<Typography>
							<strong>Cuenta PJN:</strong> Si sincronizás más de una cuenta del PJN, la columna «Cuenta PJN» muestra de qué abogado es cada
							causa y en Filtros podés ver solo las de una cuenta. El nombre sale del abogado titular y la etiqueta que le pusiste a la
							cuenta en Integraciones → PJN. Una causa que está en dos cuentas es una sola carpeta y aparece con las dos. La opción «Sin
							cuenta vinculada» reúne las causas del PJN que no vinieron de ninguna cuenta, por ejemplo las cargadas por número de
							expediente
						</Typography>
					</Box>
				</Stack>
			</Box>
		</Stack>
	);
};

const DetailedViewContent = () => {
	const theme = useTheme();
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>
				Al abrir una carpeta (haciendo clic en el icono de maximizar), accederás a la vista detallada que te permite gestionar todos los
				aspectos relacionados con el expediente:
			</Typography>

			<StyledPaper>
				<Box sx={{ p: 2, bgcolor: alpha(theme.palette.primary.lighter, 0.2), borderBottom: `1px solid ${theme.palette.divider}` }}>
					<Typography variant="subtitle1" fontWeight="bold">
						Secciones Principales
					</Typography>
				</Box>
				<Box sx={{ p: 2 }}>
					<Stack spacing={2}>
						<Box display="flex" alignItems="flex-start">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main, marginTop: "3px" }} />
							<Box>
								<Typography fontWeight="bold">Información General</Typography>
								<Typography variant="body2">
									Muestra todos los datos básicos de la carpeta con opción de edición rápida. Aquí puedes actualizar el estado, fechas y
									detalles generales.
								</Typography>
							</Box>
						</Box>
						<Box display="flex" alignItems="flex-start">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main, marginTop: "3px" }} />
							<Box>
								<Typography fontWeight="bold">Documentos Asociados</Typography>
								<Typography variant="body2">
									Permite subir, visualizar y gestionar todos los documentos relacionados con la carpeta, manteniendo un expediente digital
									completo y organizado.
								</Typography>
							</Box>
						</Box>
						<Box display="flex" alignItems="flex-start">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main, marginTop: "3px" }} />
							<Box>
								<Typography fontWeight="bold">Cálculos Vinculados</Typography>
								<Typography variant="body2">
									Muestra todos los cálculos (laborales, intereses, previsionales, etc.) que has asociado a esta carpeta. Hacé clic en una
									fila para abrir el cálculo en su calculadora, o usá sus acciones para descargar el PDF, editarlo y recalcularlo o
									eliminarlo. «Ver todos en Mis cálculos» te lleva al listado completo.
								</Typography>
							</Box>
						</Box>
						<Box display="flex" alignItems="flex-start">
							<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main, marginTop: "3px" }} />
							<Box>
								<Typography fontWeight="bold">Notas y Comentarios</Typography>
								<Typography variant="body2">
									Espacio para añadir notas, recordatorios o comentarios relacionados con la carpeta, facilitando el seguimiento y la
									colaboración.
								</Typography>
							</Box>
						</Box>
					</Stack>
				</Box>
			</StyledPaper>

			<Alert severity="info" sx={{ mt: 3 }}>
				<AlertTitle>Vinculación de Cálculos</AlertTitle>
				<Typography paragraph>
					Puedes vincular cualquier cálculo realizado en el sistema (laboral, intereses, etc.) a una carpeta específica para mantener toda
					la información relacionada organizada.
				</Typography>
				<Stack direction="row" spacing={1} alignItems="center">
					<Calculator size={20} />
					<Typography>Para vincular un cálculo, selecciona la opción "Vincular a Carpeta" al guardar el cálculo</Typography>
				</Stack>
			</Alert>
		</Stack>
	);
};

// Lista de puntos con título y explicación, como el resto de la guía.
const Punto = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => {
	const theme = useTheme();
	return (
		<Box display="flex" alignItems="flex-start">
			<ArrowRight2 size={18} style={{ minWidth: "24px", color: theme.palette.primary.main, marginTop: "3px" }} />
			<Box>
				<Typography fontWeight="bold">{titulo}</Typography>
				<Typography variant="body2">{children}</Typography>
			</Box>
		</Box>
	);
};

const Bloque = ({ titulo, children }: { titulo: string; children: React.ReactNode }) => {
	const theme = useTheme();
	return (
		<StyledPaper>
			<Box sx={{ p: 2, bgcolor: alpha(theme.palette.primary.lighter, 0.2), borderBottom: `1px solid ${theme.palette.divider}` }}>
				<Typography variant="subtitle1" fontWeight="bold">
					{titulo}
				</Typography>
			</Box>
			<Box sx={{ p: 2 }}>
				<Stack spacing={2}>{children}</Stack>
			</Box>
		</StyledPaper>
	);
};

const EtapaPreviaContent = () => (
	<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
		<Typography paragraph>
			En <strong>Información General → Etapa previa</strong> registrás lo que pasó antes del juicio: una mediación o un trámite
			administrativo. Por ahora el trámite administrativo disponible es el de <strong>ANSES</strong>.
		</Typography>

		<Bloque titulo="ANSES carga manual">
			<Punto titulo="En cualquier plan">
				Cargás el expediente o el beneficio con sus datos (número, tipo de trámite, estado, fechas) y le adjuntás documentos. Los documentos
				cuentan contra el almacenamiento de tu plan.
			</Punto>
			<Punto titulo="Datos del caso">
				Tipo de proceso, ley aplicable, referente, DNI y CUIL del cliente, en el mismo recuadro. La ley y el tipo de proceso se eligen de
				una lista o se escriben. Sirven en cualquier carpeta, manual o del portal judicial.
			</Punto>
			<Punto titulo="Todo al crear la carpeta">
				«Nueva carpeta» → «Carga manual» termina con el paso «Etapa previa», con las mismas opciones que esta sección: mediación,
				seguimiento de Mi ANSES (con el Pack Previsional) y ANSES carga manual. Cada una abre sus campos, y en un equipo también se elige el
				responsable. Si no se elige, queda quien la crea; con una regla de reparto para las causas nuevas (Equipos), va al responsable de
				esa regla. Todo es opcional y queda en esta misma sección.
			</Punto>
			<Punto titulo="Filtrar por esos datos">
				Si trabajás causas previsionales, en Mis Carpetas → Filtros tenés «Tipo de proceso», «Ley aplicable» y «Referente». Podés elegir
				varios valores en cada uno.
			</Punto>
			<Punto titulo="Al unir la carpeta administrativa con la judicial">
				La judicial toma los datos del caso que no tenía. Con el CUIL o el DNI cargados, el sistema también sugiere qué carpetas unir.
			</Punto>
		</Bloque>

		<Bloque titulo="Seguimiento automático de Mi ANSES (Pack Previsional)">
			<Punto titulo="Vinculá la clave del cliente">
				Con el CUIL y la Clave de la Seguridad Social del cliente, una por carpeta. La primera lectura llega a los pocos minutos; después se
				revisa sola una vez por semana, y podés pedir una lectura completa cuando la necesites. Cada CUIL va en una sola carpeta: si ya lo
				vinculaste en otra, el alta te avisa cuál es antes de crear la carpeta nueva.
			</Punto>
			<Punto titulo="Qué trae">
				Los expedientes administrativos con sus archivos, los beneficios, la historia laboral y los recibos de haberes. El resumen se ve en
				Etapa previa y el detalle en la solapa de expedientes relacionados.
			</Punto>
			<Punto titulo="Reajuste y retroactivo en los recibos">
				Cuando ANSES empieza a pagar el haber reajustado por una sentencia, o paga un retroactivo de sentencia, el recibo de ese mes queda
				marcado. Lo detectamos por el concepto que ANSES pone en el recibo. También marcamos el mes en que la PBU, la PC o la PAP cambian
				distinto que la movilidad general, que es como se ve un reajuste que no cambia el nombre del concepto. En ese caso la etiqueta del
				recibo dice qué componente cambió y si subió o bajó.
			</Punto>
			<Punto titulo="Avisos por correo">
				Te avisamos cuando hay novedades en un expediente, cuando ANSES rechaza la clave y cuando el titular tiene que validar sus datos de
				contacto en Mi ANSES.
			</Punto>
			<Punto titulo="Quién puede cambiar la clave">
				En una cuenta de equipo, solo el titular y los administradores actualizan la clave o la desvinculan. Al desvincular elegís conservar
				lo leído (pasa a contar contra el almacenamiento del plan) o borrarlo.
			</Punto>
			<Punto titulo="Lugares del Pack Previsional">
				Cada cliente que vinculás ocupa un lugar del pack al menos 30 días desde que lo vinculaste, aunque lo desvincules antes. Pasado ese
				plazo, el lugar se libera solo. Volver a vincular al mismo cliente dentro de esos días no ocupa otro lugar.
			</Punto>
		</Bloque>

		<Bloque titulo="Todas las carpetas juntas: Etapa administrativa">
			<Punto titulo="Dónde está">
				En el menú, Carpetas → Etapa administrativa. Lista todas las carpetas que tienen un trámite ante ANSES, con seguimiento automático o
				cargado a mano. En un equipo ves las carpetas del equipo, según lo que te corresponda ver.
			</Punto>
			<Punto titulo="Qué muestra">
				Por cada carpeta: el organismo, cuántos expedientes están en curso o cerraron favorable o desfavorable, los números de beneficio y
				la fecha del último movimiento. Si en los recibos apareció el haber reajustado o un pago de retroactivo de sentencia, lo dice debajo
				de los expedientes, con el mes. El nombre de la carpeta la abre directo en Etapa previa.
			</Punto>
			<Punto titulo="La señal sobre el ícono del organismo">
				Tilde verde: el seguimiento automático está al día. Cruz roja: hay que hacer algo (actualizar la clave, o que el titular valide sus
				datos). Alerta ámbar: está en pausa o la última lectura no se completó y se reintenta sola. Reloj: espera la primera lectura. Sin
				señal: el trámite se carga a mano. Pasando el mouse por el ícono se lee qué pasa y qué hacer.
			</Punto>
			<Punto titulo="Buscar, filtrar, ordenar y exportar">
				Buscás por el nombre de la carpeta. «Filtros» abre el panel: resultado de los expedientes, tipo de seguimiento, último movimiento
				(7, 30 o 90 días), recibos (con haber reajustado o con pago de retroactivo) y las etiquetas que tu estudio le puso a cada carpeta;
				podés tildar más de una. «Ordenar por» elige el criterio y la flecha de al lado cambia la dirección; también se ordena desde los
				títulos de las columnas. Lo que queda en pantalla se descarga en PDF o en Excel.
			</Punto>
			<Punto titulo="Agregar un trámite desde la lista">
				«Agregar trámite» te pide cómo lo vas a seguir (carga manual o seguimiento de Mi ANSES) y en qué carpeta. Si elegís una que ya
				existe, se abre en Etapa previa con el formulario listo; si elegís una nueva, se abre el alta de carpeta, que termina en ese mismo
				paso. Un trámite siempre queda en una carpeta.
			</Punto>
		</Bloque>
	</Stack>
);

const SeguimientoContent = () => (
	<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
		<Typography paragraph>
			La solapa <strong>Seguimiento</strong> de cada carpeta reúne en una sola lista, ordenada por fecha y hora, todo lo que pasa con el
			expediente: lo que anota tu estudio y lo que llega del juzgado. Es el lugar para llevar el día a día de la causa.
		</Typography>

		<Bloque titulo="Qué muestra">
			<Punto titulo="Anotaciones del estudio">
				Lo que cargás vos o tu equipo: «llamé al cliente», «subí el escrito», «a despacho». Quedan con el nombre de quien anotó.
			</Punto>
			<Punto titulo="Movimientos del expediente">
				Entran solos desde el portal judicial, sin cargarlos a mano. Si el movimiento tiene documento, se abre desde la misma fila.
			</Punto>
			<Punto titulo="Cédulas y notificaciones">También entran solas, con su vencimiento cuando lo tienen.</Punto>
			<Punto titulo="Eventos y vencimientos">Los que cargaste en el calendario de la carpeta.</Punto>
		</Bloque>

		<Bloque titulo="Cómo anotar">
			<Punto titulo="Escribí y apretá Enter">
				El campo está arriba de la lista. Enter guarda la anotación; Shift + Enter agrega un renglón.
			</Punto>
			<Punto titulo="Elegí la categoría">
				Si tu estudio definió categorías para las anotaciones, aparecen como botones con una letra al lado del campo. La anotación toma el
				color de su categoría.
			</Punto>
			<Punto titulo="Cambiá la fecha si hace falta">
				Viene con la fecha y hora del momento. Podés cambiarla para anotar algo de otro día o dejar un pendiente a futuro.
			</Punto>
			<Punto titulo="Adjuntá archivos">
				Con el clip sumás un PDF o una foto a la anotación (DNI, CBU, una resolución), hasta 10 MB cada uno. Todos los archivos de la
				carpeta se ven juntos en Recursos → Documentación.
			</Punto>
			<Punto titulo="Agregale un vencimiento">
				El botón «Vence» calcula el plazo en días hábiles o corridos, o te deja elegir la fecha, y lo lleva a la agenda. También podés
				agregarlo después desde el ícono de calendario de cualquier fila. Si tildás «Con plazo de gracia», suma las primeras horas del día
				hábil siguiente (las dos primeras en la justicia nacional) y la agenda muestra ese día y esa franja: sirve para saber hasta cuándo
				puede presentar la otra parte.
			</Punto>
			<Punto titulo="Corregí después">
				Con un clic en la letra de la anotación le cambiás la categoría (por ejemplo, un pendiente que ya se cumplió). Desde el menú de la
				fila la modificás o la eliminás.
			</Punto>
		</Bloque>

		<Bloque titulo="Anotaciones fijadas">
			<Punto titulo="Para qué sirven">
				Una anotación fijada queda siempre arriba de la lista, sin importar su fecha. Sirve para los datos que se consultan seguido: el CBU
				del cliente, un teléfono, una indicación para todo el equipo.
			</Punto>
			<Punto titulo="Cómo fijar">
				Al escribir la anotación, con el botón del señalador que está al lado del clip. En una anotación ya cargada, desde el menú de la
				fila: «Fijar arriba» o «Quitar de fijadas».
			</Punto>
			<Punto titulo="Cómo verlas juntas">
				Cuando hay alguna fijada aparece el filtro «Fijadas» junto a los demás; muestra solo esas anotaciones.
			</Punto>
			<Punto titulo="Quién las ve y quién las quita">
				Por defecto una fijada la ve todo el que accede a la carpeta, la fija cualquiera que pueda editarla y la quitan el titular y los
				administradores. Cada estudio puede cambiarlo; se explica en «Etiquetas y Categorías de Anotaciones».
			</Punto>
		</Bloque>

		<Bloque titulo="Situación del expediente (PJN)">
			<Punto titulo="Qué muestra">
				La situación que informa el portal (a despacho, en letra, etc.), aunque no haya un movimiento nuevo. Así no hace falta anotarla a
				mano en cada carpeta.
			</Punto>
			<Punto titulo="Dos opciones, apagadas por defecto">
				«Mostrar la situación del expediente arriba»: un aviso con la situación actual y desde cuándo. «Mostrar los cambios de situación en
				la lista»: cada pase a despacho o a letra como una fila, junto a los movimientos; los pases a despacho se destacan en ámbar.
			</Punto>
			<Punto titulo="Dónde se eligen">
				En Mis Carpetas, menú de más opciones → «Etiquetas y categorías», en «Situación del expediente en Seguimiento». Sin equipo, las
				elegís vos para todas tus carpetas.
			</Punto>
			<Punto titulo="En un equipo: regla del equipo o de cada integrante">
				Por defecto es una regla del equipo: el titular o un administrador elige las opciones y todos las ven igual en todas las carpetas.
				Si prefieren que cada uno decida, eligen «Cada integrante elige» y cada persona las marca en «Tus preferencias», también un lector.
			</Punto>
		</Bloque>

		<Bloque titulo="Cómo encontrar y sacar la información">
			<Punto titulo="Filtros">
				Mostrá solo anotaciones, movimientos, cédulas o eventos, solo las anotaciones de una categoría o solo las fijadas.
			</Punto>
			<Punto titulo="Buscador y orden">
				Buscá por cualquier palabra. Con la flecha elegís si querés lo más nuevo arriba o lo más viejo arriba.
			</Punto>
			<Punto titulo="Imprimir y exportar">Genera un PDF o una planilla con lo que estés viendo, respetando los filtros.</Punto>
		</Bloque>

		<Alert severity="info">
			<AlertTitle>Seguimiento e Historial no son lo mismo</AlertTitle>
			<Typography>
				Seguimiento es el día a día del expediente. El <strong>Historial</strong>, la última solapa, es el registro de lo que se hizo dentro
				del sistema: quién creó, modificó o eliminó cada cosa, y quién fijó o quitó una anotación fijada.
			</Typography>
		</Alert>

		<Alert severity="warning">
			<AlertTitle>Movimientos según tu plan</AlertTitle>
			<Typography>
				En el plan gratuito se muestran los últimos 5 movimientos del portal judicial, igual que en Actividad. Las anotaciones del estudio
				no tienen límite.
			</Typography>
		</Alert>
	</Stack>
);

const UnificarContent = () => (
	<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
		<Typography paragraph>
			Si llevaste una etapa previa en una carpeta manual (por ejemplo, el reclamo administrativo) y después entró el expediente judicial,
			podés unir las dos carpetas y quedarte con una sola que conserva todo.
		</Typography>
		<Bloque titulo="Cómo unificar">
			<Punto titulo="Desde cualquiera de las dos carpetas">
				Abrí la carpeta del expediente o la manual, tocá «Más acciones» (los tres puntos, al final de la fila de botones) y elegí la opción
				de unir. Desde la carpeta vinculada elegís la manual que se le une; desde la manual, la vinculada a la que se une. En los dos casos
				queda la carpeta vinculada.
			</Punto>
			<Punto titulo="Reglas del equipo distintas">
				Si las dos carpetas tienen responsables distintos, otra regla de avisos u otra nota de expediente importante, el sistema no elige
				por vos: antes de confirmar te muestra cada diferencia y decidís cuál queda. También avisa si quien creó la carpeta manual dejaría
				de verla, para que puedas sumarlo como responsable.
			</Punto>
			<Punto titulo="Qué datos quedan">
				La carpeta resultante tiene los datos del expediente: carátula, número, fuero, jurisdicción, juzgado, estado y sincronización con el
				portal. De la manual se toma solo lo que la vinculada no tenía: descripción, datos de la etapa previa, monto, la marca de expediente
				importante y la regla de avisos; además se suman sus responsables y estados.
			</Punto>
			<Punto titulo="Qué pasa con lo cargado">
				Todo lo de la carpeta manual pasa a la del expediente: anotaciones (con sus adjuntos y fijadas), movimientos, vencimientos y
				eventos, tareas, cálculos, contactos, documentos y escritos. Antes de confirmar ves el detalle de lo que se mueve.
			</Punto>
			<Punto titulo="Qué pasa con la carpeta manual">
				Deja de existir. En el Historial de la carpeta que queda se registra la unificación con el nombre de la manual. No se puede
				deshacer.
			</Punto>
			<Punto titulo="Qué carpetas se pueden unir">
				Siempre una manual con una vinculada a un portal judicial (PJN, SCBA, EJE y los demás). No se unen dos carpetas manuales entre sí ni
				dos vinculadas. La carpeta vinculada no puede estar archivada.
			</Punto>
		</Bloque>
		<Bloque titulo="Sugerencia automática">
			<Punto titulo="Cuándo aparece">
				Al abrir una carpeta vinculada, si hay una manual de la misma persona, aparece un aviso arriba; lo mismo al abrir la manual, si ya
				existe la vinculada. Se detecta por el CUIT/CUIL o DNI de las partes del expediente y de los contactos de la carpeta manual, o
				porque el nombre de la carpeta manual coincide con la parte actora.
			</Punto>
			<Punto titulo="Qué podés hacer">
				«Unificar» abre la confirmación con esa carpeta ya elegida. «Son distintas» descarta la sugerencia y no vuelve a aparecer. Nunca se
				unifica sin tu confirmación.
			</Punto>
		</Bloque>
		<Alert severity="info">
			<Typography variant="body2">
				En un equipo, unifican el titular y los administradores. Para que la sugerencia por documento funcione, cargá el CUIT/CUIL o el DNI
				del cliente como contacto en la carpeta manual.
			</Typography>
		</Alert>
	</Stack>
);

const EtiquetasTiposContent = () => (
	<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
		<Typography paragraph>
			Las <strong>etiquetas</strong> y las <strong>categorías de las anotaciones</strong> las define cada estudio, con el nombre y el color
			que quiera. No vienen precargadas: las creás según cómo trabajás.
		</Typography>

		<Bloque titulo="Etiquetas del expediente">
			<Punto titulo="Para qué sirven">
				Marcan la carpeta con un estado propio de tu estudio, como «Haber reajustado» o «Embargo», para encontrar después todas las que lo
				tienen.
			</Punto>
			<Punto titulo="Cómo se ponen">
				En la solapa Seguimiento de la carpeta, con el botón «Cambiar» al lado de Etiquetas. Una carpeta puede tener varias.
			</Punto>
			<Punto titulo="Cómo se usan">
				En Mis Carpetas, el filtro «Etiqueta» deja solo las carpetas que la tienen, y la columna «Etiquetas» las muestra. Podés tildar más
				de una a la vez: aparecen las carpetas que tienen cualquiera de las elegidas. Ese listado se puede exportar.
			</Punto>
		</Bloque>

		<Bloque titulo="Categorías de las anotaciones">
			<Punto titulo="Para qué sirven">
				Clasifican lo que anotás en Seguimiento, por ejemplo Procesal, Extraprocesal y Pendiente. Cada categoría tiene la letra de su botón
				y el color con que se ve la anotación.
			</Punto>
			<Punto titulo="Cómo se usan">Elegís la categoría al anotar y podés cambiarla después con un clic en la letra de la anotación.</Punto>
		</Bloque>

		<Bloque titulo="Dónde se configuran y quién puede">
			<Punto titulo="Etiquetas y categorías">
				En Mis Carpetas, en el menú de más opciones, o con el engranaje de la solapa Seguimiento. Ahí ves las dos listas y cuánto se usa
				cada una. Lo que definas vale para todas las carpetas.
			</Punto>
			<Punto titulo="Permisos en un equipo">
				Por defecto las crean y modifican el titular y los administradores. Ellos pueden habilitar también a los editores. Un lector nunca
				puede. Poner y quitar etiquetas en una carpeta lo hace cualquiera que pueda editarla.
			</Punto>
			<Punto titulo="Anotaciones fijadas">
				En la misma pantalla, el titular y los administradores eligen quién ve las fijadas: todos los que acceden a la carpeta, o solo quien
				la fijó (cada integrante maneja las suyas). Cuando las ven todos, también eligen quién puede quitarlas: solo el titular y los
				administradores, o también los editores.
			</Punto>
			<Punto titulo="Si borrás una">
				Una etiqueta borrada se quita de las carpetas que la tenían. Las anotaciones de una categoría borrada quedan sin categoría; no se
				pierden.
			</Punto>
		</Bloque>

		<Alert severity="info">
			<AlertTitle>Listados por etiqueta, responsable o fuero</AlertTitle>
			<Typography>
				En Análisis, la sección «Listados de carpetas» arma un listado eligiendo una o más opciones (etiquetas, responsables, fuero, juzgado
				y otras), para verlo en pantalla, PDF o planilla. Está disponible en los planes pagos.
			</Typography>
		</Alert>
	</Stack>
);

const ArchivingContent = () => {
	const theme = useTheme();
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>
				El sistema te permite archivar carpetas finalizadas o inactivas para mantener tu espacio de trabajo organizado:
			</Typography>

			<Box sx={{ bgcolor: alpha(theme.palette.primary.lighter, 0.1), p: 2, borderRadius: "8px" }}>
				<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
					Proceso de Archivado:
				</Typography>
				<Stack spacing={1.5}>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ marginRight: "8px", color: theme.palette.primary.main }} />
						<Typography>Selecciona una o varias carpetas marcando las casillas de selección en la tabla</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ marginRight: "8px", color: theme.palette.primary.main }} />
						<Typography>Haz clic en el botón "Archivar" en la barra de herramientas</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ marginRight: "8px", color: theme.palette.primary.main }} />
						<Typography>Confirma la acción cuando se te solicite</Typography>
					</Box>
				</Stack>
			</Box>

			<Box sx={{ bgcolor: alpha(theme.palette.success.lighter, 0.1), p: 2, borderRadius: "8px", mt: 3 }}>
				<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
					Gestión de Archivados:
				</Typography>
				<Stack spacing={1.5}>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ marginRight: "8px", color: theme.palette.success.main }} />
						<Typography>Accede a las carpetas archivadas mediante el botón "Ver Archivados"</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ marginRight: "8px", color: theme.palette.success.main }} />
						<Typography>Selecciona las carpetas que deseas recuperar en la lista de archivados</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<ArrowRight2 size={18} style={{ marginRight: "8px", color: theme.palette.success.main }} />
						<Typography>Haz clic en "Desarchivar" para restaurarlas a la lista principal</Typography>
					</Box>
				</Stack>
			</Box>

			<Alert severity="warning" sx={{ mt: 3 }}>
				<AlertTitle>Recuerda</AlertTitle>
				<Typography>
					Las carpetas archivadas permanecen en el sistema y pueden ser recuperadas en cualquier momento. El archivado es diferente a la
					eliminación, que es permanente.
				</Typography>
			</Alert>

			<Typography paragraph>
				Recomendamos usar el archivado como estrategia regular para mantener tu lista de carpetas activas más manejable, mejorando la
				eficiencia al centrarte en los casos que requieren atención inmediata.
			</Typography>
		</Stack>
	);
};

const PracticalTipsContent = () => {
	const theme = useTheme();
	return (
		<Stack spacing={{ xs: 1.5, sm: 2, md: 3 }}>
			<Typography paragraph>
				Para sacar el máximo provecho del sistema de gestión de carpetas, te ofrecemos estos consejos prácticos:
			</Typography>

			<Grid container spacing={2}>
				<Grid item xs={12} md={6}>
					<Paper sx={{ p: 2, height: "100%", bgcolor: alpha(theme.palette.primary.lighter, 0.1) }}>
						<Box display="flex" alignItems="flex-start" mb={1}>
							<ArrowRight2 size={24} style={{ color: theme.palette.primary.main, marginRight: "8px", marginTop: "2px" }} />
							<Typography variant="subtitle1" fontWeight="bold">
								Organización Sistemática
							</Typography>
						</Box>
						<Typography variant="body2">
							Utiliza un sistema coherente para nombrar las carátulas de tus carpetas, lo que facilitará su identificación y búsqueda
							posterior.
						</Typography>
					</Paper>
				</Grid>
				<Grid item xs={12} md={6}>
					<Paper sx={{ p: 2, height: "100%", bgcolor: alpha(theme.palette.primary.lighter, 0.1) }}>
						<Box display="flex" alignItems="flex-start" mb={1}>
							<ArrowRight2 size={24} style={{ color: theme.palette.primary.main, marginRight: "8px", marginTop: "2px" }} />
							<Typography variant="subtitle1" fontWeight="bold">
								Actualización Regular
							</Typography>
						</Box>
						<Typography variant="body2">
							Mantén actualizado el estado de tus carpetas y añade notas relevantes después de cada novedad o actuación procesal importante.
						</Typography>
					</Paper>
				</Grid>
				<Grid item xs={12} md={6}>
					<Paper sx={{ p: 2, height: "100%", bgcolor: alpha(theme.palette.primary.lighter, 0.1) }}>
						<Box display="flex" alignItems="flex-start" mb={1}>
							<ArrowRight2 size={24} style={{ color: theme.palette.primary.main, marginRight: "8px", marginTop: "2px" }} />
							<Typography variant="subtitle1" fontWeight="bold">
								Vinculación de Contenidos
							</Typography>
						</Box>
						<Typography variant="body2">
							Vincula todos los cálculos y documentos relacionados a la carpeta correspondiente para tener un expediente digital completo y
							centralizado.
						</Typography>
					</Paper>
				</Grid>
				<Grid item xs={12} md={6}>
					<Paper sx={{ p: 2, height: "100%", bgcolor: alpha(theme.palette.primary.lighter, 0.1) }}>
						<Box display="flex" alignItems="flex-start" mb={1}>
							<ArrowRight2 size={24} style={{ color: theme.palette.primary.main, marginRight: "8px", marginTop: "2px" }} />
							<Typography variant="subtitle1" fontWeight="bold">
								Archivado Estratégico
							</Typography>
						</Box>
						<Typography variant="body2">
							Archiva regularmente las carpetas finalizadas o inactivas para mantener tu lista principal enfocada en casos activos que
							requieren atención.
						</Typography>
					</Paper>
				</Grid>
			</Grid>

			<Box sx={{ mt: 3, p: 2, bgcolor: alpha(theme.palette.success.lighter, 0.1), borderRadius: "8px" }}>
				<Typography variant="subtitle1" fontWeight="bold" gutterBottom>
					Flujo de Trabajo Eficiente:
				</Typography>
				<Stack spacing={1.5}>
					<Box display="flex" alignItems="center">
						<Sms size={20} style={{ marginRight: "8px", color: theme.palette.success.main }} />
						<Typography>Utiliza la sección de notas para registrar recordatorios, plazos y observaciones importantes</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<Link21 size={20} style={{ marginRight: "8px", color: theme.palette.success.main }} />
						<Typography>
							Aprovecha la función de vincular cálculos para mantener toda la información financiera asociada a la carpeta
						</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<DocumentText size={20} style={{ marginRight: "8px", color: theme.palette.success.main }} />
						<Typography>Exporta regularmente tus carpetas a Excel como respaldo adicional o para compartir con colaboradores</Typography>
					</Box>
					<Box display="flex" alignItems="center">
						<DocumentUpload size={20} style={{ marginRight: "8px", color: theme.palette.success.main }} />
						<Typography>Utiliza la importación automática para ahorrar tiempo en la carga de expedientes del Poder Judicial</Typography>
					</Box>
				</Stack>
			</Box>

			<Alert severity="info" sx={{ mt: 3 }}>
				<AlertTitle>Mejora Continua</AlertTitle>
				Estamos constantemente mejorando el sistema de gestión de carpetas. Si tienes sugerencias o detectas oportunidades de mejora,
				háznoslo saber para seguir perfeccionando la herramienta.
			</Alert>
		</Stack>
	);
};

// ==============================|| COMPONENTE PRINCIPAL DE GUÍA CARPETAS ||============================== //

interface GuideFoldersProps {
	open: boolean;
	onClose: () => void;
}

const GuideFolders: React.FC<GuideFoldersProps> = ({ open, onClose }) => {
	const steps = [
		{ title: "Introducción a la Gestión de Carpetas", content: <IntroductionContent /> },
		{ title: "Creación de Nuevas Carpetas", content: <CreationContent /> },
		{ title: "Importación Automática de Carpetas", content: <ImportContent /> },
		{ title: "Vinculación con Poder Judicial", content: <LinkingContent /> },
		{ title: "Unificar Carpetas", content: <UnificarContent /> },
		{ title: "Campos del Formulario de Carpeta", content: <FormFieldsContent /> },
		{ title: "Gestión de Carpetas", content: <ManagementContent /> },
		{ title: "Vista Detallada de Carpeta", content: <DetailedViewContent /> },
		{ title: "Seguimiento del Expediente", content: <SeguimientoContent /> },
		{ title: "Etapa Previa y Mi ANSES", content: <EtapaPreviaContent /> },
		{ title: "Etiquetas y Categorías de Anotaciones", content: <EtiquetasTiposContent /> },
		{ title: "Archivado y Organización", content: <ArchivingContent /> },
		{ title: "Consejos Prácticos", content: <PracticalTipsContent /> },
	];

	return (
		<GuideShell
			open={open}
			onClose={onClose}
			icon={<FolderAdd size={18} variant="Bulk" />}
			eyebrow="Guía"
			title="Guía de Gestión de Carpetas"
			subtitle="Crear, importar, vincular y archivar carpetas"
			steps={steps}
		/>
	);
};

export default GuideFolders;
