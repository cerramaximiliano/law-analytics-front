import * as Yup from "yup";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { erroresCoparticipes, mesesSinPercibido } from "services/previsionalService";

dayjs.extend(customParseFormat);

const validationSchema = [
	// Step 1 — Datos del expediente
	Yup.object({
		reclamante: Yup.string().required("Ingrese un nombre o seleccione una carpeta"),
		prestacion: Yup.string().required("Seleccione una prestación"),
		fechaAdquisicion: Yup.string().required("Ingrese la fecha de adquisición del derecho"),
		haberPagadoAnses: Yup.number()
			.typeError("Ingrese un monto válido")
			.required("Ingrese el haber pagado por ANSES")
			.positive("Debe ser mayor a 0"),
		haberPagadoAl: Yup.string().required("Ingrese la fecha de pago"),
	}),

	// Step 2 — Haber reajustado, reclamado y período
	Yup.object({
		fechaAltaReajuste: Yup.string().when("tieneReajuste", {
			is: true,
			then: (schema) => schema.required("Ingrese la fecha de alta del haber reajustado"),
			otherwise: (schema) => schema.notRequired(),
		}),
		importeReajuste: Yup.number()
			.typeError("Ingrese un monto válido")
			.when("tieneReajuste", {
				is: true,
				then: (schema) => schema.required("Ingrese el importe del haber reajustado").positive("Debe ser mayor a 0"),
				otherwise: (schema) => schema.notRequired(),
			}),
		haberReclamado: Yup.number().typeError("Ingrese un monto válido").required("Ingrese el haber reclamado").positive("Debe ser mayor a 0"),
		fechaDesdeReclamado: Yup.string()
			.required("Ingrese la fecha de inicio del período reclamado")
			.test("desde-posterior-a-alta", "Debe ser posterior a la fecha de alta", function (value) {
				const { fechaAlta } = this.parent;
				if (!value || !fechaAlta) return true;
				const desde = dayjs(value, "DD/MM/YYYY");
				const alta = dayjs(fechaAlta, "MM/YYYY").startOf("month");
				return desde.isAfter(alta);
			})
			.test("desde-no-anterior-a-pagado", "No puede ser anterior al mes del haber pagado ANSES", function (value) {
				const { haberPagadoAl } = this.parent;
				if (!value || !haberPagadoAl) return true;
				const desde = dayjs(value, "DD/MM/YYYY").startOf("month");
				const pagado = dayjs(haberPagadoAl, "DD/MM/YYYY").startOf("month");
				return !desde.isBefore(pagado);
			}),
		fechaHastaReclamado: Yup.string()
			.required("Ingrese la fecha de fin del período reclamado")
			.test("hasta-posterior-a-desde", "Debe ser posterior a la fecha desde", function (value) {
				const { fechaDesdeReclamado } = this.parent;
				if (!value || !fechaDesdeReclamado) return true;
				return dayjs(value, "DD/MM/YYYY").isAfter(dayjs(fechaDesdeReclamado, "DD/MM/YYYY"));
			})
			.test("hasta-posterior-a-alta", "Debe ser posterior a la fecha de alta", function (value) {
				const { fechaAlta } = this.parent;
				if (!value || !fechaAlta) return true;
				return dayjs(value, "DD/MM/YYYY").isAfter(dayjs(fechaAlta, "MM/YYYY").startOf("month"));
			})
			.test("hasta-no-futura", "No puede ser posterior a la fecha actual", function (value) {
				if (!value) return true;
				return !dayjs(value, "DD/MM/YYYY").isAfter(dayjs());
			}),
		// Percibidos cargados a mano: un importe por cada mes reclamado (sin percibido no hay diferencia)
		percibidosMensuales: Yup.array().test("percibidos-completos", "", function () {
			if (!this.parent.percibidoManual) return true;
			const faltan = mesesSinPercibido(this.parent);
			if (!faltan.length) return true;
			const lista = faltan
				.slice(0, 6)
				.map((p) => `${p.slice(5)}/${p.slice(0, 4)}`)
				.join(", ");
			return this.createError({
				message: `Falta el haber percibido de ${faltan.length} mes(es) del período reclamado (${lista}${
					faltan.length > 6 ? "…" : ""
				}): cada mes reclamado necesita su percibido`,
			});
		}),
		fechaCierre: Yup.string()
			.required("Ingrese la fecha de cierre de la liquidación")
			.test("cierre-no-anterior-a-hasta", "No puede ser anterior a la fecha hasta del período reclamado", function (value) {
				const { fechaHastaReclamado } = this.parent;
				if (!value || !fechaHastaReclamado) return true;
				return !dayjs(value, "DD/MM/YYYY").isBefore(dayjs(fechaHastaReclamado, "DD/MM/YYYY"));
			})
			.test("cierre-no-futura", "No puede ser posterior a la fecha actual", function (value) {
				if (!value) return true;
				return !dayjs(value, "DD/MM/YYYY").isAfter(dayjs());
			}),
	}),

	// Step 3 — Criterios de movilidad
	Yup.object({
		criteriosMovilidad: Yup.array()
			.of(
				Yup.object({
					indiceMovilidad: Yup.string().required("Seleccione un índice de movilidad"),
					fechaDesde: Yup.string().required("Ingrese la fecha de inicio"),
				}),
			)
			.min(1, "Agregue al menos un criterio de movilidad")
			.test("continuidad-fechas", "Las fechas deben ser cronológicamente consecutivas", (criterios) => {
				if (!criterios || criterios.length < 2) return true;
				for (let i = 1; i < criterios.length; i++) {
					const prev = criterios[i - 1]?.fechaDesde;
					const curr = criterios[i]?.fechaDesde;
					if (prev && curr) {
						const prevDate = dayjs(prev, "DD/MM/YYYY");
						const currDate = dayjs(curr, "DD/MM/YYYY");
						if (currDate.isBefore(prevDate) || currDate.isSame(prevDate)) {
							return false;
						}
					}
				}
				return true;
			}),
		// Cambios en los copartícipes de la pensión: cada error va a su campo
		coparticipesCambios: Yup.array().test("coparticipes", "", function () {
			const errores = Object.entries(erroresCoparticipes(this.parent));
			if (!errores.length) return true;
			return new Yup.ValidationError(errores.map(([path, message]) => this.createError({ path, message })));
		}),
	}),

	// Step 4 — Aplicación de topes (sin cambios)
	Yup.object({
		topeDesde: Yup.string().when("tipoTope", {
			is: (val: string) => val && val !== "no",
			then: (schema) => schema.required("Ingrese la fecha de inicio de aplicación del tope"),
			otherwise: (schema) => schema.notRequired(),
		}),
		topeHasta: Yup.string().when("tipoTope", {
			is: (val: string) => val && val !== "no",
			then: (schema) => schema.required("Ingrese la fecha de fin de aplicación del tope"),
			otherwise: (schema) => schema.notRequired(),
		}),
		topeMes: Yup.string().when(["tipoTope", "topeEvaluacion"], {
			is: (tipo: string, evaluacion: string) => tipo && tipo !== "no" && evaluacion === "mes",
			then: (schema) => schema.required("Ingrese el mes en que se evalúa el tope"),
			otherwise: (schema) => schema.notRequired(),
		}),
		villanustrePorcentaje: Yup.mixed().when("villanustre", {
			is: true,
			then: () =>
				Yup.number()
					.typeError("Ingrese el porcentaje del salario")
					.required("Ingrese el porcentaje del salario")
					.moreThan(0, "El porcentaje debe ser mayor a 0")
					.max(100, "El porcentaje no puede superar el 100 %"),
			otherwise: (schema) => schema.notRequired(),
		}),
		villanustreSalarios: Yup.array().when("villanustre", {
			is: true,
			then: (schema) =>
				schema.test("al-menos-uno", "Cargue al menos un salario de actividad con su fecha", (l) =>
					(l || []).some((x: any) => x && x.fecha && Number(x.importe) > 0),
				),
			otherwise: (schema) => schema.notRequired(),
		}),
	}),

	// Step 5 — Tasa de interés de sentencia
	Yup.object({
		tasaInteresSentencia: Yup.string().required("Seleccione una tasa de interés de sentencia"),
	}),
];

export default validationSchema;
