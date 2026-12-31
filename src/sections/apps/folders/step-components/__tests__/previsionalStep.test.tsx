import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Formik } from "formik";
import PrevisionalStep from "../previsionalStep";

let equipo: any = { isTeamMode: false, activeTeam: null, canEditResponsables: false };
vi.mock("contexts/TeamContext", () => ({ useTeam: () => equipo }));
let pack: any = null;
let cuilRespuesta: any = { vinculado: false };
vi.mock("api/anses", () => ({
	getPrevisionalPack: () => (pack ? Promise.resolve(pack) : Promise.reject(new Error("sin pack"))),
	consultarCuilAnses: () => Promise.resolve(cuilRespuesta),
}));
vi.mock("pages/apps/folders/details/tabParams", () => ({ enlaceEtapaPrevia: (id: string) => `/carpeta/${id}` }));
vi.mock("assets/images/logos/logo_anses_icono.svg", () => ({ default: "anses.svg" }));
vi.mock("utils/teamAssignees", () => ({
	getTeamAssignees: () => [
		{ id: "m1", name: "Secretaria Uno", initials: "SU", isOwner: false },
		{ id: "m2", name: "Procurador Dos", initials: "PD", isOwner: false },
	],
}));

const montar = (values: any = {}, sugerirAnses = false) =>
	render(
		<Formik initialValues={values} onSubmit={() => {}}>
			<PrevisionalStep sugerirAnses={sugerirAnses} />
		</Formik>,
	);

describe("paso «Etapa previa» del alta", () => {
	it("ofrece las opciones de Información General y nada abierto en una cuenta no previsional", async () => {
		pack = null;
		montar();
		expect(screen.getByText("¿Qué hubo antes del juicio?")).toBeTruthy();
		expect(screen.getByTestId("alta-etapa-mediacion")).toBeTruthy();
		expect(screen.getByTestId("alta-etapa-manual")).toBeTruthy();
		// Sin Pack Previsional a la venta ni activo, Mi ANSES no se ofrece.
		expect(screen.queryByTestId("alta-etapa-miAnses")).toBeNull();
		expect(screen.queryByTestId("alta-mediacion")).toBeNull();
		expect(screen.queryByTestId("alta-anses-manual")).toBeNull();
		fireEvent.click(screen.getByTestId("alta-etapa-mediacion"));
		await waitFor(() => expect(screen.getByTestId("alta-mediacion")).toBeTruthy());
		expect(screen.getByText("Mediador")).toBeTruthy();
	});

	it("con el pack activo, Mi ANSES pide CUIL, clave y autorización", async () => {
		pack = { activo: true, enVenta: true, maxClientes: 10, usados: 2, disponibles: 8, clientesPorBloque: 10 };
		montar();
		const boton = await screen.findByTestId("alta-etapa-miAnses");
		fireEvent.click(boton);
		await waitFor(() => expect(screen.getByTestId("alta-mi-anses")).toBeTruthy());
		expect(screen.getByText("CUIL del cliente")).toBeTruthy();
		expect(screen.getByText("Clave de la Seguridad Social")).toBeTruthy();
		expect(screen.getByText(/El titular me autorizó/)).toBeTruthy();
	});

	it("sin lugar en el pack, Mi ANSES queda sin campos y marcado como no disponible para validar", async () => {
		pack = { activo: true, enVenta: true, maxClientes: 10, usados: 10, disponibles: 0, clientesPorBloque: 10 };
		let valores: any = null;
		render(
			<Formik initialValues={{ etapa: { miAnses: true } }} onSubmit={() => {}}>
				{(f) => {
					valores = f.values;
					return <PrevisionalStep sugerirAnses={false} />;
				}}
			</Formik>,
		);
		await waitFor(() => expect(screen.getByText(/Ya vinculaste los 10 clientes/)).toBeTruthy());
		expect(screen.queryByText("CUIL del cliente")).toBeNull();
		expect(valores.miAnsesAlta.habilitado).toBe(false);
	});

	it("con lugar, Mi ANSES queda habilitado para validar", async () => {
		pack = { activo: true, enVenta: true, maxClientes: 10, usados: 2, disponibles: 8, clientesPorBloque: 10 };
		let valores: any = null;
		render(
			<Formik initialValues={{ etapa: { miAnses: true } }} onSubmit={() => {}}>
				{(f) => {
					valores = f.values;
					return <PrevisionalStep sugerirAnses={false} />;
				}}
			</Formik>,
		);
		await waitFor(() => expect(valores.miAnsesAlta?.habilitado).toBe(true));
	});

	it("el CUIL de Mi ANSES no acepta texto y avisa si está mal", async () => {
		pack = { activo: true, enVenta: true, maxClientes: 10, usados: 2, disponibles: 8, clientesPorBloque: 10 };
		let valores: any = null;
		render(
			<Formik initialValues={{ etapa: { miAnses: true } }} onSubmit={() => {}}>
				{(f) => {
					valores = f.values;
					return <PrevisionalStep sugerirAnses={false} />;
				}}
			</Formik>,
		);
		const campo = (await screen.findByTestId("alta-miAnsesAlta.cuil")) as HTMLInputElement;
		fireEvent.change(campo, { target: { value: "cualquier texto" } });
		await waitFor(() => expect(valores.miAnsesAlta.cuil).toBe(""));
		fireEvent.change(campo, { target: { value: "2012345" } });
		await waitFor(() => expect(valores.miAnsesAlta.cuil).toBe("20-12345"));
		fireEvent.blur(campo);
		await waitFor(() => expect(screen.getByText(/Faltan números/)).toBeTruthy());
		fireEvent.change(campo, { target: { value: "20123456780" } });
		await waitFor(() => expect(screen.getByText(/El CUIL no es válido/)).toBeTruthy());
		fireEvent.change(campo, { target: { value: "20123456786" } });
		await waitFor(() => expect(valores.miAnsesAlta.cuil).toBe("20-12345678-6"));
		expect(screen.queryByText(/El CUIL no es válido/)).toBeNull();
	});

	it("muestra datos del caso, beneficio y expediente en una sola pantalla", () => {
		pack = null;
		montar({ etapa: { manual: true }, previsional: { caso: { cuil: "20123456786" } } });
		expect(screen.getByTestId("alta-anses-manual")).toBeTruthy();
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

	it("avisa en el momento si el CUIL ya está vinculado en otra carpeta y ofrece abrirla", async () => {
		pack = { activo: true, enVenta: true, maxClientes: 10, usados: 2, disponibles: 8, clientesPorBloque: 10 };
		cuilRespuesta = {
			vinculado: true,
			carpeta: { folderId: "f1", folderName: "Uno" },
			message: "Ese CUIL ya está vinculado a Mi ANSES en la carpeta «Uno».",
		};
		let valores: any = null;
		render(
			<Formik initialValues={{ etapa: { miAnses: true } }} onSubmit={() => {}}>
				{(f) => {
					valores = f.values;
					return <PrevisionalStep sugerirAnses={false} />;
				}}
			</Formik>,
		);
		const campo = (await screen.findByTestId("alta-miAnsesAlta.cuil")) as HTMLInputElement;
		fireEvent.change(campo, { target: { value: "20123456786" } });
		await waitFor(() => expect(screen.getByText(/ya está vinculado a Mi ANSES en la carpeta «Uno»/)).toBeTruthy());
		expect(screen.getByTestId("alta-cuil-repetido-carpeta").getAttribute("href")).toBe("/carpeta/f1");
		expect(valores.miAnsesAlta.yaVinculado.cuil).toBe("20123456786");
		cuilRespuesta = { vinculado: false };
	});
});
