import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const lector = vi.hoisted(() => ({ disponible: vi.fn(), iniciar: vi.fn(), consultar: vi.fn() }));
vi.mock("services/prpaLectorService", async (original) => ({
	...(await original<typeof import("services/prpaLectorService")>()),
	lectorPrpaDisponible: lector.disponible,
	iniciarLecturaPrpa: lector.iniciar,
	consultarLecturaPrpa: lector.consultar,
}));

import ImportarPrpa from "./ImportarPrpa";

const HOJA = {
	estado: "revisar",
	prestacion: "jubilacion",
	tipoPrestacionImpreso: "PBU/PC/PAP",
	moratoria: false,
	fechas: { fad: "2017-03-30", cese: "2017-03-30", solicitud: null, alta: null, acuerdo: null, fechaInicialPago: null },
	periodoPromedio: { desde: "2007-04", hasta: "2017-03" },
	remuneraciones: [{ periodo: "2017-03", importe: 100, moneda: "pesos", revisar: true }],
	autonomos: [],
	servicios: null,
	impresos: {},
	controles: [{ control: "Suma de remuneraciones", cierra: false, suma: 100, impreso: 120 }],
	filas: { leidas: 1, esperadas: 120, cubiertas: 1, aRevisar: 1, mesesSinLeer: ["2007-04"] },
	faltantes: ["sumaDep", "servicios"],
};
const archivo = () => new File(["%PDF-1.4"], "constancia.pdf", { type: "application/pdf" });

async function abrirYElegir() {
	fireEvent.click(await screen.findByTestId("hc-leer-prpa"));
	fireEvent.change(await screen.findByTestId("hc-prpa-archivos"), { target: { files: [archivo()] } });
	fireEvent.click(screen.getByTestId("hc-prpa-leer"));
}

describe("ImportarPrpa", () => {
	beforeEach(() => {
		Object.values(lector).forEach((f) => f.mockReset());
		lector.disponible.mockResolvedValue({ disponible: true, maxArchivos: 12, maxMB: 30 });
	});

	it("sin lector disponible no muestra el botón", async () => {
		lector.disponible.mockResolvedValue({ disponible: false, maxArchivos: 12, maxMB: 30 });
		const { container } = render(<ImportarPrpa onCargar={vi.fn()} />);
		await waitFor(() => expect(lector.disponible).toHaveBeenCalled());
		expect(container.querySelector('[data-testid="hc-leer-prpa"]')).toBeNull();
	});

	it("sube, espera la lectura, muestra qué no cierra y carga recién cuando el usuario lo confirma", async () => {
		lector.iniciar.mockResolvedValue({ id: "l1", estado: "en_espera", paginas: 4, posicion: 2 });
		lector.consultar
			.mockResolvedValueOnce({ id: "l1", estado: "leyendo", paginas: 4 })
			.mockResolvedValue({ id: "l1", estado: "lista", paginas: 4, encontrada: true, hojas: [HOJA] });
		const onCargar = vi.fn();
		render(<ImportarPrpa onCargar={onCargar} hayDatos cadaMs={5} />);
		await abrirYElegir();
		expect(await screen.findByTestId("hc-prpa-resultado")).toBeTruthy();
		expect(lector.iniciar.mock.calls[0][0][0].name).toBe("constancia.pdf");
		expect(lector.consultar).toHaveBeenCalledTimes(2);
		expect(screen.getByText(/no cierra con los totales/)).toBeTruthy();
		expect(screen.getByText(/Suma de remuneraciones/)).toBeTruthy();
		// en producción solo se cargan las remuneraciones: lo demás de la constancia ni se informa ni se vuelca
		expect(screen.queryByText(/No se leyeron los tiempos de servicio/)).toBeNull();
		expect(screen.getByText(/se reemplazan las remuneraciones/)).toBeTruthy();
		expect(onCargar).not.toHaveBeenCalled();
		fireEvent.click(screen.getByTestId("hc-prpa-cargar"));
		expect(onCargar).toHaveBeenCalledTimes(1);
		const [carga] = onCargar.mock.calls[0];
		expect(carga.alcance).toBe("remuneraciones");
		expect(Object.keys(carga.valores)).toEqual(["remuneraciones"]);
		expect(carga.filasARevisar).toEqual(["03/2017"]);
		expect(carga.mesesSinLeer).toEqual(["04/2007"]);
	});

	it("si no se encuentra la constancia o la lectura falla, lo dice y no carga nada", async () => {
		lector.iniciar.mockResolvedValue({ id: "l2", estado: "leyendo", paginas: 2 });
		lector.consultar.mockResolvedValue({ id: "l2", estado: "lista", encontrada: false, hojas: [] });
		const onCargar = vi.fn();
		render(<ImportarPrpa onCargar={onCargar} cadaMs={5} />);
		await abrirYElegir();
		expect(await screen.findByText(/No encontramos la constancia/)).toBeTruthy();
		lector.iniciar.mockRejectedValue({ response: { data: { message: "Hay varias lecturas en curso. Probá de nuevo en unos minutos." } } });
		fireEvent.click(screen.getByTestId("hc-prpa-leer"));
		expect(await screen.findByText(/Hay varias lecturas en curso/)).toBeTruthy();
		expect(onCargar).not.toHaveBeenCalled();
	});
});
