/**
 * «Etapa previa» (Información General): un formulario recién agregado (Mi ANSES o carga manual) que se cierra sin
 * guardar, o que se deja al cambiar de sección, vuelve al estado inicial con las dos tarjetas; no se reabre al volver.
 */
import { render, screen, fireEvent } from "@testing-library/react";
import InfoTabsVertical from "../components/InfoTabsVertical";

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
	test.each([
		["anses", "Agregar trámite en ANSES"],
		["manual", "ANSES carga manual"],
	])("%s: cerrar sin guardar vuelve a las dos tarjetas", (nombre, boton) => {
		armar();
		irA(/Etapa previa/);
		expect(screen.getByTestId("etapa-previa-vacia")).toBeInTheDocument();
		fireEvent.click(screen.getByRole("button", { name: boton }));
		expect(screen.getByTestId(`form-${nombre}`)).toBeInTheDocument();
		fireEvent.click(screen.getByText(`Cerrar ${nombre}`));
		expect(screen.queryByTestId(`seccion-${nombre}`)).not.toBeInTheDocument();
		expect(screen.getByTestId("etapa-previa-vacia")).toBeInTheDocument();
	});

	test.each([
		["anses", "Agregar trámite en ANSES"],
		["manual", "ANSES carga manual"],
	])("%s: irse a otra sección y volver no reabre el formulario", (nombre, boton) => {
		armar();
		irA(/Etapa previa/);
		fireEvent.click(screen.getByRole("button", { name: boton }));
		expect(screen.getByTestId(`form-${nombre}`)).toBeInTheDocument();
		irA(/Datos básicos/);
		irA(/Etapa previa/);
		expect(screen.queryByTestId(`form-${nombre}`)).not.toBeInTheDocument();
		expect(screen.getByTestId("etapa-previa-vacia")).toBeInTheDocument();
	});
});
