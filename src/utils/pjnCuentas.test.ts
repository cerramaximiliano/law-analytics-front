import { aplicarFiltros, opcionesDe, SIN_DATO } from "utils/filtrosPorCampo";
import { campoCuentaPjn, cuentasDeCarpeta, nombrarCuentasPjn, SIN_CUENTA_PJN, tieneOpcionCuentaPjn } from "utils/pjnCuentas";

const abogado = (id?: string | null) => ({ u1: "Ana Pérez", u2: "Luis Gómez" }[String(id)] || null);

describe("cuentas del PJN de una carpeta", () => {
	test("el nombre es el abogado titular, con la etiqueta si es distinta", () => {
		const r = nombrarCuentasPjn(
			[
				{ id: "c1", abogadoUserId: "u1", etiqueta: "Estudio centro" },
				{ id: "c2", abogadoUserId: "u2", etiqueta: "luis gómez" },
				{ id: "c3", etiqueta: "Cuenta vieja" },
				{ id: "c4", cuil: "20-12345678-6" },
				{ id: "c5" },
			],
			abogado,
		);
		expect(r.map((c) => c.nombre)).toEqual(["Ana Pérez · Estudio centro", "Luis Gómez", "Cuenta vieja", "20-12345678-6", "Cuenta 5"]);
	});

	test("dos cuentas del mismo abogado se distinguen por el CUIL", () => {
		const r = nombrarCuentasPjn(
			[
				{ id: "c1", abogadoUserId: "u1", cuil: "20-11111111-1" },
				{ id: "c2", abogadoUserId: "u1", cuil: "27-22222222-2" },
			],
			abogado,
		);
		expect(r.map((c) => c.nombre)).toEqual(["Ana Pérez (20-11111111-1)", "Ana Pérez (27-22222222-2)"]);
	});

	const cuentas = [
		{ id: "c1", nombre: "Ana Pérez" },
		{ id: "c2", nombre: "Luis Gómez" },
	];
	const carpetas = [
		{ _id: "a", credentialIds: ["c1"] },
		{ _id: "b", credentialIds: ["c2", "c1"] },
		{ _id: "c", credentialIds: ["borrada"] },
		{ _id: "d" },
	];

	test("una carpeta lleva las cuentas que la cubren; las que ya no existen no cuentan", () => {
		expect(carpetas.map((f) => cuentasDeCarpeta(f, cuentas))).toEqual([["Ana Pérez"], ["Ana Pérez", "Luis Gómez"], [], []]);
		expect(cuentasDeCarpeta(null, cuentas)).toEqual([]);
	});

	test("el filtro ofrece cada cuenta con su cantidad y deja pasar las carpetas de la elegida", () => {
		const campo = campoCuentaPjn(cuentas);
		expect(opcionesDe(campo, carpetas).map((o) => [o.label, o.cantidad])).toEqual([
			["Ana Pérez", 2],
			["Luis Gómez", 1],
			["(Sin dato)", 2],
		]);
		expect(aplicarFiltros(carpetas, [campo], { cuentaPjn: ["luis gomez"] }).map((f) => f._id)).toEqual(["b"]);
		expect(aplicarFiltros(carpetas, [campo], { cuentaPjn: [SIN_DATO] }).map((f) => f._id)).toEqual(["c", "d"]);
	});

	test("las causas del PJN sin cuenta vigente tienen su propia opción, al final; las manuales no entran", () => {
		const campo = campoCuentaPjn(cuentas);
		const lista = [
			{ _id: "a", pjn: true, credentialIds: ["c2"] },
			{ _id: "b", pjn: true, credentialIds: ["c2", "c1"] },
			{ _id: "porNumero", pjn: true },
			{ _id: "cuentaBorrada", pjn: true, credentialIds: ["borrada"] },
			{ _id: "manual" },
			{ _id: "scba", scba: true, credentialIds: ["credScba"] },
		];
		const delFiltro = lista.filter((f) => tieneOpcionCuentaPjn(f, cuentas));
		expect(delFiltro.map((f) => f._id)).toEqual(["a", "b", "porNumero", "cuentaBorrada"]);
		expect(opcionesDe(campo, delFiltro).map((o) => [o.label, o.cantidad])).toEqual([
			["Ana Pérez", 1],
			["Luis Gómez", 2],
			[SIN_CUENTA_PJN, 2],
		]);
		const sin = opcionesDe(campo, delFiltro)[2].valor;
		expect(aplicarFiltros(lista, [campo], { cuentaPjn: [sin] }).map((f) => f._id)).toEqual(["porNumero", "cuentaBorrada"]);
		// Una causa compartida aparece al elegir cualquiera de sus dos cuentas.
		expect(aplicarFiltros(lista, [campo], { cuentaPjn: ["ana perez"] }).map((f) => f._id)).toEqual(["b"]);
		expect(aplicarFiltros(lista, [campo], { cuentaPjn: ["luis gomez"] }).map((f) => f._id)).toEqual(["a", "b"]);
	});
});
