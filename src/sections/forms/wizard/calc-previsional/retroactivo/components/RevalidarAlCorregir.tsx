import { useEffect, useRef } from "react";
import { useFormikContext } from "formik";

/**
 * El asistente valida al apretar «Siguiente» (no en cada tecla, para no marcar campos a medio cargar).
 * Sin esto, un error ya mostrado seguía en rojo aunque el usuario corrigiera el valor, hasta el próximo
 * «Siguiente»: los campos de número y de fecha no disparan la validación al salir. Mientras haya errores
 * a la vista se vuelve a validar con cada cambio, así el mensaje se va apenas el dato queda bien.
 */
const RevalidarAlCorregir = () => {
	const { values, errors, validateForm } = useFormikContext<any>();
	const hayErrores = Object.keys(errors).length > 0;
	const primera = useRef(true);
	useEffect(() => {
		if (primera.current) {
			primera.current = false;
			return;
		}
		if (hayErrores) validateForm();
		// Solo al cambiar los valores: validar cuando cambian los errores sería un bucle.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [values]);
	return null;
};

export default RevalidarAlCorregir;
