import { describe, expect, test } from "vitest";
import { falloDeCriterios, tramosACriterios } from "./fallosMovilidad";

// Badaro, Fer. Pastor y Marquez (catálogo de BlueCorp, ya traducido a criterios del hub)
const badaro = {
	id: "badaro-fer-pastor-y-marquez",
	nombre: "Badaro, Fer. Pastor y Marquez",
	tribunal: null,
	soportado: true,
	tramos: [
		{ indiceMovilidad: "aumentos_generales_anses", hasta: "2001-12" },
		{ indiceMovilidad: "badaro_isal", hasta: "2006-12" },
		{ indiceMovilidad: "aumentos_generales_anses", hasta: "2017-12" },
		{ indiceMovilidad: "aumento_marzo_2018_ley_26417", porcentaje: 14, hasta: "2018-06" },
		{ indiceMovilidad: "aumentos_generales_anses", hasta: "2019-12" },
		{ indiceMovilidad: "marquez_ley_27551_2020", hasta: "2020-12" },
		{ indiceMovilidad: "aumentos_generales_anses" },
	],
};

describe("fallos de movilidad del catálogo", () => {
	test("los tramos empiezan en el haber inicial y cada uno el mes siguiente al fin del anterior, como el hub", () => {
		expect(tramosACriterios(badaro.tramos, "15/08/2004")).toEqual([
			{ indiceMovilidad: "badaro_isal", fechaDesde: "15/08/2004" },
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/01/2007" },
			{ indiceMovilidad: "aumento_marzo_2018_ley_26417", fechaDesde: "01/01/2018", porcentaje: 14 },
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/07/2018" },
			{ indiceMovilidad: "marquez_ley_27551_2020", fechaDesde: "01/01/2020" },
			{ indiceMovilidad: "aumentos_generales_anses", fechaDesde: "01/01/2021" },
		]);
	});

	test("reconoce el fallo a partir de los tramos del formulario", () => {
		const criterios = tramosACriterios(badaro.tramos, "15/08/2004");
		expect(falloDeCriterios([badaro], criterios, "15/08/2004")?.id).toBe(badaro.id);
		expect(falloDeCriterios([badaro], criterios.slice(1), "15/08/2004")).toBeNull();
	});
});
