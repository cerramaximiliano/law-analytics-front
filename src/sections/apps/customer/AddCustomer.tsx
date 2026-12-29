import React, { useEffect, useState } from "react";
import {
	Box,
	Button,
	CircularProgress,
	DialogActions,
	DialogContent,
	DialogTitle,
	IconButton,
	Stack,
	Tooltip,
	Typography,
	Zoom,
} from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import merge from "lodash/merge";
import * as Yup from "yup";
import { Formik, Form, FormikValues, FormikProps } from "formik";
import AlertCustomerDelete from "./AlertCustomerDelete";
import { ArrowLeft2, ArrowRight2, CloseSquare, Profile2User, Trash } from "iconsax-react";
import ApiService from "store/reducers/ApiService";
import { LimitErrorModal } from "sections/auth/LimitErrorModal";
import TypeStep from "./step-components/typeStep";
import FirstStep from "./step-components/firstStep";
import SecondStep from "./step-components/secondStep";
import ThirdStep from "./step-components/thirdStep";
import {
	CONTACT_DEFAULT_TYPE,
	contactFieldWasFilled,
	contactFolderIds,
	contactLastNameOrDefault,
	contactRoleOrDefault,
} from "utils/contactDefaults";
import { cleanContactPhone } from "utils/contactPhone";
import { correosInvalidos, normalizarCorreos, separarCorreos } from "utils/contactEmail";
import { dispatch, useSelector } from "store";
import { addContact, updateContact } from "store/reducers/contacts";
import { enqueueSnackbar } from "notistack";
import { useTeam } from "contexts/TeamContext";
import { BRAND_BLUE } from "themes/dashboardTokens";

interface CustomerFormValues {
	name: string;
	lastName: string;
	role: string | string[];
	type: string;
	address: string;
	state: string;
	city: string;
	zipCode: string;
	email: string;
	phone: string;
	phoneCodArea: string;
	phoneCelular: string;
	nationality: string;
	birthDate: string;
	notes: string;
	document: string;
	cuit: string;
	status: string;
	activity: string;
	company: string;
	fiscal: string;
	_id?: string;
}

const getInitialValues = (customer: FormikValues | null) => {
	const newCustomer = {
		name: "",
		lastName: "",
		role: "",
		type: CONTACT_DEFAULT_TYPE,
		folderIds: [] as string[],
		representado: false,
		tipoRepresentacion: "",
		representanteLegal: { nombre: "", dni: "" },
		address: "",
		state: "",
		city: "",
		zipCode: "",
		email: "",
		phone: "",
		phoneCodArea: "",
		phoneCelular: "",
		nationality: "",
		birthDate: "",
		notes: "",
		document: "",
		cuit: "",
		status: "",
		activity: "",
		company: "",
		fiscal: "",
	};
	if (!customer) return newCustomer;
	const merged = merge({}, newCustomer, customer);
	const isJuridica = merged.type?.toLowerCase().includes("jurídica");
	if (!isJuridica && merged.lastName === "-") {
		merged.lastName = "";
	}
	// Se guardaron celulares con guiones o espacios; el formulario solo admite dígitos y se limpian al guardar.
	merged.phoneCodArea = String(merged.phoneCodArea || "").replace(/\D/g, "");
	merged.phoneCelular = String(merged.phoneCelular || "").replace(/\D/g, "");
	return merged;
};

function getStepContent(step: number, _values: any, isImportedFromPjn: boolean = false, showFolderLink: boolean = false) {
	switch (step) {
		case 0:
			return <TypeStep isImportedFromPjn={isImportedFromPjn} />;
		case 1:
			return <FirstStep />;
		case 2:
			return <SecondStep />;
		case 3:
			return <ThirdStep showFolderLink={showFolderLink} />;
		default:
			return false;
	}
}

export interface Props {
	customer?: any;
	onCancel: () => void;
	onAddMember: (member: any) => void;
	open: boolean;
	type?: string;
	mode: "add" | "edit";
	folderId?: string;
}

