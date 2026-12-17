import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Formik } from "formik";
import PrevisionalStep from "../previsionalStep";

let equipo: any = { isTeamMode: false, activeTeam: null, canEditResponsables: false };
vi.mock("contexts/TeamContext", () => ({ useTeam: () => equipo }));
vi.mock("utils/teamAssignees", () => ({
	getTeamAssignees: () => [
		{ id: "m1", name: "Secretaria Uno", initials: "SU", isOwner: false },
		{ id: "m2", name: "Procurador Dos", initials: "PD", isOwner: false },
	],
}));

const montar = (values: any = {}) =>
	render(
		<Formik initialValues={values} onSubmit={() => {}}>
			<PrevisionalStep />
		</Formik>,
	);

describe("paso «Datos previsionales» del alta", () => {
	it("muestra datos del caso, beneficio y expediente en una sola pantalla", () => {
		montar({ previsional: { caso: { cuil: "20123456786" } } });
		expect(screen.getByText("Caso, expediente de ANSES y beneficio")).toBeTruthy();
		for (const t of [
			"Tipo de proceso",
			"Ley aplicable",
			"Referente",
			"DNI",
			"CUIL",
			"Número de beneficio",
			"Número de expediente",
			"Tipo de trámite",
			"Fecha de inicio",
		]) {
			expect(screen.getByText(t)).toBeTruthy();
		}
		expect((screen.getByTestId("alta-previsional.caso.cuil") as HTMLInputElement).value).toBe("20123456786");
	});

	it("sin equipo o sin permiso no ofrece elegir responsable", () => {
		equipo = { isTeamMode: true, activeTeam: {}, canEditResponsables: false };
		montar();
		expect(screen.queryByTestId("alta-responsables")).toBeNull();
	});

	it("el titular o un administrador elige el responsable", () => {
		equipo = { isTeamMode: true, activeTeam: {}, canEditResponsables: true };
		montar({ responsablesAlta: ["m2"] });
		expect(screen.getByTestId("alta-responsables")).toBeTruthy();
		expect(screen.getByText("Procurador Dos")).toBeTruthy();
	});
});
