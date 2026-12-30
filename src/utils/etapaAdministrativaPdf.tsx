// Listado de la etapa administrativa en PDF (29/12/2026, pedido de Estudio FS Abogados). Se arma en el navegador con
// @react-pdf/renderer; la página lo carga recién al exportar, para no sumar la librería a la carga inicial.
import { Document, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import type { FilaExportable } from "utils/etapaAdministrativa";

const AZUL = "#1E3A8A";
const GRIS = "#64748B";
const LINEA = "#E2E8F0";

const s = StyleSheet.create({
	page: { paddingTop: 34, paddingBottom: 40, paddingHorizontal: 30, fontSize: 8.5, fontFamily: "Helvetica", color: "#0F172A" },
	titulo: { fontSize: 15, fontFamily: "Helvetica-Bold", color: AZUL },
	sub: { fontSize: 9, color: GRIS, marginTop: 3 },
	cabecera: { flexDirection: "row", backgroundColor: "#F1F5F9", borderBottomWidth: 1, borderBottomColor: LINEA, marginTop: 14 },
	fila: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: LINEA },
	th: { fontFamily: "Helvetica-Bold", fontSize: 7.5, color: GRIS, paddingVertical: 5, paddingHorizontal: 4, textTransform: "uppercase" },
	td: { paddingVertical: 5, paddingHorizontal: 4 },
	pie: {
		position: "absolute",
		bottom: 18,
		left: 30,
		right: 30,
		flexDirection: "row",
		justifyContent: "space-between",
		fontSize: 7.5,
		color: GRIS,
	},
});

const COLUMNAS: { titulo: string; ancho: string; valor: (f: FilaExportable) => string }[] = [
	{ titulo: "Carpeta", ancho: "26%", valor: (f) => (f.etiquetas ? `${f.carpeta}\n${f.etiquetas}` : f.carpeta) },
	{ titulo: "Organismo", ancho: "13%", valor: (f) => `${f.organismo}\n${f.origen}` },
	{ titulo: "Seguimiento", ancho: "19%", valor: (f) => f.seguimiento },
	{ titulo: "Últ. lectura", ancho: "10%", valor: (f) => f.ultimaLectura || "-" },
	{ titulo: "Expedientes", ancho: "19%", valor: (f) => [f.expedientes || "Sin expedientes", f.recibos].filter(Boolean).join("\n") },
	{ titulo: "Benef.", ancho: "5%", valor: (f) => String(f.beneficios || "-") },
	{ titulo: "Últ. movim.", ancho: "8%", valor: (f) => f.ultimoMovimiento || "-" },
];

export interface MetaPdfEtapa {
	/** «Todas las carpetas» o el filtro aplicado. */
	filtro: string;
	/** Nombre del equipo, si se exporta desde uno. */
	equipo?: string | null;
	emitido: string;
}

export const EtapaAdministrativaPDF = ({ filas, meta }: { filas: FilaExportable[]; meta: MetaPdfEtapa }) => (
	<Document title="Etapa administrativa" author="Law Analytics">
		<Page size="A4" orientation="landscape" style={s.page}>
			<Text style={s.titulo}>Etapa administrativa</Text>
			<Text style={s.sub}>
				{meta.equipo ? `${meta.equipo} · ` : ""}
				{filas.length} {filas.length === 1 ? "carpeta" : "carpetas"} · {meta.filtro}
			</Text>
			<View style={s.cabecera} fixed>
				{COLUMNAS.map((c) => (
					<Text key={c.titulo} style={[s.th, { width: c.ancho }]}>
						{c.titulo}
					</Text>
				))}
			</View>
			{filas.map((f, i) => (
				<View key={i} style={s.fila} wrap={false}>
					{COLUMNAS.map((c) => (
						<Text key={c.titulo} style={[s.td, { width: c.ancho }]}>
							{c.valor(f)}
						</Text>
					))}
				</View>
			))}
			<View style={s.pie} fixed>
				<Text>Law Analytics · emitido el {meta.emitido}</Text>
				<Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
			</View>
		</Page>
	</Document>
);

/** Arma el PDF y lo descarga. */
export async function descargarPdfEtapa(filas: FilaExportable[], meta: MetaPdfEtapa, nombreArchivo: string): Promise<void> {
	const blob = await pdf(<EtapaAdministrativaPDF filas={filas} meta={meta} />).toBlob();
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = nombreArchivo.endsWith(".pdf") ? nombreArchivo : `${nombreArchivo}.pdf`;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
