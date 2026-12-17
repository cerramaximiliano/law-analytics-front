// @vitest-environment jsdom
// Paso de movilidad del retroactivo: los fallos del catálogo del hub (los mismos que el haber reajustado) arman la cadena
// de índices completa, y la cadena se puede editar tramo por tramo con cualquier criterio del motor.
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Formik } from "formik";
import ThirdForm from "./third";
import formModel from "./formModel/previsionalFormModel";

const catalogo = {
	criterios: [
		{ value: "aumentos_generales_anses", label: "Aumentos generales ANSES por movilidad" },
		{ value: "dolar_mayorista_bcra", label: "Dólar mayorista (BCRA)" },
	],
	fallos: [
		{
			id: "benedetti",
			nombre: "Benedetti",
			tribunal: "Sala 3",
			soportado: true,
			tramos: [
				{ indiceMovilidad: "sin_movilidad", hasta: "1995-12" },
				{ indiceMovilidad: "aumentos_generales_anses", hasta: "2001-12" },
				{ indiceMovilidad: "dolar_mayorista_bcra" },
			],
		},
		{ id: "rua-a-hector", nombre: "Rúa, A. Héctor", tribunal: "Sala 1", soportado: false, tramos: [] },
	],
};
vi.mock("utils/axios", () => ({ default: { post: vi.fn(), get: vi.fn(async () => ({ data: { success: true, ...catalogo } })) } }));
vi.mock("components/UI/DateInputField", () => ({ default: () => null }));
vi.mock("components/UI/NumberField", () => ({ default: () => null }));

afterEach(cleanup);

let valores: any;
const Espia = ({ values }: { values: any }) => {
	valores = values;
	return null;
};
const montar = () =>
	render(
		<Formik
			initialValues={{
				haberReclamadoAl: "01/03/1994",
				criteriosMovilidad: [{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/03/1994" }],
			}}
			onSubmit={() => {}}
		>
			{({ values }) => (
				<>
					<Espia values={values} />
					<ThirdForm formField={(formModel as any).formField} />
				</>
			)}
		</Formik>,
	);

describe("paso de movilidad: fallos del catálogo", { timeout: 60000 }, () => {
	it("elegir un fallo arma sus tramos desde el haber inicial y lo nombra; los que el motor no calcula no se ofrecen", async () => {
		montar();
		const buscador = await screen.findByPlaceholderText(/Buscar un fallo/);
		fireEvent.mouseDown(buscador);
		expect(screen.queryByText(/Rúa/)).toBeNull();
		fireEvent.click(screen.getByText("Benedetti — Sala 3"));
		expect(valores.criteriosMovilidad).toEqual([
			{ indiceMovilidad: "sin_movilidad", fechaDesde: "01/03/1994" },
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/01/1996" },
			{ indiceMovilidad: "dolar_mayorista_bcra", fechaDesde: "01/01/2002" },
		]);
		await waitFor(() => expect(screen.getByText(/Movilidad del fallo «Benedetti»/)).toBeTruthy());
	});

	it("la cadena tramo por tramo agrega y quita tramos con cualquier criterio del motor", async () => {
		montar();
		fireEvent.click(await screen.findByRole("button", { name: /la cadena de índices tramo por tramo/ }));
		fireEvent.click(screen.getByRole("button", { name: /Agregar un tramo/ }));
		expect(valores.criteriosMovilidad).toHaveLength(2);
		fireEvent.click(screen.getAllByRole("button", { name: "Quitar el tramo" })[1]);
		expect(valores.criteriosMovilidad).toHaveLength(1);
	});
});
