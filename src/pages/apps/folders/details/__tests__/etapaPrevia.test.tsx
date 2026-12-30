/**
 * «Etapa previa» (Información General): el formulario de Mi ANSES recién agregado que se cierra sin guardar, o que se
 * deja al cambiar de sección, vuelve al estado inicial con las dos tarjetas. La carga manual muestra su bloque entero.
 */
import { render, screen, fireEvent } from "@testing-library/react";
import InfoTabsVertical from "../components/InfoTabsVertical";
import { AnsesManual } from "../components/AnsesManual";

type Fake = { abrirAlMontar?: boolean; alCerrarSinGuardar?: () => void; nombre: string };
const Formulario = ({ abrirAlMontar, alCerrarSinGuardar, nombre }: Fake) => (
	<div data-testid={`seccion-${nombre}`}>
		{abrirAlMontar && (
			<div data-testid={`form-${nombre}`}>
				<button onClick={alCerrarSinGuardar}>Cerrar {nombre}</button>
			</div>
		)}
	</div>
);

const armar = () =>
	render(
		<InfoTabsVertical
			folderData={{ status: "Nueva" }}
			basicDataComponent={<div>datos básicos</div>}
			mediationDataComponent={<div>mediación</div>}
			judicialDataComponent={<div>judicial</div>}
			ansesComponent={<Formulario nombre="anses" />}
			ansesManualComponent={<Formulario nombre="manual" />}
			conAnsesManual={false}
		/>,
	);

const irA = (seccion: RegExp) => fireEvent.click(screen.getAllByRole("tab").find((t) => seccion.test(t.textContent || ""))!);

describe("Etapa previa: formularios recién agregados", () => {
	test("anses: cerrar sin guardar vuelve a las dos tarjetas", () => {
		armar();
		irA(/Etapa previa/);
		expect(screen.getByTestId("etapa-previa-vacia")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: "Agregar trámite en ANSES" }));
		expect(screen.getByTestId("form-anses")).toBeInTheDocument();
		fireEvent.click(screen.getByText("Cerrar anses"));
		expect(screen.queryByTestId("seccion-anses")).not.toBeInTheDocument();
		expect(screen.getByTestId("etapa-previa-vacia")).toBeInTheDocument();
	});

	test("anses: irse a otra sección y volver no reabre el formulario", () => {
		armar();
		irA(/Etapa previa/);
		fireEvent.click(screen.getByRole("button", { name: "Agregar trámite en ANSES" }));
		expect(screen.getByTestId("form-anses")).toBeInTheDocument();
		irA(/Datos básicos/);
		irA(/Etapa previa/);
		expect(screen.queryByTestId("form-anses")).not.toBeInTheDocument();
		expect(screen.getByTestId("etapa-previa-vacia")).toBeInTheDocument();
	});
});

// 30/12/2026 (Estudio FS Abogados): la carga manual abría directo el formulario de expediente y, al cerrarlo, escondía el
// bloque; en una carpeta sin nada cargado no había cómo llegar al referente ni al beneficio.
describe("Etapa previa: ANSES carga manual en una carpeta sin datos", () => {
	test("muestra el bloque sin abrir ningún formulario", () => {
		armar();
		irA(/Etapa previa/);
		fireEvent.click(screen.getByRole("button", { name: "ANSES carga manual" }));
		expect(screen.getByTestId("seccion-manual")).toBeInTheDocument();
		expect(screen.queryByTestId("form-manual")).not.toBeInTheDocument();
		expect(screen.queryByTestId("etapa-previa-vacia")).not.toBeInTheDocument();
	});

	test("con el bloque real: se pueden completar los datos del caso o agregar un beneficio", () => {
		render(
			<InfoTabsVertical
				folderData={{ status: "Nueva" }}
				basicDataComponent={<div>datos básicos</div>}
				mediationDataComponent={<div>mediación</div>}
				judicialDataComponent={<div>judicial</div>}
				ansesManualComponent={<AnsesManual folderId="f1" data={{ expedientes: [], beneficios: [] }} onCambio={() => undefined} />}
				conAnsesManual={false}
			/>,
		);
		irA(/Etapa previa/);
		fireEvent.click(screen.getByRole("button", { name: "ANSES carga manual" }));
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		expect(screen.getByTestId("datos-caso-editar")).toHaveTextContent("Completar");
		expect(screen.getByRole("button", { name: "Beneficio" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Expediente" })).toBeInTheDocument();
		fireEvent.click(screen.getByTestId("datos-caso-editar"));
		expect(screen.getByLabelText("Referente")).toBeInTheDocument();
	});

	test("irse a otra sección sin cargar nada vuelve a las dos tarjetas", () => {
		armar();
		irA(/Etapa previa/);
		fireEvent.click(screen.getByRole("button", { name: "ANSES carga manual" }));
		irA(/Datos básicos/);
		irA(/Etapa previa/);
		expect(screen.queryByTestId("seccion-manual")).not.toBeInTheDocument();
		expect(screen.getByTestId("etapa-previa-vacia")).toBeInTheDocument();
	});
});
