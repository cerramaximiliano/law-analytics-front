// @vitest-environment jsdom
// Un error ya mostrado se va apenas el usuario corrige el valor, sin esperar al próximo «Siguiente».
import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Formik, Form, useFormikContext } from "formik";
import * as Yup from "yup";
import RevalidarAlCorregir from "./RevalidarAlCorregir";

afterEach(cleanup);

const esquema = Yup.object({ porcentaje: Yup.number().max(100, "Entre 0 y 100").required("Falta") });

// Campo que, como NumberField y DateInputField, cambia el valor con setFieldValue y no avisa el blur.
const Campo = () => {
	const { values, errors, touched, setFieldValue } = useFormikContext<any>();
	return (
		<>
			<input aria-label="porcentaje" value={values.porcentaje} onChange={(e) => setFieldValue("porcentaje", e.target.value)} />
			{touched.porcentaje && errors.porcentaje ? <span role="alert">{String(errors.porcentaje)}</span> : null}
		</>
	);
};

const montar = (conRevalidar: boolean) =>
	render(
		<Formik initialValues={{ porcentaje: "170" }} validationSchema={esquema} validateOnChange={false} onSubmit={() => {}}>
			<Form>
				{conRevalidar ? <RevalidarAlCorregir /> : null}
				<Campo />
				<button type="submit">Siguiente</button>
			</Form>
		</Formik>,
	);

describe("RevalidarAlCorregir", () => {
	it("borra el error al corregir el valor", async () => {
		montar(true);
		fireEvent.click(screen.getByText("Siguiente"));
		await screen.findByRole("alert");
		fireEvent.change(screen.getByLabelText("porcentaje"), { target: { value: "70" } });
		await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
	});

	it("actualiza el mensaje si el valor sigue mal", async () => {
		montar(true);
		fireEvent.click(screen.getByText("Siguiente"));
		await screen.findByText("Entre 0 y 100");
		fireEvent.change(screen.getByLabelText("porcentaje"), { target: { value: "" } });
		await screen.findByText("Falta");
	});

	it("no marca nada antes del primer «Siguiente»", async () => {
		montar(true);
		fireEvent.change(screen.getByLabelText("porcentaje"), { target: { value: "180" } });
		await new Promise((r) => setTimeout(r, 50));
		expect(screen.queryByRole("alert")).toBeNull();
	});

	it("sin el componente el error queda (el problema que se corrige)", async () => {
		montar(false);
		fireEvent.click(screen.getByText("Siguiente"));
		await screen.findByRole("alert");
		fireEvent.change(screen.getByLabelText("porcentaje"), { target: { value: "70" } });
		await new Promise((r) => setTimeout(r, 50));
		expect(screen.queryByRole("alert")).not.toBeNull();
	});
});
