// De la constancia PRPA leída a los campos del formulario del haber de caja. Solo pasa lo leído: no corrige ni completa.
import type { HojaPrpa } from "services/prpaLectorService";
import { HaberCajaValues, TiempoTexto, nuevaFilaAutonomo, nuevaFilaRemuneracion } from "./haberCajaFormModel";

const mesTexto = (p?: string | null) => (p && /^\d{4}-\d{2}/.test(p) ? `${p.slice(5, 7)}/${p.slice(0, 4)}` : "");
const importeTexto = (n: number | null) => (n === null || !Number.isFinite(n) ? "" : String(n).replace(".", ","));
const tiempo = (t?: { a: number; m: number; d: number }): TiempoTexto => ({
	a: t?.a ? String(t.a) : "",
	m: t?.m ? String(t.m) : "",
	d: t?.d ? String(t.d) : "",
});
const dia = (f?: string | null) => (f && /^\d{4}-\d{2}-\d{2}$/.test(f) ? f : f && /^\d{4}-\d{2}$/.test(f) ? `${f}-01` : "");

export interface CargaPrpa {
	/** Campos a volcar en el formulario (los que no se leyeron no figuran: queda lo que ya había). */
	valores: Partial<HaberCajaValues>;
	/** Períodos (MM/AAAA) de las filas que conviene mirar contra el papel. */
	filasARevisar: string[];
	/** Meses del período del promedio que no se leyeron (MM/AAAA). */
	mesesSinLeer: string[];
	/** Datos obligatorios del formulario que la constancia no dio: los completa el usuario. */
	aCompletar: string[];
}

export function valoresDesdePrpa(hoja: HojaPrpa): CargaPrpa {
	const v: Partial<HaberCajaValues> = {};
	// La anticipada se paga al 50 % (ley 25.994) o al 80 % (dec. 674/21): cargada como jubilación común el haber sale
	// el doble. Es la única prestación que se elige sola; el resto lo confirma el usuario.
	if (hoja.prestacion === "anticipada") v.prestacion = "anticipada";
	const f = hoja.fechas;
	if (dia(f.fad)) v.fad = dia(f.fad);
	if (dia(f.cese)) v.cese = dia(f.cese);
	if (dia(f.solicitud)) v.solicitud = dia(f.solicitud);
	if (dia(f.alta)) v.alta = dia(f.alta);
	if (dia(f.acuerdo)) v.acuerdo = dia(f.acuerdo);
	if (hoja.periodoPromedio) {
		v.promedioDesde = mesTexto(hoja.periodoPromedio.desde);
		v.promedioHasta = mesTexto(hoja.periodoPromedio.hasta);
	}
	if (hoja.servicios) {
		const s = hoja.servicios;
		v.servicios = {
			n: { antes: tiempo(s.n?.antes), despues: tiempo(s.n?.despues) },
			m: { antes: tiempo(s.m?.antes), despues: tiempo(s.m?.despues) },
			p: { antes: tiempo(s.p?.antes), despues: tiempo(s.p?.despues) },
		};
	}
	const filasARevisar: string[] = [];
	if (hoja.remuneraciones.length) {
		v.remuneraciones = hoja.remuneraciones.map((r) => {
			if (r.revisar) filasARevisar.push(mesTexto(r.periodo));
			return nuevaFilaRemuneracion(
				mesTexto(r.periodo),
				importeTexto(r.importe),
				mesTexto(r.hasta),
				r.moneda && r.moneda !== "auto" ? r.moneda : "",
			);
		});
	}
	if (hoja.autonomos.length) {
		v.autonomos = hoja.autonomos.map((a) => nuevaFilaAutonomo(mesTexto(a.desde), mesTexto(a.hasta), a.categoria || ""));
	}
	const aCompletar: string[] = [];
	if (!v.fad) aCompletar.push("la fecha de adquisición del derecho");
	if (!v.cese) aCompletar.push("la fecha de cese");
	if (!v.solicitud) aCompletar.push("la fecha de solicitud");
	hoja.autonomos
		.filter((a) => !a.categoria)
		.forEach((a) => aCompletar.push(`la categoría de autónomos de ${[mesTexto(a.desde), mesTexto(a.hasta)].filter(Boolean).join(" a ")}`));
	return { valores: v, filasARevisar, mesesSinLeer: (hoja.filas.mesesSinLeer || []).map((m) => mesTexto(m)), aCompletar };
}
