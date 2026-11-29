// @vitest-environment jsdom
// Paso de movilidad del retroactivo: los criterios judiciales se tildan con su período fijo y no se pueden pisar.
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Formik } from "formik";
import ThirdForm from "./third";
import formModel from "./formModel/previsionalFormModel";

vi.mock("utils/axios", () => ({ default: { post: vi.fn(), get: vi.fn() } }));
vi.mock("components/UI/DateInputField", () => ({ default: () => null }));
vi.mock("components/UI/NumberField", () => ({ default: () => null }));

afterEach(cleanup);

const G = "aumentos_generales_anses";
let valores: any;
const Espia = ({ values }: { values: any }) => {
	valores = values;
	return null;
};
const montar = (criteriosMovilidad: any[]) =>
	render(
		<Formik initialValues={{ haberReclamadoAl: "01/12/2019", criteriosMovilidad }} onSubmit={() => {}}>
			{({ values }) => (
				<>
					<Espia values={values} />
					<ThirdForm formField={(formModel as any).formField} />
				</>
			)}
		</Formik>,
	);
const casilla = (texto: RegExp) => screen.getByRole("checkbox", { name: texto }) as HTMLInputElement;
const indices = () => valores.criteriosMovilidad.map((c: any) => c.indiceMovilidad);

describe("paso de movilidad: criterios con período fijo", { timeout: 60000 }, () => {
	it("tildar un criterio arma los tramos con aumentos generales alrededor, y bloquea los que se pisan", () => {
		montar([{ indiceMovilidad: G, fechaDesde: "01/12/2019" }]);
		fireEvent.click(screen.getByRole("button", { name: /la combinación criterio por criterio/ }));
		// Amayo no se ofrece sin la ley 27.426 hasta 3/2024
		expect(casilla(/y la diferencia de enero-marzo/).disabled).toBe(true);
		fireEvent.click(casilla(/Ley 27.426 \(70 % IPC/));
		fireEvent.click(casilla(/y la diferencia de enero-marzo/));
		expect(valores.criteriosMovilidad).toEqual([
			{ indiceMovilidad: G, fechaDesde: "01/12/2019" },
			{ indiceMovilidad: "ley_27426_diferido_6_meses", fechaDesde: "01/02/2021" },
			{ indiceMovilidad: "amayo_art4_dnu_27426_junio_y_diferencia", fechaDesde: "01/04/2024" },
			{ indiceMovilidad: G, fechaDesde: "01/07/2024" },
		]);
		expect(casilla(/IPC de octubre-diciembre de 2023/).disabled).toBe(true);
		expect(casilla(/Aumentos del art. 4 del DNU 274\/24 y, en junio, además el 45,88 % de/).disabled).toBe(true);
		expect(casilla(/Empalme en julio de 2024/).disabled).toBe(true);
		expect(casilla(/IPC trimestral con tres meses de atraso/).disabled).toBe(true);
		expect(casilla(/Índice de salarios del INDEC/).disabled).toBe(true); // anterior al haber inicial
		expect(casilla(/Recomposición por la movilidad suspendida/).disabled).toBe(false);
		// destildar la ley 27.426 se lleva a Amayo: todo vuelve a aumentos generales
		fireEvent.click(casilla(/Ley 27.426 \(70 % IPC/));
		expect(indices()).toEqual([G]);
	});

	it("un patrón deja tildados sus criterios", () => {
		montar([{ indiceMovilidad: G, fechaDesde: "01/12/2019" }]);
		fireEvent.click(screen.getByRole("button", { name: /la combinación criterio por criterio/ }));
		fireEvent.click(screen.getAllByText(/Amayo/)[0]);
		expect(casilla(/Recomposición por la movilidad suspendida/).checked).toBe(true);
		expect(casilla(/Ley 27.426 \(70 % IPC/).checked).toBe(true);
		expect(casilla(/y la diferencia de enero-marzo/).checked).toBe(true);
	});

	it("tramos cargados a mano con el editor anterior se conservan y se avisa", () => {
		const aMano = [
			{ indiceMovilidad: G, fechaDesde: "01/12/2019" },
			{ indiceMovilidad: "ley_27426_diferido_6_meses", fechaDesde: "01/06/2022" },
			{ indiceMovilidad: G, fechaDesde: "01/01/2023" },
		];
		montar(aMano);
		expect(screen.getByText(/Se conservan tal cual/)).toBeTruthy();
		expect(valores.criteriosMovilidad).toEqual(aMano);
	});
});