const AddCustomer = ({ open, customer, onCancel, onAddMember, mode, folderId }: Props) => {
	const theme = useTheme();
	const isDark = theme.palette.mode === "dark";
	const errorColor = theme.palette.error.main;
	const auth = useSelector((state) => state.auth);
	const { getUserIdForResource, getTeamIdForResource, getRequestHeaders } = useTeam();
	const isCreating = mode === "add";
	const [initialValues, setInitialValues] = useState(getInitialValues(customer));
	const formikRef = React.useRef<FormikProps<CustomerFormValues>>(null);

	const isImportedFromPjn = customer?.importSource === "interviniente";

	const [limitErrorOpen, setLimitErrorOpen] = useState(false);
	const [limitErrorInfo, setLimitErrorInfo] = useState<any>(null);
	const [limitErrorMessage, setLimitErrorMessage] = useState("");
	const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
	const [isCheckingLimit, setIsCheckingLimit] = useState(false);

	const handleCancel = () => {
		if (formikRef.current) {
			formikRef.current.resetForm();
			formikRef.current.setValues(getInitialValues(null));
		}
		setActiveStep(0);
		onCancel();
	};

	const CustomerSchema = [
		Yup.object().shape({
			type: Yup.string().required("El tipo es requerido"),
			// Carga libre: la categoría es opcional (sin elegir se guarda «Sin categoría»).
			role: Yup.mixed(),
		}),
		Yup.object().shape({
			name: Yup.string().when("type", {
				is: (type: string) => !type?.toLowerCase().includes("jurídica"),
				then: (s) => s.required("El nombre es requerido"),
				otherwise: (s) => s,
			}),
			lastName: Yup.string(),
			company: Yup.string().when("type", {
				is: (type: string) => type?.toLowerCase().includes("jurídica"),
				then: (s) => s.required("La razón social es requerida"),
				otherwise: (s) => s,
			}),
		}),
		Yup.object().shape({
			state: Yup.string(),
			city: Yup.string(),
			zipCode: Yup.string(),
			// Admite varios correos separados por barra, coma o espacio; se revisa cada uno.
			email: Yup.string().test("emails", "Correo electrónico inválido", function (value) {
				const malos = correosInvalidos(value);
				if (!malos.length) return true;
				const varios = separarCorreos(value).length > 1;
				return this.createError({
					message: varios ? `Revisá este correo: ${malos[0]}` : "Correo electrónico inválido",
				});
			}),
			phoneCodArea: Yup.string()
				.matches(/^\d{2,4}$/, "Solo dígitos, sin 0 inicial (ej: 11, 351)")
				.optional(),
			phoneCelular: Yup.string()
				.matches(/^\d{6,8}$/, "Entre 6 y 8 dígitos, sin 15 (ej: 55554444)")
				.optional(),
			// Teléfono libre: admite varios números o aclaraciones; solo se pide que tenga algún número.
			phone: Yup.string().test(
				"phone-format",
				"Ingresá al menos un número de teléfono",
				(value) => !value || value.replace(/\D/g, "").length >= 6,
			),
		}),
	];

	const steps = ["Tipo y categoría", "Datos personales", "Datos de contacto", "Información adicional"];
	const [openAlert, setOpenAlert] = useState(false);
	const [activeStep, setActiveStep] = useState(0);
	const isLastStep = activeStep === steps.length - 1;
	const isEditing = mode === "edit";
	// Al editar se puede guardar desde cualquier solapa: se valida el formulario entero.
	const fullValidationSchema = (CustomerSchema as any[]).reduce((acc, schema) => acc.concat(schema));
	const currentValidationSchema = isEditing ? fullValidationSchema : CustomerSchema[activeStep];
	const stepOfField = (field: string) => (CustomerSchema as any[]).findIndex((schema) => field in schema.fields);

	useEffect(() => {
		if (customer) setInitialValues(getInitialValues(customer));
	}, [customer]);

	useEffect(() => {
		const handlePlanRestriction = () => onCancel();
		window.addEventListener("planRestrictionError", handlePlanRestriction);
		return () => window.removeEventListener("planRestrictionError", handlePlanRestriction);
	}, [onCancel]);

	// Ref para detectar transición de open: solo queremos disparar el flujo de
	// chequeo de límite al abrir el modal (false → true), no en cada re-render
	// disparado por cambios de identidad de onCancel/handleAdd del parent.
	// Antes, un re-render del parent durante el flujo reseteaba
	// showAddCustomerModal a false y dejaba el modal vacío hasta que llegaba
	// la respuesta de la API (race con renders intermedios).
	const prevOpenRef = React.useRef<boolean>(false);

	useEffect(() => {
		const wasOpen = prevOpenRef.current;
		prevOpenRef.current = open;

		// Solo actuamos en transiciones reales (open cambia de valor).
		if (open === wasOpen) return;

		if (open) {
			setActiveStep(0);

			if (isCreating) {
				setShowAddCustomerModal(false);
				setIsCheckingLimit(true);

				const emptyValues = getInitialValues(null);
				setInitialValues(emptyValues);
				if (formikRef.current) {
					formikRef.current.resetForm();
					formikRef.current.setValues(emptyValues);
				}

				const checkLimit = async () => {
					try {
						const response = await ApiService.checkResourceLimit("contacts");
						if (response.success && response.data) {
							if (response.data.hasReachedLimit) {
								setLimitErrorInfo({
									resourceType: "Contactos",
									plan: response.data.currentPlan || "free",
									currentCount: `${response.data.currentCount}`,
									limit: response.data.limit,
								});
								setLimitErrorMessage("Has alcanzado el límite de contactos disponibles en tu plan actual.");
								setIsCheckingLimit(false);
								setLimitErrorOpen(true);
							} else {
								setIsCheckingLimit(false);
								setShowAddCustomerModal(true);
							}
						} else {
							if (!response.success) {
								console.error("Error al verificar el límite de recursos:", response.message);
							}
							setIsCheckingLimit(false);
							setShowAddCustomerModal(true);
						}
					} catch (error) {
						console.error("Error al verificar el límite de recursos:", error);
						setIsCheckingLimit(false);
						setShowAddCustomerModal(true);
					}
				};
				checkLimit();
			} else if (mode === "edit" && customer) {
				setShowAddCustomerModal(true);
				const customerValues = getInitialValues(customer);
				setInitialValues(customerValues);
				if (formikRef.current) {
					formikRef.current.resetForm();
					formikRef.current.setValues(customerValues);
				}
			}
		} else {
			setShowAddCustomerModal(false);
			setIsCheckingLimit(false);
			if (formikRef.current) formikRef.current.resetForm();
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	const handleAlertClose = () => {
		setOpenAlert(!openAlert);
		onCancel();
	};

	async function _submitForm(values: any, actions: any, mode: string | undefined) {
		try {
			const userId = getUserIdForResource();
			const groupId = getTeamIdForResource();
			const cleanedPhone = cleanContactPhone(values.phone);
			const cleanedCodArea = values.phoneCodArea ? values.phoneCodArea.replace(/\D/g, "").replace(/^0+/, "") : "";
			const cleanedCelular = values.phoneCelular ? values.phoneCelular.replace(/\D/g, "").replace(/^15/, "") : "";
			const normalizedRole = contactRoleOrDefault(values.role);
			const isJuridica = values.type?.toLowerCase().includes("jurídica");
			const razonSocial = values.company?.trim() || "";

			const cleanedValues = {
				...values,
				phone: cleanedPhone,
				phoneCodArea: cleanedCodArea,
				phoneCelular: cleanedCelular,
				name: isJuridica ? razonSocial : values.name?.trim() || "",
				lastName: contactLastNameOrDefault(values.lastName, isJuridica),
				company: razonSocial || values.company?.trim() || "",
				role: normalizedRole,
				type: values.type?.trim() || "",
				representado: values.representado === true,
				tipoRepresentacion: values.representado && values.tipoRepresentacion ? values.tipoRepresentacion : null,
				...(isJuridica && {
					representanteLegal: {
						nombre: values.representanteLegal?.nombre?.trim() || "",
						dni: values.representanteLegal?.dni?.trim() || "",
					},
				}),
				state: values.state?.trim() || "",
				city: values.city?.trim() || "",
				...(values.address?.trim() && { address: values.address.trim() }),
				...(values.zipCode?.trim() && { zipCode: values.zipCode.trim() }),
				...(values.email?.trim() && { email: normalizarCorreos(values.email) }),
				...(values.nationality?.trim() && { nationality: values.nationality.trim() }),
				// Se mandan si tienen valor o si lo tenían: al editar tienen que poder vaciarse.
				...((values.birthDate?.trim() || customer?.birthDate) && {
					birthDate: values.type === "Jurídica" ? "" : values.birthDate?.trim() || "",
				}),
				...((values.notes?.trim() || customer?.notes) && { notes: values.notes?.trim() || "" }),
				...(values.document?.trim() && { document: values.document.trim() }),
				...(values.cuit?.trim() && { cuit: values.cuit.trim() }),
				...(values.status?.trim() && { status: values.status.trim() }),
				...(values.activity?.trim() && { activity: values.activity.trim() }),
				...(values.company?.trim() && { company: values.company.trim() }),
				...(values.fiscal?.trim() && { fiscal: values.fiscal.trim() }),
			};

			// Los vacíos no se mandan, salvo al editar un campo que tenía valor: si no, borrarlo no lo borraba.
			const previo = (mode === "edit" && customer ? customer : {}) as Record<string, unknown>;
			Object.keys(cleanedValues).forEach((key) => {
				const siempre = ["name", "lastName", "role", "type", "state", "city", "birthDate", "notes"].includes(key);
				if (cleanedValues[key] === "" && !siempre && !contactFieldWasFilled(previo[key])) {
					delete cleanedValues[key];
				}
			});

			let results;
			let message;

			if (mode === "add") {
				const newContactData = { ...cleanedValues, userId, ...(groupId && { groupId }) };
				delete newContactData._id;
				const linkedFolderIds = contactFolderIds(folderId, values.folderIds);
				if (linkedFolderIds.length) newContactData.folderIds = linkedFolderIds;
				else delete newContactData.folderIds;
				results = await dispatch(addContact(newContactData));
				message = "agregar";
			} else if (mode === "edit") {
				// Las carpetas de un contacto existente se manejan desde «Vincular a carpeta», no desde este formulario.
				if (!customer?.folderIds) delete (cleanedValues as any).folderIds;
				const id = values._id;
				results = await dispatch(updateContact(id, cleanedValues));
				message = "editar";
			}

			if (results && results.success) {
				actions.resetForm();
				enqueueSnackbar(`Éxito al ${message} el contacto`, {
					variant: "success",
					anchorOrigin: { vertical: "bottom", horizontal: "right" },
					TransitionComponent: Zoom,
					autoHideDuration: 3000,
				});
				onAddMember(cleanedValues);
				setTimeout(() => {
					if (actions && actions.resetForm) actions.resetForm();
				}, 0);
				return true;
			} else {
				throw new Error(`Error en la respuesta al ${message} el contacto`);
			}
		} catch (error) {
			enqueueSnackbar(`Error al procesar el contacto. Intente nuevamente más tarde.`, {
				variant: "error",
				anchorOrigin: { vertical: "bottom", horizontal: "right" },
				TransitionComponent: Zoom,
				autoHideDuration: 4000,
			});
		} finally {
			actions.setSubmitting(false);
		}
	}

	async function _handleSubmit(values: any, actions: any) {
		if (isLastStep || isEditing) {
			const success = await _submitForm(values, actions, mode);
			if (success) {
				setTimeout(() => {
					handleCancel();
				}, 100);
			}
		} else {
			setActiveStep(activeStep + 1);
			actions.setTouched({});
			actions.setSubmitting(false);
		}
	}

	const handleBack = () => setActiveStep((prev) => prev - 1);

	const handleCloseLimitErrorModal = () => {
		setLimitErrorOpen(false);
		if (!showAddCustomerModal) onCancel();
	};

	// ── Brand helpers ───────────────────────────────────────────────────────
	const ghostBtnSx = {
		textTransform: "none" as const,
		fontWeight: 600,
		letterSpacing: "-0.005em",
		color: "text.secondary",
		borderRadius: 1.25,
		border: `1px solid ${alpha(theme.palette.text.primary, isDark ? 0.14 : 0.1)}`,
		px: 2,
		py: 0.625,
		transition: "color 0.15s ease, background-color 0.15s ease, border-color 0.15s ease",
		"&:hover": {
			color: BRAND_BLUE,
			bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.04),
			borderColor: alpha(BRAND_BLUE, 0.28),
		},
	};
	const brandPrimarySx = {
		minWidth: 110,
		textTransform: "none" as const,
		bgcolor: BRAND_BLUE,
		color: "#fff",
		fontWeight: 600,
		letterSpacing: "-0.005em",
		borderRadius: 1.25,
		boxShadow: "none",
		transition: "background-color 0.15s ease",
		"&:hover": { bgcolor: alpha(BRAND_BLUE, 0.88), boxShadow: "none" },
		"&.Mui-disabled": { bgcolor: alpha(BRAND_BLUE, isDark ? 0.24 : 0.4), color: alpha("#fff", 0.9) },
	};
	const destructiveIconBtnSx = {
		width: 36,
		height: 36,
		borderRadius: 1,
		color: errorColor,
		transition: "color 0.15s ease, background-color 0.15s ease",
		"&:hover": { color: errorColor, bgcolor: alpha(errorColor, isDark ? 0.14 : 0.08) },
	};
	const closeIconBtnSx = {
		color: "text.secondary",
		borderRadius: 1,
		transition: "color 0.15s ease, background-color 0.15s ease",
		"&:hover": { color: BRAND_BLUE, bgcolor: alpha(BRAND_BLUE, isDark ? 0.12 : 0.08) },
	};

	return (
		<>
			{/* Modal de límite */}
			<LimitErrorModal
				open={limitErrorOpen}
				onClose={handleCloseLimitErrorModal}
				message={limitErrorMessage}
				limitInfo={limitErrorInfo}
				upgradeRequired={true}
			/>

			{/* Verificando disponibilidad */}
			{isCheckingLimit && (
				<Stack alignItems="center" justifyContent="center" spacing={1.5} sx={{ minHeight: 400, p: 4 }}>
					<CircularProgress size={32} sx={{ color: BRAND_BLUE }} />
					<Typography sx={{ fontSize: "0.85rem", color: "text.secondary", letterSpacing: "-0.005em" }}>
						Verificando disponibilidad…
					</Typography>
				</Stack>
			)}

			{/* Contenido principal — estructura espejo de AddFolder */}
			{!isCheckingLimit && showAddCustomerModal && (
				<Box sx={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
					<DialogTitle
						sx={{
							bgcolor: alpha(BRAND_BLUE, isDark ? 0.08 : 0.04),
							p: { xs: 1.75, sm: 2 },
							borderBottom: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.18 : 0.12)}`,
							flexShrink: 0,
						}}
					>
						<Stack direction="row" alignItems="center" spacing={1.25}>
							<Box
								sx={{
									width: 36,
									height: 36,
									borderRadius: 1.25,
									display: "flex",
									alignItems: "center",
									justifyContent: "center",
									bgcolor: alpha(BRAND_BLUE, isDark ? 0.18 : 0.1),
									color: BRAND_BLUE,
									flexShrink: 0,
								}}
							>
								<Profile2User size={20} variant="Bulk" />
							</Box>
							<Stack spacing={0.25} sx={{ flex: 1, minWidth: 0 }}>
								<Typography
									sx={{
										fontSize: "1.05rem",
										fontWeight: 600,
										letterSpacing: "-0.015em",
										lineHeight: 1.2,
										color: "text.primary",
									}}
								>
									{isCreating ? "Agregar nuevo contacto" : "Editar contacto"}
								</Typography>
								<Stack direction="row" alignItems="center" spacing={0.75}>
									<Typography
										sx={{
											fontSize: "0.62rem",
											fontWeight: 600,
											letterSpacing: "0.14em",
											textTransform: "uppercase",
											color: BRAND_BLUE,
											fontVariantNumeric: "tabular-nums",
											lineHeight: 1,
										}}
									>
										Paso {activeStep + 1} / {steps.length}
									</Typography>
									<Typography sx={{ fontSize: "0.78rem", color: "text.secondary", lineHeight: 1 }}>·</Typography>
									<Typography sx={{ fontSize: "0.78rem", color: "text.secondary", lineHeight: 1 }}>{steps[activeStep]}</Typography>
								</Stack>
							</Stack>
							<IconButton onClick={handleCancel} sx={closeIconBtnSx} aria-label="cerrar">
								<CloseSquare size={20} variant="Linear" />
							</IconButton>
						</Stack>
					</DialogTitle>

					<Formik
						initialValues={initialValues}
						enableReinitialize
						validationSchema={currentValidationSchema}
						onSubmit={_handleSubmit}
						innerRef={formikRef as any}
					>
						{({ isSubmitting, values, validateForm, setTouched, submitForm }) => (
							<Form autoComplete="off" noValidate style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
								<DialogContent sx={{ p: 2, overflow: "auto", flex: 1 }}>
									<Box>
										{/* Steps progress — bars + labels overlap, sticky para mantenerse arriba al scrollear */}
										<Stack
											direction="row"
											spacing={1.5}
											sx={{
												mb: 2,
												pb: 3.5,
												position: "sticky",
												top: -16,
												zIndex: 1,
												bgcolor: "background.paper",
												pt: 2,
											}}
										>
											{steps.map((label, index) => {
												// Al editar las solapas son independientes: se resalta solo la que está abierta.
												const isActive = isEditing ? index === activeStep : index <= activeStep;
												return (
													<Box
														key={label}
														{...(isEditing && {
															role: "tab",
															tabIndex: 0,
															"aria-selected": index === activeStep,
															"data-testid": `contact-step-${index}`,
															onClick: () => setActiveStep(index),
															onKeyDown: (e: React.KeyboardEvent) => {
																if (e.key === "Enter" || e.key === " ") {
																	e.preventDefault();
																	setActiveStep(index);
																}
															},
														})}
														sx={{
															position: "relative",
															width: "100%",
															...(isEditing && { cursor: "pointer", pb: 2.5, mb: -2.5, "&:hover .la-step-label": { color: BRAND_BLUE } }),
														}}
													>
														<Box
															sx={{
																height: 3,
																bgcolor: isActive ? BRAND_BLUE : alpha(theme.palette.text.primary, isDark ? 0.12 : 0.08),
																borderRadius: 1,
																transition: "background-color 0.3s ease",
															}}
														/>
														<Typography
															className="la-step-label"
															sx={{
																position: "absolute",
																top: 8,
																fontSize: "0.6rem",
																fontWeight: 600,
																letterSpacing: "0.08em",
																textTransform: "uppercase",
																color: isActive ? BRAND_BLUE : "text.secondary",
																fontVariantNumeric: "tabular-nums",
																transition: "color 0.3s ease",
															}}
														>
															{`0${index + 1}`.slice(-2)} · {label}
														</Typography>
													</Box>
												);
											})}
										</Stack>

										{/* Form Content */}
										<Box sx={{ py: 1 }}>{getStepContent(activeStep, values, isImportedFromPjn, mode === "add" && !folderId)}</Box>
									</Box>
								</DialogContent>

								<DialogActions
									sx={{
										px: { xs: 2, sm: 2.5 },
										py: 1.75,
										bgcolor: alpha(BRAND_BLUE, isDark ? 0.04 : 0.02),
										borderTop: `1px solid ${alpha(BRAND_BLUE, isDark ? 0.16 : 0.1)}`,
										flexShrink: 0,
									}}
								>
									<Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ width: "100%" }}>
										<Box>
											{!isCreating && (
												<Tooltip title="Eliminar contacto" placement="top">
													<IconButton onClick={() => setOpenAlert(true)} sx={destructiveIconBtnSx} aria-label="Eliminar contacto">
														<Trash size={18} variant="Bulk" />
													</IconButton>
												</Tooltip>
											)}
										</Box>
										<Stack direction="row" spacing={1.25} alignItems="center">
											{activeStep > 0 && (
												<Button onClick={handleBack} startIcon={<ArrowLeft2 size={15} variant="Linear" />} sx={ghostBtnSx}>
													Atrás
												</Button>
											)}
											<Button onClick={handleCancel} sx={ghostBtnSx}>
												Cancelar
											</Button>
											{isEditing && !isLastStep && (
												<Button
													onClick={() => setActiveStep(activeStep + 1)}
													endIcon={<ArrowRight2 size={15} variant="Linear" />}
													sx={ghostBtnSx}
												>
													Siguiente
												</Button>
											)}
											{isEditing ? (
												<Button
													type="button"
													variant="contained"
													disabled={isSubmitting}
													startIcon={isSubmitting ? <CircularProgress size={14} color="inherit" /> : undefined}
													sx={brandPrimarySx}
													onClick={async () => {
														// Si el dato inválido está en otra solapa, se abre esa para que se vea.
														const campos = Object.keys(await validateForm());
														if (campos.length) {
															const paso = Math.min(...campos.map(stepOfField).filter((i) => i >= 0));
															if (Number.isFinite(paso)) setActiveStep(paso);
															setTouched(Object.fromEntries(campos.map((c) => [c, true])));
															return;
														}
														submitForm();
													}}
												>
													Guardar
												</Button>
											) : (
												<Button
													type="submit"
													variant="contained"
													disabled={isSubmitting}
													endIcon={!isLastStep ? <ArrowRight2 size={15} variant="Linear" /> : undefined}
													startIcon={isSubmitting ? <CircularProgress size={14} color="inherit" /> : undefined}
													sx={brandPrimarySx}
												>
													{isLastStep ? "Crear" : "Siguiente"}
												</Button>
											)}
										</Stack>
									</Stack>
								</DialogActions>
							</Form>
						)}
					</Formik>

					{!isCreating && (
						<AlertCustomerDelete
							title={
								customer.type?.toLowerCase().includes("jurídica")
									? customer.company || customer.name || ""
									: `${customer.name}${customer.lastName && customer.lastName !== "-" ? " " + customer.lastName : ""}`.trim()
							}
							open={openAlert}
							handleClose={handleAlertClose}
							id={customer._id}
						/>
					)}
				</Box>
			)}
		</>
	);
};

export default AddCustomer;
