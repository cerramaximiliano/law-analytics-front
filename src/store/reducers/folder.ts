// reducers/folder.ts

import axios from "axios";
import { iniciarPrecargaListado, tomarPrecargaListado } from "./folderPrecarga";
import { Dispatch } from "redux";
import { FolderData, FolderNotificationPolicy, FolderState, PendingCausa } from "types/folder";
import { DistributeRequest, DistributeResult, DistributeScope, RadicacionSummary, ResponsablesMigracion } from "types/folderDistribute";
import { incrementUserStat, updateUserStorage, isFolderLinkedToCausa } from "./userStats";

// Action types
const SET_FOLDER_LOADING = "SET_FOLDER_LOADING";
const SET_ARCHIVED_FOLDER_LOADING = "SET_ARCHIVED_FOLDER_LOADING";
const ADD_FOLDER = "ADD_FOLDER";
const GET_FOLDERS_BY_USER = "GET_FOLDERS_BY_USER";
const GET_FOLDERS_BY_GROUP = "GET_FOLDERS_BY_GROUP";
const GET_FOLDER_BY_ID = "GET_FOLDER_BY_ID";
const DELETE_FOLDER = "DELETE_FOLDER";
const DELETE_FOLDERS = "DELETE_FOLDERS";
const UPDATE_FOLDER = "UPDATE_FOLDER";
const SET_FOLDER_ERROR = "SET_FOLDER_ERROR";
const ARCHIVE_FOLDERS = "ARCHIVE_FOLDERS";
const UNARCHIVE_FOLDERS = "UNARCHIVE_FOLDERS";
const GET_ARCHIVED_FOLDERS = "GET_ARCHIVED_FOLDERS";
const GET_FOLDERS_BY_IDS = "GET_FOLDERS_BY_IDS";
const RESET_FOLDERS_STATE = "RESET_FOLDERS_STATE";
const SET_SELECTED_FOLDERS = "SET_SELECTED_FOLDERS";
const SET_FOLDER_SORT = "SET_FOLDER_SORT";
const UPSERT_FOLDER = "UPSERT_FOLDER";
const MARK_FOLDER_SEEN = "MARK_FOLDER_SEEN";
const PATCH_FOLDER = "PATCH_FOLDER";

// Initial state
const initialFolderState: FolderState = {
	folders: [],
	archivedFolders: [],
	archivedPagination: {
		total: 0,
		page: 1,
		limit: 10,
		totalPages: 0,
	},
	selectedFolders: [],
	folder: null,
	isLoader: false,
	isArchivedLoader: false,
	error: undefined,
	isInitialized: false,
	lastFetchedUserId: undefined,
	lastFetchedGroupId: undefined,
	sortBy: "folderName",
	sortDesc: false,
};

// Reducer
// Reducer
const folder = (state = initialFolderState, action: any) => {
	switch (action.type) {
		case SET_FOLDER_LOADING:
			return { ...state, isLoader: true, error: null };
		case SET_ARCHIVED_FOLDER_LOADING:
			// Loader separado para el fetch de archivados: NO debe encender
			// isLoader (usado por la tabla principal detrás del modal).
			return { ...state, isArchivedLoader: true, error: null };
		case ADD_FOLDER:
			return {
				...state,
				folders: [...state.folders, action.payload],
				isLoader: false,
			};
		case UPSERT_FOLDER: {
			const id = action.payload._id;
			const exists = state.folders.some((f: FolderData) => f._id === id);
			return {
				...state,
				folders: exists
					? state.folders.map((f: FolderData) => (f._id === id ? { ...f, ...action.payload } : f))
					: [...state.folders, action.payload],
				isLoader: false,
			};
		}
		case MARK_FOLDER_SEEN:
			return {
				...state,
				folders: state.folders.map((f: FolderData) =>
					f._id === action.payload._id ? { ...f, unseenCount: 0, lastViewedAt: action.payload.lastViewedAt } : f,
				),
			};
		case GET_FOLDERS_BY_USER:
			return {
				...state,
				folders: action.payload,
				isLoader: false,
				isInitialized: true,
				lastFetchedUserId: action.userId,
				lastFetchedGroupId: undefined,
			};
		case GET_FOLDERS_BY_GROUP:
			return {
				...state,
				folders: action.payload,
				isLoader: false,
				lastFetchedGroupId: action.groupId,
			};
		case GET_ARCHIVED_FOLDERS:
			return {
				...state,
				archivedFolders: action.payload.folders,
				archivedPagination: action.payload.pagination,
				archivedFacets: action.payload.facets ?? state.archivedFacets,
				isArchivedLoader: false,
			};
		case GET_FOLDER_BY_ID: {
			// Mergear en la lista en lugar de reemplazar: si el detalle no trae
			// algún campo (p.ej. scba/eje por proyección distinta), preservamos
			// lo que ya teníamos desde getFoldersByUserId. Evita que el tilde
			// de "Causa vinculada" desaparezca al navegar entre vistas.
			// Si el folder no está en la lista y NO está archivado, lo agregamos:
			// es el caso del refetch post-desarchivo desde el gate del detalle —
			// sin esto el listado muestra la fila sin datos hasta recargar.
			const inList = state.folders.some((f: FolderData) => f._id === action.payload._id);
			return {
				...state,
				folder: action.payload,
				folders: inList
					? state.folders.map((folder: FolderData) => (folder._id === action.payload._id ? { ...folder, ...action.payload } : folder))
					: action.payload.archived === true
					? state.folders
					: [...state.folders, action.payload],
				isLoader: false,
			};
		}
		case DELETE_FOLDER:
			return {
				...state,
				folders: state.folders.filter((folder: FolderData) => folder._id !== action.payload),
				isLoader: false,
			};
		case DELETE_FOLDERS:
			return {
				...state,
				folders: state.folders.filter((folder: FolderData) => !action.payload.includes(folder._id)),
				isLoader: false,
			};
		case ARCHIVE_FOLDERS:
			// Los IDs de las carpetas a archivar
			const folderIdsToArchive = action.payload;

			// Encontrar las carpetas completas que se van a archivar
			const foldersToArchive = state.folders.filter((folder: FolderData) => folderIdsToArchive.includes(folder._id));

			return {
				...state,
				// Remover de las carpetas activas
				folders: state.folders.filter((folder: FolderData) => !folderIdsToArchive.includes(folder._id)),
				// Añadir a las carpetas archivadas
				archivedFolders: [...state.archivedFolders, ...foldersToArchive],
				isLoader: false,
			};
		case UNARCHIVE_FOLDERS:
			// Los IDs o folders parciales a desarchivar
			const folderIdsToUnarchive = action.payload.map((f: any) => (typeof f === "string" ? f : f._id));

			// Buscar las carpetas completas en archivedFolders
			const foldersToUnarchive = state.archivedFolders.filter((folder: FolderData) => folderIdsToUnarchive.includes(folder._id));

			return {
				...state,
				// Añadir las carpetas desarchivadas a la lista de carpetas activas.
				// Si encontramos la carpeta completa en archivedFolders la usamos;
				// si no, solo aceptamos objetos folder del payload — NUNCA strings:
				// al desarchivar desde el gate del detalle archivedFolders está
				// vacío y el payload son IDs crudos, que renderizaban una fila
				// vacía en el listado. El folder completo llega igual a la lista
				// vía el refetch GET_FOLDER_BY_ID posterior.
				folders: [
					...state.folders,
					...(foldersToUnarchive.length > 0 ? foldersToUnarchive : action.payload.filter((f: any) => typeof f !== "string")),
				],
				// Remover las carpetas desarchivadas de la lista de archivados
				archivedFolders: state.archivedFolders.filter((folder: FolderData) => !folderIdsToUnarchive.includes(folder._id)),
				isLoader: false,
			};
		case UPDATE_FOLDER:
			return {
				...state,
				folder: action.payload,
				// Merge igual que GET_FOLDER_BY_ID — el endpoint de update puede
				// devolver un subset de campos; preservar el resto.
				folders: state.folders.map((folder: FolderData) => (folder._id === action.payload._id ? { ...folder, ...action.payload } : folder)),
				isLoader: false,
			};
		case PATCH_FOLDER: {
			// Merge parcial (responsables / regla de avisos): a diferencia de UPDATE_FOLDER
			// no reemplaza el folder del detalle por el subset que devuelve el hub.
			const patch = action.payload as Partial<FolderData> & { _id: string };
			return {
				...state,
				folder: state.folder && state.folder._id === patch._id ? { ...state.folder, ...patch } : state.folder,
				folders: state.folders.map((f: FolderData) => (f._id === patch._id ? { ...f, ...patch } : f)),
			};
		}
		case SET_FOLDER_ERROR:
			return {
				...state,
				error: action.payload,
				isLoader: false,
				isArchivedLoader: false,
			};
		case GET_FOLDERS_BY_IDS:
			return {
				...state,
				selectedFolders: action.payload,
				isLoader: false,
			};
		case SET_SELECTED_FOLDERS:
			return {
				...state,
				selectedFolders: action.payload,
				isLoader: false,
			};
		case SET_FOLDER_SORT:
			return {
				...state,
				sortBy: action.payload.sortBy,
				sortDesc: action.payload.sortDesc,
			};
		case "folders/SET_FOLDER_ERROR":
			// Handle namespaced action for manual reset
			return {
				...state,
				error: action.payload,
				isLoader: false,
			};
		case RESET_FOLDERS_STATE:
			return initialFolderState;
		default:
			return state;
	}
};

// Action creators

// El usuario abrió la pestaña Actividad: resetea el "N sin ver" del listado (best-effort).
export const marcarFolderVisto = (folderId: string) => async (dispatch: Dispatch) => {
	try {
		const response = await axios.post(`${import.meta.env.VITE_BASE_URL}/api/folders/${folderId}/visto`);
		dispatch({ type: MARK_FOLDER_SEEN, payload: { _id: folderId, lastViewedAt: response.data?.lastViewedAt || new Date().toISOString() } });
	} catch {
		/* sin efecto visible */
	}
};

export const addFolder = (folderData: FolderData, options?: { headers?: Record<string, string> }) => async (dispatch: Dispatch) => {
	try {
		dispatch({ type: SET_FOLDER_LOADING });
		const response = await axios.post(`${import.meta.env.VITE_BASE_URL}/api/folders`, folderData, {
			headers: options?.headers,
		});
		if (response.data.success) {
			dispatch({
				type: ADD_FOLDER,
				payload: response.data.folder,
			});
			// Incrementar contador de folders en userStats
			dispatch(incrementUserStat("folders", 1));
			return { success: true, folder: response.data.folder };
		}
		return { success: false, message: response.data.message || "Error al crear folder" };
	} catch (error) {
		let errorMessage = "Error al crear folder";
		let existingFolder: any;

		if (axios.isAxiosError(error)) {
			// 409 del guard de duplicados: trae la carpeta que el usuario ya tiene.
			existingFolder = error.response?.status === 409 ? error.response.data?.existingFolder : undefined;
			// Si el servidor devuelve un mensaje específico, usarlo
			if (error.response?.data?.message) {
				errorMessage = error.response.data.message;
			}
			// Para errores 409 (Conflict), el mensaje ya viene formateado del servidor
			// Ejemplo: "Ya existe una carpeta PJN con el expediente 123/2024"
		} else {
			errorMessage = "Error desconocido";
		}

		dispatch({
			type: SET_FOLDER_ERROR,
			payload: errorMessage,
		});
		return { success: false, message: errorMessage, existingFolder };
	}
};

export const getFoldersByUserId =
	(userId: string, forceRefresh: boolean = false) =>
	async (dispatch: Dispatch, getState: any) => {
		try {
			const state = getState();
			const { isInitialized, lastFetchedUserId } = state.folder;

			// Si ya está inicializado para este usuario y no se está forzando la recarga, retornar los datos actuales
			if (isInitialized && lastFetchedUserId === userId && !forceRefresh) {
				return { success: true, folders: state.folder.folders };
			}

			dispatch({ type: SET_FOLDER_LOADING });
			// Campos optimizados para listas y vistas resumidas, incluyendo campos de verificación y timestamps
			const fields =
				"_id,folderName,status,materia,orderStatus,initialDateFolder,finalDateFolder,folderJuris,folderFuero,description,customerName,pjn,mev,eje,scba,pjsalta,pjcatamarca,pjmendoza,mevCredentialStatus,causaCredentialCovered,causaAccessCutoffAt,source,previousSyncSource,listRemoved,listRemovedSource,pjnNotFound,causaIsPrivate,causaPrivateDetectedAt,causaVerified,causaIsValid,causaAssociationStatus,causaAssociationError,searchTerm,tooManyResults,searchTotalResults,causaUpdateEnabled,judFolder,createdAt,updatedAt,lastMovementDate,lastMovementSeenAt," + ACTIVIDAD_PROPIA_EN_LISTADO + ",seguimiento,estados,datosCaso";
			const response = await axios.get(`${import.meta.env.VITE_BASE_URL}/api/folders/user/${userId}`, {
				params: { fields },
			});
			if (response.data.success) {
				dispatch({
					type: GET_FOLDERS_BY_USER,
					payload: response.data.folders,
					userId: userId,
				});
				return { success: true, folders: response.data.folders };
			}
			return { success: false, folders: [] };
		} catch (error) {
			dispatch({
				type: SET_FOLDER_ERROR,
				payload: axios.isAxiosError(error) ? error.response?.data?.message || "Error al obtener folders por usuario" : "Error desconocido",
			});
			return { success: false, folders: [] };
		}
	};

/**
 * ¿El listado de este equipo ya está en el store? Entonces se muestra tal cual y la recarga va por detrás.
 * Hasta el 21/12/2026 cada entrada a «Mis carpetas» en un equipo vaciaba la tabla y esperaba la respuesta
 * completa (1 MB y 1 a 3 s con 440 carpetas): se notaba al volver de una carpeta o de otra pestaña.
 */
/**
 * Del resumen de escritos propios (`ultimaActividadLetrado`) el listado lee solo estos subcampos: la columna
 * «Último escrito PJN» y su filtro. El desglose por tipo y los identificadores eran dos tercios del campo
 * (unos 215 KB en un estudio de 440 carpetas) y solo los usa el detalle, que pide la carpeta completa.
 * `judFolder` se sigue pidiendo entero a propósito: «Editar carpeta» reenvía la fila al servidor y este
 * reemplaza `judFolder` completo, así que un `judFolder` recortado borraría datos al guardar.
 */
export const ACTIVIDAD_PROPIA_EN_LISTADO = ["fecha", "tipo", "titulo", "estado", "pendientes", "ultimoSinConfirmar"]
	.map((k) => `ultimaActividadLetrado.${k}`)
	.join(",");

/** Campos del listado de equipo: los que usan la tabla, sus filtros y las vistas resumidas. */
export const CAMPOS_LISTADO_EQUIPO =
	"_id,folderName,status,materia,orderStatus,initialDateFolder,finalDateFolder,folderJuris,folderFuero,description,customerName,pjn,mev,eje,scba,pjsalta,pjcatamarca,pjmendoza,mevCredentialStatus,causaCredentialCovered,causaAccessCutoffAt,source,listRemoved,listRemovedSource,pjnNotFound,causaIsPrivate,causaPrivateDetectedAt,causaVerified,causaIsValid,causaAssociationStatus,causaAssociationError,searchTerm,tooManyResults,searchTotalResults,causaUpdateEnabled,judFolder,lastMovementDate,lastMovementSeenAt," + ACTIVIDAD_PROPIA_EN_LISTADO + ",responsables,notificationPolicy,createdBy,seguimiento,estados,datosCaso";

export const RUTA_LISTADO_CARPETAS = "/apps/folders/list";

/**
 * Al arrancar la app en «Mis carpetas» con un equipo activo guardado, pide el listado sin esperar la sesión ni
 * los equipos. Se llama una vez desde index.tsx.
 */
export const precargarListadoDeEquipo = (pathname: string = window.location.pathname): boolean => {
	try {
		if (pathname.replace(/\/+$/, "") !== RUTA_LISTADO_CARPETAS) return false;
		const groupId = localStorage.getItem("activeTeamId");
		if (!groupId || !/^[0-9a-f]{24}$/i.test(groupId)) return false;
		const url = `${import.meta.env.VITE_BASE_URL}/api/folders/group/${groupId}?fields=${encodeURIComponent(CAMPOS_LISTADO_EQUIPO)}`;
		iniciarPrecargaListado(groupId, url);
		return true;
	} catch {
		return false;
	}
};

export const tieneListadoDeEquipo = (
	folderState: { lastFetchedGroupId?: string; folders?: unknown[] } | undefined,
	groupId?: string | null,
) => !!groupId && folderState?.lastFetchedGroupId === groupId && (folderState?.folders?.length ?? 0) > 0;

export const getFoldersByGroupId =
	(groupId: string, opts: { conLoader?: boolean } = {}) =>
	async (dispatch: Dispatch, getState?: () => any) => {
		try {
			// Con el listado ya en memoria no se enciende el loader: la tabla sigue visible mientras se actualiza.
			// `conLoader` lo fuerza (botón «Actualizar»: quien lo toca espera ver que pasa algo).
			if (opts.conLoader || !tieneListadoDeEquipo(getState?.()?.folder, groupId)) dispatch({ type: SET_FOLDER_LOADING });
			// Si la app ya lo pidió al arrancar (ver folderPrecarga.ts), se usa esa respuesta.
			const precarga = tomarPrecargaListado(groupId);
			const data =
				(precarga && (await precarga)) ||
				(await axios.get(`${import.meta.env.VITE_BASE_URL}/api/folders/group/${groupId}`, { params: { fields: CAMPOS_LISTADO_EQUIPO } })).data;
			if (data.success) {
				dispatch({
					type: GET_FOLDERS_BY_GROUP,
					payload: data.folders,
					groupId,
				});
				return { success: true, folders: data.folders };
			}
			return { success: false, folders: [] };
		} catch (error) {
			dispatch({
				type: SET_FOLDER_ERROR,
				payload: axios.isAxiosError(error) ? error.response?.data?.message || "Error al obtener folders por grupo" : "Error desconocido",
			});
			return { success: false, folders: [] };
		}
	};

// ==============================|| EQUIPOS: RESPONSABLES Y AVISOS ||============================== //

type FolderTeamResult =
	| {
			success: true;
			folder: { _id: string; responsables: string[]; notificationPolicy: FolderNotificationPolicy };
			migracion?: ResponsablesMigracion;
	  }
	| { success: false; message: string };

const folderTeamError = (error: unknown, fallback: string) =>
	axios.isAxiosError(error) ? error.response?.data?.message || error.response?.data?.error || fallback : fallback;

/** PUT /api/folders/:id/responsables — owner, admin y editor. */
export const updateFolderResponsables =
	(folderId: string, responsables: string[], headers?: Record<string, string>) =>
	async (dispatch: Dispatch): Promise<FolderTeamResult> => {
		try {
			const response = await axios.put(
				`${import.meta.env.VITE_BASE_URL}/api/folders/${folderId}/responsables`,
				{ responsables },
				{ headers },
			);
			if (response.data?.success && response.data.folder) {
				dispatch({ type: PATCH_FOLDER, payload: response.data.folder });
				return { success: true, folder: response.data.folder, migracion: response.data.migracion };
			}
			return { success: false, message: response.data?.message || "No se pudieron guardar los responsables" };
		} catch (error) {
			return { success: false, message: folderTeamError(error, "No se pudieron guardar los responsables") };
		}
	};

/** PUT /api/folders/:id/notification-policy — solo owner o admin. */
export const updateFolderNotificationPolicy =
	(folderId: string, notificationPolicy: FolderNotificationPolicy, headers?: Record<string, string>) =>
	async (dispatch: Dispatch): Promise<FolderTeamResult> => {
		try {
			const response = await axios.put(
				`${import.meta.env.VITE_BASE_URL}/api/folders/${folderId}/notification-policy`,
				{ notificationPolicy },
				{ headers },
			);
			if (response.data?.success && response.data.folder) {
				dispatch({ type: PATCH_FOLDER, payload: response.data.folder });
				return { success: true, folder: response.data.folder };
			}
			return { success: false, message: response.data?.message || "No se pudo guardar la regla de avisos" };
		} catch (error) {
			return { success: false, message: folderTeamError(error, "No se pudo guardar la regla de avisos") };
		}
	};

export type BulkResponsablesMode = "replace" | "add" | "remove";

type BulkResponsablesResult =
	| {
			success: true;
			modified: number;
			folders: { _id: string; responsables: string[]; notificationPolicy?: FolderNotificationPolicy }[];
			migracion: ResponsablesMigracion;
	  }
	| { success: false; message: string };

/** El hub acepta hasta 500 carpetas por llamada; de a lotes se llega a cualquier selección. */
export const BULK_RESPONSABLES_CHUNK = 500;

/**
 * PUT /api/folders/responsables/bulk — asignación masiva (owner, admin y editor; todas del
 * mismo equipo). El hub admite 500 por llamada: selecciones más grandes («Seleccionar todas»,
 * 5/11/2026) se mandan en lotes secuenciales y se suman los modificados. Aplica al store un
 * PATCH_FOLDER por carpeta devuelta.
 */
export const updateFoldersResponsablesBulk =
	(folderIds: string[], responsables: string[], mode: BulkResponsablesMode, headers?: Record<string, string>) =>
	async (dispatch: Dispatch): Promise<BulkResponsablesResult> => {
		try {
			const ids = [...new Set(folderIds)];
			let modified = 0;
			const migracion: ResponsablesMigracion = { carpetas: 0, tareas: 0, alertas: 0, movimientos: 0 };
			const folders: { _id: string; responsables: string[]; notificationPolicy?: FolderNotificationPolicy }[] = [];
			for (let i = 0; i < ids.length; i += BULK_RESPONSABLES_CHUNK) {
				const chunk = ids.slice(i, i + BULK_RESPONSABLES_CHUNK);
				const response = await axios.put(
					`${import.meta.env.VITE_BASE_URL}/api/folders/responsables/bulk`,
					{ folderIds: chunk, responsables, mode },
					{ headers },
				);
				if (!response.data?.success) {
					const message = response.data?.message || "No se pudieron asignar los responsables";
					return i === 0
						? { success: false, message }
						: { success: false, message: `${message} (se actualizaron ${modified} carpetas antes del error)` };
				}
				const got: typeof folders = Array.isArray(response.data.folders) ? response.data.folders : [];
				got.forEach((folder) => dispatch({ type: PATCH_FOLDER, payload: folder }));
				folders.push(...got);
				modified += Number(response.data.modified ?? got.length) || 0;
				const m = response.data.migracion;
				if (m) {
					migracion.carpetas += m.carpetas || 0;
					migracion.tareas += m.tareas || 0;
					migracion.alertas += m.alertas || 0;
					migracion.movimientos = (migracion.movimientos || 0) + (m.movimientos || 0);
				}
			}
			return { success: true, modified, folders, migracion };
		} catch (error) {
			return { success: false, message: folderTeamError(error, "No se pudieron asignar los responsables") };
		}
	};

/** Seguimiento de expediente importante (6/11/2026). PUT /api/folders/:id/seguimiento (dueño, owner, admin o editor). */
export const updateFolderSeguimiento =
	(folderId: string, activo: boolean, nota?: string, headers?: Record<string, string>) =>
	async (dispatch: Dispatch): Promise<{ success: boolean; message?: string }> => {
		try {
			const response = await axios.put(
				`${import.meta.env.VITE_BASE_URL}/api/folders/${folderId}/seguimiento`,
				{ activo, ...(nota !== undefined ? { nota } : {}) },
				{ headers },
			);
			if (response.data?.success && response.data.folder) {
				dispatch({ type: PATCH_FOLDER, payload: response.data.folder });
				return { success: true };
			}
			return { success: false, message: response.data?.message || "No se pudo cambiar el seguimiento" };
		} catch (error) {
			return { success: false, message: folderTeamError(error, "No se pudo cambiar el seguimiento") };
		}
	};

/** PUT /api/folders/seguimiento/bulk — marcar o quitar en lote (500 por llamada; se trocea). */
export const updateFoldersSeguimientoBulk =
	(folderIds: string[], activo: boolean, headers?: Record<string, string>) =>
	async (dispatch: Dispatch): Promise<{ success: boolean; modified: number; message?: string }> => {
		try {
			const ids = [...new Set(folderIds)];
			let modified = 0;
			for (let i = 0; i < ids.length; i += BULK_RESPONSABLES_CHUNK) {
				const chunk = ids.slice(i, i + BULK_RESPONSABLES_CHUNK);
				const response = await axios.put(
					`${import.meta.env.VITE_BASE_URL}/api/folders/seguimiento/bulk`,
					{ folderIds: chunk, activo },
					{ headers },
				);
				if (!response.data?.success) {
					return { success: false, modified, message: response.data?.message || "No se pudo cambiar el seguimiento" };
				}
				const got: { _id: string; seguimiento: FolderData["seguimiento"] }[] = Array.isArray(response.data.folders)
					? response.data.folders
					: [];
				got.forEach((folder) => dispatch({ type: PATCH_FOLDER, payload: folder }));
				modified += Number(response.data.modified ?? got.length) || 0;
			}
			return { success: true, modified };
		} catch (error) {
			return { success: false, modified: 0, message: folderTeamError(error, "No se pudo cambiar el seguimiento") };
		}
	};

/**
 * Reparto por criterios (Equipos, fase 3, 6/11/2026). `dryRun: true` devuelve la vista previa
 * sin escribir; con `false` aplica en el hub (bulkWrite, hasta 10.000 carpetas) y devuelve
 * `modified`. El hub acota al alcance visible de quien reparte y valida los responsables
 * (owner, integrantes activos, previstos e invitados). No toca el store: quien llama vuelve a
 * cargar el listado si aplicó.
 */
export const distributeFolderResponsables = async (
	request: DistributeRequest,
	headers?: Record<string, string>,
): Promise<{ success: true; data: DistributeResult } | { success: false; message: string }> => {
	try {
		const response = await axios.post(`${import.meta.env.VITE_BASE_URL}/api/folders/responsables/distribute`, request, { headers });
		if (response.data?.success && response.data.preview) return { success: true, data: response.data as DistributeResult };
		return { success: false, message: response.data?.message || "No se pudo repartir las carpetas" };
	} catch (error) {
		return { success: false, message: folderTeamError(error, "No se pudo repartir las carpetas") };
	}
};

/** Conteos por juzgado, fuero, jurisdicción y ubicación del equipo, con el alcance visible de quien pide. */
export const fetchRadicacionSummary = async (groupId: string, scope?: DistributeScope): Promise<RadicacionSummary | null> => {
	try {
		// Con `scope` (14/11/2026) el hub cuenta solo las carpetas del alcance elegido (archivadas, sin responsable, filtros).
		const params: Record<string, string | boolean> = {};
		if (scope) {
			params.archived = scope.archived;
			params.onlyUnassigned = scope.onlyUnassigned;
			for (const [k, v] of Object.entries(scope.filters || {})) if (Array.isArray(v) && v.length) params[k] = v.join(",");
		}
		const response = await axios.get(`${import.meta.env.VITE_BASE_URL}/api/folders/group/${groupId}/radicacion-summary`, {
			headers: { "X-Group-Id": groupId },
			params,
		});
		if (response.data?.success && Array.isArray(response.data.juzgados)) return response.data as RadicacionSummary;
		return null;
	} catch {
		return null;
	}
};

/** Carpetas activas del grupo con sus responsables, sin tocar el store (Mi equipo → Distribución). */
export const fetchGroupFoldersForDistribution = async (
	groupId: string,
): Promise<
	| {
			_id: string;
			folderName?: string;
			responsables?: string[];
			folderJuris?: FolderData["folderJuris"];
			folderFuero?: string;
			judFolder?: Partial<FolderData["judFolder"]>;
	  }[]
	| null
> => {
	try {
		const response = await axios.get(`${import.meta.env.VITE_BASE_URL}/api/folders/group/${groupId}`, {
			params: { fields: "_id,folderName,responsables,folderJuris,folderFuero,judFolder" },
			headers: { "X-Group-Id": groupId },
		});
		if (response.data?.success && Array.isArray(response.data.folders)) return response.data.folders;
		return null;
	} catch {
		return null;
	}
};

/**
 * Ids de las carpetas del grupo filtradas por responsable (`?responsable=me|ninguno|<userId>`).
 * No toca el store: el listado sigue usando `state.folder.folders` (compartido con tareas,
 * calendario, etc.) y solo filtra por estos ids.
 */
export const fetchGroupFolderIdsByResponsable = async (groupId: string, responsable: string): Promise<string[] | null> => {
	try {
		const response = await axios.get(`${import.meta.env.VITE_BASE_URL}/api/folders/group/${groupId}`, {
			params: { responsable, fields: "_id" },
			headers: { "X-Group-Id": groupId },
		});
		if (response.data?.success && Array.isArray(response.data.folders)) {
			return response.data.folders.map((f: { _id: string }) => f._id);
		}
		return null;
	} catch {
		return null;
	}
};

export const getFolderById =
	(folderId: string, forceRefresh: boolean = false) =>
	async (dispatch: Dispatch, getState: any) => {
		try {
			// Obtener el estado actual del store
			const state = getState();
			const currentFolder = state.folder.folder;

			// Si el folder actual tiene el mismo ID y no se está forzando la actualización, no hacer la petición
			if (!forceRefresh && currentFolder && currentFolder._id === folderId) {
				return { success: true, folder: currentFolder };
			}

			// Si es diferente o no hay folder, hacer la petición.
			// Cuando forceRefresh=true se trata de un refetch silencioso (p. ej.
			// el botón "Actualizar estado de verificación" en la fila): no
			// queremos disparar el loader global, que repinta las tablas como
			// skeleton completo. El merge a state.folders ocurre igual via
			// GET_FOLDER_BY_ID.
			if (!forceRefresh) {
				dispatch({ type: SET_FOLDER_LOADING });
			}
			const response = await axios.get(`${import.meta.env.VITE_BASE_URL}/api/folders/${folderId}`);
			if (response.data.success) {
				dispatch({
					type: GET_FOLDER_BY_ID,
					payload: response.data.folder,
				});
				return { success: true, folder: response.data.folder };
			}
			return { success: false, message: "No se pudo obtener el folder" };
		} catch (error) {
			const errorMessage = axios.isAxiosError(error) ? error.response?.data?.message || "Error al obtener folder" : "Error desconocido";
			dispatch({
				type: SET_FOLDER_ERROR,
				payload: errorMessage,
			});
			return { success: false, message: errorMessage };
		}
	};

export const deleteFolderById = (folderId: string) => async (dispatch: Dispatch) => {
	try {
		dispatch({ type: SET_FOLDER_LOADING });
		const response = await axios.delete(`${import.meta.env.VITE_BASE_URL}/api/folders/${folderId}`);
		if (response.data.success) {
			dispatch({
				type: DELETE_FOLDER,
				payload: folderId,
			});
			// Decrementar contador de folders en userStats
			dispatch(incrementUserStat("folders", -1));
			return { success: true };
		}
		// Traducir mensaje del servidor si es necesario
		const message =
			response.data.message === "Folder no encontrado" ? "Carpeta no encontrada" : response.data.message || "Error al eliminar carpeta";
		return { success: false, message };
	} catch (error) {
		let errorMessage = axios.isAxiosError(error) ? error.response?.data?.message || "Error al eliminar carpeta" : "Error desconocido";
		// Traducir mensaje del servidor si es necesario
		if (errorMessage === "Folder no encontrado") {
			errorMessage = "Carpeta no encontrada";
		}
		dispatch({
			type: SET_FOLDER_ERROR,
			payload: errorMessage,
		});
		return { success: false, message: errorMessage };
	}
};

export const deleteFoldersByIds = (folderIds: string[], options?: { headers?: Record<string, string> }) => async (dispatch: Dispatch) => {
	try {
		dispatch({ type: SET_FOLDER_LOADING });
		const response = await axios.delete(`${import.meta.env.VITE_BASE_URL}/api/folders/bulk/delete`, {
			data: { ids: folderIds },
			headers: options?.headers,
		});

		if (response.data.success || response.data.results?.deleted?.length > 0) {
			const deletedIds = response.data.results?.deleted?.map((f: { _id: string }) => f._id) || folderIds;
			dispatch({
				type: DELETE_FOLDERS,
				payload: deletedIds,
			});
			// Decrementar contador de folders en userStats
			dispatch(incrementUserStat("folders", -deletedIds.length));
			return {
				success: true,
				deletedCount: deletedIds.length,
				failedCount: response.data.results?.failed?.length || 0,
				message: response.data.message,
			};
		}
		return { success: false, message: response.data.message || "Error al eliminar carpetas" };
	} catch (error) {
		const errorMessage = axios.isAxiosError(error) ? error.response?.data?.message || "Error al eliminar carpetas" : "Error desconocido";
		dispatch({
			type: SET_FOLDER_ERROR,
			payload: errorMessage,
		});
		return { success: false, message: errorMessage };
	}
};

// Solicita una reverificación manual al backend. Devuelve la carpeta
// actualizada con los contadores y timestamps nuevos, además de los códigos
// de error ("REVERIFY_LIMIT_REACHED" / "REVERIFY_IN_FLIGHT") cuando aplica
// para que la UI pueda diferenciar el motivo del bloqueo.
export interface ReverifyResult {
	success: boolean;
	folder?: FolderData;
	verificationAttempts?: number;
	maxAttempts?: number;
	lastReverifyRequestedAt?: string;
	message?: string;
	code?: "REVERIFY_LIMIT_REACHED" | "REVERIFY_IN_FLIGHT" | string;
}

export const reverifyFolderById =
	(folderId: string) =>
	async (dispatch: Dispatch): Promise<ReverifyResult> => {
		try {
			const response = await axios.post(`${import.meta.env.VITE_BASE_URL}/api/folders/${folderId}/reverify`);
			if (response.data?.success && response.data.folder) {
				// Merge en state.folders sin disparar el loader global. Misma
				// estrategia que GET_FOLDER_BY_ID para que la tabla se actualice
				// si está montada y la vista de detalle lo refleje en vivo.
				dispatch({
					type: GET_FOLDER_BY_ID,
					payload: response.data.folder,
				});
				return {
					success: true,
					folder: response.data.folder,
					verificationAttempts: response.data.verificationAttempts,
					maxAttempts: response.data.maxAttempts,
					lastReverifyRequestedAt: response.data.lastReverifyRequestedAt,
				};
			}
			return { success: false, message: response.data?.message || "No se pudo solicitar la reverificación" };
		} catch (error) {
			if (axios.isAxiosError(error) && error.response?.data) {
				const data = error.response.data;
				return {
					success: false,
					message: data.message || "Error al solicitar la reverificación",
					code: data.code,
					verificationAttempts: data.verificationAttempts,
					maxAttempts: data.maxAttempts,
					lastReverifyRequestedAt: data.lastReverifyRequestedAt,
				};
			}
			return { success: false, message: "Error al solicitar la reverificación" };
		}
	};

export const updateFolderById = (folderId: string, updatedData: Partial<FolderData>) => async (dispatch: Dispatch) => {
	try {
		dispatch({ type: SET_FOLDER_LOADING });
		const response = await axios.put(`${import.meta.env.VITE_BASE_URL}/api/folders/${folderId}`, updatedData);
		if (response.data.success) {
			dispatch({
				type: UPDATE_FOLDER,
				payload: response.data.folder,
			});
			return { success: true, folder: response.data.folder };
		} else {
			return { success: false, message: "No se pudo actualizar el folder." };
		}
	} catch (error) {
		const errorMessage = axios.isAxiosError(error) ? error.response?.data?.message || "Error al actualizar folder." : "Error desconocido.";
		dispatch({
			type: SET_FOLDER_ERROR,
			payload: errorMessage,
		});
		return { success: false, message: errorMessage };
	}
};

export const archiveFolders =
	// swapUnarchiveIds: carpetas archivadas que se desarchivan en el mismo intercambio; liberan su almacenamiento.

		(userId: string, folderIds: string[], options?: { headers?: Record<string, string>; swapUnarchiveIds?: string[] }) =>
		async (dispatch: Dispatch, getState: () => any) => {
			try {
				dispatch({ type: SET_FOLDER_LOADING });
				const response = await axios.post(
					`${import.meta.env.VITE_BASE_URL}/api/subscriptions/archive-items?userId=${userId}`,
					{
						resourceType: "folders",
						itemIds: folderIds,
						...(options?.swapUnarchiveIds?.length ? { swapUnarchiveIds: options.swapUnarchiveIds } : {}),
					},
					{ headers: options?.headers },
				);

				if (response.data.success) {
					// Obtener los datos de los folders desde el state para determinar cuáles están vinculados
					const state = getState();
					const allFolders: FolderData[] = state.folder.folders || [];
					const foldersToArchive = allFolders.filter((f) => folderIds.includes(f._id));

					// Contar folders vinculados vs no vinculados
					let linkedCount = 0;
					let basicCount = 0;
					foldersToArchive.forEach((folder) => {
						if (isFolderLinkedToCausa(folder)) {
							linkedCount++;
						} else {
							basicCount++;
						}
					});

					// Si no encontramos algunos folders en el state, asumirlos como básicos
					const notFoundCount = folderIds.length - foldersToArchive.length;
					basicCount += notFoundCount;

					dispatch({
						type: ARCHIVE_FOLDERS,
						payload: folderIds,
					});
					// Decrementar contador de folders en userStats (archivadas no cuentan como activas)
					dispatch(incrementUserStat("folders", -folderIds.length));
					// Incrementar storage según el tipo de folder (vinculados pesan más)
					if (linkedCount > 0) {
						dispatch(updateUserStorage("folderLinked", linkedCount));
					}
					if (basicCount > 0) {
						dispatch(updateUserStorage("folder", basicCount));
					}
					return { success: true, message: "Causas archivadas exitosamente" };
				} else {
					return { success: false, message: response.data.message || "No se pudieron archivar las causas." };
				}
			} catch (error) {
				const errorMessage = axios.isAxiosError(error)
					? error.response?.data?.message || "Error al archivar causas."
					: "Error desconocido al archivar causas.";
				// Sin almacenamiento para archivar (hub /archive-items, 24/11/2026): la pantalla ofrece «Ver planes».
				const code = axios.isAxiosError(error) ? error.response?.data?.code : undefined;
				const storageInfo = axios.isAxiosError(error) ? error.response?.data?.storageInfo : undefined;

				dispatch({
					type: SET_FOLDER_ERROR,
					payload: errorMessage,
				});
				return { success: false, message: errorMessage, code, storageInfo };
			}
		};

/** Filtros del modal de archivadas (6/11/2026). */
export interface ArchivedListExtra {
	responsable?: string;
	juzgado?: string;
	/** Sala de Cámara de la radicación (13/11/2026): «fuero|sala». Con `juzgado` forma el filtro «Radicación». */
	sala?: string;
	/** Instancia actual (11/11/2026): juzgado | camara | camara:<sala> | corte | otro. */
	ubicacion?: string;
	/** Orden del modal: lastMovement (default) | ubicacion | folderName | updatedAt. */
	sort?: string;
}

export const getArchivedFoldersByUserId =
	(userId: string, page: number = 1, limit?: number, search?: string, extra: ArchivedListExtra = {}) =>
	async (dispatch: Dispatch) => {
		try {
			dispatch({ type: SET_ARCHIVED_FOLDER_LOADING });
			// Campos optimizados para listas y vistas resumidas, incluyendo campos de verificación
			const fields =
				"_id,folderName,status,materia,orderStatus,initialDateFolder,finalDateFolder,folderJuris,folderFuero,description,customerName,pjn,mev,eje,scba,pjsalta,pjcatamarca,pjmendoza,mevCredentialStatus,causaCredentialCovered,causaAccessCutoffAt,source,listRemoved,listRemovedSource,pjnNotFound,causaIsPrivate,causaPrivateDetectedAt,causaVerified,causaIsValid,causaAssociationStatus,causaAssociationError,searchTerm,tooManyResults,searchTotalResults,causaUpdateEnabled,judFolder,lastMovementDate,lastMovementSeenAt,archivedAt,archivedBy,archivedReason,unarchivedAt,responsables,groupId,createdBy,seguimiento,estados,datosCaso";

			const params: Record<string, any> = {
				archived: true,
				fields,
				page,
				// Archivadas ordenadas por último movimiento (5/11/2026), salvo que el modal pida otro
				// orden (instancia / carátula, 11/11/2026).
				sort: extra.sort || "lastMovement",
			};
			if (limit !== undefined) {
				params.limit = limit;
			}
			if (search && search.trim()) {
				params.search = search.trim();
			}
			// Filtros del modal (6/11/2026): responsable (me | ninguno | id) y juzgado (fuero|número). Siempre
			// se piden los conteos por juzgado para armar el selector con todas las opciones.
			if (extra.responsable) params.responsable = extra.responsable;
			if (extra.juzgado) params.juzgado = extra.juzgado;
			if (extra.sala) params.sala = extra.sala;
			if (extra.ubicacion) params.ubicacion = extra.ubicacion;
			params.facets = "juzgados,salas,ubicaciones";

			const response = await axios.get(`${import.meta.env.VITE_BASE_URL}/api/folders/user/${userId}`, {
				params,
			});
			if (response.data.success) {
				dispatch({
					type: GET_ARCHIVED_FOLDERS,
					payload: {
						folders: response.data.folders,
						pagination: response.data.pagination,
						facets: response.data.facets,
					},
				});
				return {
					success: true,
					folders: response.data.folders,
					pagination: response.data.pagination,
				};
			}
			return { success: false };
		} catch (error) {
			dispatch({
				type: SET_FOLDER_ERROR,
				payload: axios.isAxiosError(error) ? error.response?.data?.message || "Error al obtener folders archivados" : "Error desconocido",
			});
			return { success: false };
		}
	};

export const getArchivedFoldersByGroupId =
	(groupId: string, page: number = 1, limit?: number, search?: string, extra: ArchivedListExtra = {}) =>
	async (dispatch: Dispatch) => {
		try {
			dispatch({ type: SET_ARCHIVED_FOLDER_LOADING });
			// Campos optimizados para listas y vistas resumidas, incluyendo campos de verificación
			const fields =
				"_id,folderName,status,materia,orderStatus,initialDateFolder,finalDateFolder,folderJuris,folderFuero,description,customerName,pjn,mev,eje,scba,pjsalta,pjcatamarca,pjmendoza,mevCredentialStatus,causaCredentialCovered,causaAccessCutoffAt,source,listRemoved,listRemovedSource,pjnNotFound,causaIsPrivate,causaPrivateDetectedAt,causaVerified,causaIsValid,causaAssociationStatus,causaAssociationError,searchTerm,tooManyResults,searchTotalResults,causaUpdateEnabled,judFolder,lastMovementDate,lastMovementSeenAt,archivedAt,archivedBy,archivedReason,unarchivedAt,responsables,groupId,createdBy,seguimiento,estados,datosCaso";

			const params: Record<string, any> = {
				archived: true,
				fields,
				page,
				// Archivadas ordenadas por último movimiento (5/11/2026), salvo que el modal pida otro
				// orden (instancia / carátula, 11/11/2026).
				sort: extra.sort || "lastMovement",
			};
			if (limit !== undefined) {
				params.limit = limit;
			}
			if (search && search.trim()) {
				params.search = search.trim();
			}
			// Filtros del modal (6/11/2026): responsable (me | ninguno | id) y juzgado (fuero|número). Siempre
			// se piden los conteos por juzgado para armar el selector con todas las opciones.
			if (extra.responsable) params.responsable = extra.responsable;
			if (extra.juzgado) params.juzgado = extra.juzgado;
			if (extra.sala) params.sala = extra.sala;
			if (extra.ubicacion) params.ubicacion = extra.ubicacion;
			params.facets = "juzgados,salas,ubicaciones";

			const response = await axios.get(`${import.meta.env.VITE_BASE_URL}/api/folders/group/${groupId}`, {
				params,
			});
			if (response.data.success) {
				dispatch({
					type: GET_ARCHIVED_FOLDERS,
					payload: {
						folders: response.data.folders,
						pagination: response.data.pagination,
						facets: response.data.facets,
					},
				});
				return {
					success: true,
					folders: response.data.folders,
					pagination: response.data.pagination,
				};
			}
			return { success: false };
		} catch (error) {
			dispatch({
				type: SET_FOLDER_ERROR,
				payload: axios.isAxiosError(error)
					? error.response?.data?.message || "Error al obtener folders archivados del grupo"
					: "Error desconocido",
			});
			return { success: false };
		}
	};

export const unarchiveFolders =
	(userId: string, folderIds: string[], options?: { headers?: Record<string, string> }) =>
	async (dispatch: Dispatch, getState: () => any) => {
		try {
			dispatch({ type: SET_FOLDER_LOADING });
			const response = await axios.post(
				`${import.meta.env.VITE_BASE_URL}/api/subscriptions/unarchive-items?userId=${userId}`,
				{
					resourceType: "folders",
					itemIds: folderIds,
				},
				{ headers: options?.headers },
			);

			if (response.data.success) {
				// Obtener los IDs de las carpetas que realmente fueron desarchivadas
				const unarchivedIds = response.data.unarchiveResult?.unarchivedIds || [];

				if (unarchivedIds.length > 0) {
					// Obtener los datos de los folders archivados desde el state para determinar cuáles están vinculados
					const state = getState();
					const archivedFolders: FolderData[] = state.folder.archivedFolders || [];
					const foldersToUnarchive = archivedFolders.filter((f) => unarchivedIds.includes(f._id));

					// Contar folders vinculados vs no vinculados
					let linkedCount = 0;
					let basicCount = 0;
					foldersToUnarchive.forEach((folder) => {
						if (isFolderLinkedToCausa(folder)) {
							linkedCount++;
						} else {
							basicCount++;
						}
					});

					// Si no encontramos algunos folders en el state, asumirlos como básicos
					const notFoundCount = unarchivedIds.length - foldersToUnarchive.length;
					basicCount += notFoundCount;

					// Enviar solo los IDs al reducer - el reducer buscará los datos completos en archivedFolders
					dispatch({
						type: UNARCHIVE_FOLDERS,
						payload: unarchivedIds,
					});
					// Incrementar contador de folders en userStats
					dispatch(incrementUserStat("folders", unarchivedIds.length));
					// Decrementar storage según el tipo de folder (vinculados pesan más)
					if (linkedCount > 0) {
						dispatch(updateUserStorage("folderLinked", -linkedCount));
					}
					if (basicCount > 0) {
						dispatch(updateUserStorage("folder", -basicCount));
					}

					return {
						success: true,
						message: `${unarchivedIds.length} causas desarchivadas exitosamente`,
					};
				} else {
					// Ninguna carpeta fue desarchivada (posiblemente por límites)
					// Importante: Despachar SET_FOLDER_ERROR para resetear isLoader
					const message = response.data.unarchiveResult?.message || "No se pudieron desarchivar las causas debido a los límites del plan.";
					dispatch({
						type: SET_FOLDER_ERROR,
						payload: message,
					});
					return {
						success: false,
						message,
						...unarchiveLimitDetails(response.status, response.data, message),
					};
				}
			} else {
				// Importante: Despachar SET_FOLDER_ERROR para resetear isLoader
				dispatch({
					type: SET_FOLDER_ERROR,
					payload: response.data.message || "No se pudieron desarchivar las causas.",
				});
				return {
					success: false,
					message: response.data.message || "No se pudieron desarchivar las causas.",
				};
			}
		} catch (error) {
			const errorMessage = axios.isAxiosError(error)
				? error.response?.data?.message || "Error al desarchivar causas."
				: "Error desconocido al desarchivar causas.";

			dispatch({
				type: SET_FOLDER_ERROR,
				payload: errorMessage,
			});
			return {
				success: false,
				message: errorMessage,
				...(axios.isAxiosError(error) ? unarchiveLimitDetails(error.response?.status, error.response?.data, errorMessage) : {}),
			};
		}
	};

/**
 * Detecta si un desarchivado se rechazó por el tope de carpetas activas del plan.
 * Hoy el hub responde 200 con unarchiveResult.exceeded y un mensaje
 * "Límite de carpetas activas alcanzado (X/Y)"; se acepta también un 403 con
 * `code: "plan_limit_reached"` y, como respaldo, el mensaje con "límite".
 */
export interface UnarchiveLimitDetails {
	limitReached?: boolean;
	code?: string;
	active?: number;
	planLimit?: number;
}

const unarchiveLimitDetails = (status: number | undefined, data: any, message: string): UnarchiveLimitDetails => {
	const code: string | undefined = data?.code || data?.unarchiveResult?.code;
	const limitReached =
		code === "plan_limit_reached" ||
		data?.unarchiveResult?.exceeded === true ||
		((status === 403 || status === 200) && /l[ií]mite/i.test(message || ""));
	if (!limitReached) return {};

	const toNum = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
	let active = toNum(data?.active) ?? toNum(data?.limitInfo?.currentCount);
	let planLimit = toNum(data?.planLimit) ?? toNum(data?.limit) ?? toNum(data?.limitInfo?.limit);
	const match = /\((\d+)\s*\/\s*(\d+)\)/.exec(message || "");
	if (match) {
		active = active ?? Number(match[1]);
		planLimit = planLimit ?? Number(match[2]);
	}
	return { limitReached: true, code: code || "plan_limit_reached", active, planLimit };
};

export interface GetFoldersByIdsResponse {
	success: boolean;
	folders: FolderData[];
	error?: string;
}

export const getFoldersByIds =
	(folderIds: string[]) =>
	async (dispatch: Dispatch): Promise<GetFoldersByIdsResponse> => {
		dispatch({ type: SET_FOLDER_LOADING });
		try {
			if (!folderIds || folderIds.length === 0) {
				dispatch({
					type: GET_FOLDERS_BY_IDS,
					payload: [],
				});
				return {
					success: true,
					folders: [],
				};
			}

			// Campos optimizados para vistas resumidas (usado en CustomerView)
			const fields = "_id,folderName,status";

			// Add timeout to the axios request
			const response = await axios.post(
				`${import.meta.env.VITE_BASE_URL}/api/folders/batch`,
				{
					folderIds,
					fields,
				},
				{
					timeout: 30000, // 30 seconds timeout
					withCredentials: true,
				},
			);

			if (Array.isArray(response.data.folders)) {
				dispatch({
					type: GET_FOLDERS_BY_IDS,
					payload: response.data.folders,
				});
				return { success: true, folders: response.data.folders };
			}

			// Invalid response format
			dispatch({
				type: SET_FOLDER_ERROR,
				payload: "Formato de respuesta inválido",
			});
			return {
				success: false,
				folders: [],
				error: "Formato de respuesta inválido",
			};
		} catch (error) {
			let errorMessage = "Error al obtener los folders";

			if (axios.isAxiosError(error)) {
				if (error.code === "ECONNABORTED") {
					errorMessage = "Tiempo de espera agotado al obtener las carpetas";
				} else if (error.response) {
					errorMessage = error.response.data?.message || errorMessage;
				}
			} else if (error instanceof Error) {
				errorMessage = error.message;
			}

			// Always dispatch error to ensure isLoader is set to false
			dispatch({
				type: SET_FOLDER_ERROR,
				payload: errorMessage,
			});

			return {
				success: false,
				folders: [],
				error: errorMessage,
			};
		}
	};

// Filtrar folders por criterios
interface FilterFoldersParams {
	status?: string;
	materia?: string;
	folderJuris?: string;
	folderFuero?: string;
	orderStatus?: string;
}

export const filterFolders = (filters: FilterFoldersParams) => async (dispatch: Dispatch, getState: any) => {
	try {
		const state = getState();
		const { folders, isInitialized } = state.folder;
		const auth = state.auth;
		const userId = auth.user?._id;

		// Si tenemos userId y no hay datos en cache, descargar todos primero
		if (userId && !isInitialized) {
			// Descargar todos los folders del usuario
			const result = await dispatch(getFoldersByUserId(userId) as any);
			if (!result.success) {
				return result;
			}
		}

		// Ahora filtrar localmente (ya sea de los datos existentes o recién descargados)
		const currentFolders = isInitialized ? folders : getState().folder.folders;

		// Verifica que currentFolders existe y es un array
		if (!Array.isArray(currentFolders)) {
			return { success: false, error: "No hay carpetas disponibles" };
		}

		// Filtrar folders según los criterios proporcionados
		let filteredFolders = currentFolders;

		if (filters.status) {
			filteredFolders = filteredFolders.filter((folder) => folder.status === filters.status);
		}
		if (filters.materia) {
			filteredFolders = filteredFolders.filter((folder) => folder.materia === filters.materia);
		}
		if (filters.folderJuris) {
			filteredFolders = filteredFolders.filter((folder) => folder.folderJuris === filters.folderJuris);
		}
		if (filters.folderFuero) {
			filteredFolders = filteredFolders.filter((folder) => folder.folderFuero === filters.folderFuero);
		}
		if (filters.orderStatus) {
			filteredFolders = filteredFolders.filter((folder) => folder.orderStatus === filters.orderStatus);
		}

		// Despachar la acción con los folders filtrados
		dispatch({
			type: SET_SELECTED_FOLDERS,
			payload: filteredFolders,
		});

		return { success: true, folders: filteredFolders };
	} catch (error) {
		const errorMessage = error instanceof Error ? error.message : "Error al filtrar carpetas";
		dispatch({
			type: SET_FOLDER_ERROR,
			payload: errorMessage,
		});
		return { success: false, error: errorMessage };
	}
};

// Action para resetear el estado (útil para logout)
export const resetFoldersState = () => ({
	type: RESET_FOLDERS_STATE,
});

// Vincular carpeta con causa judicial
/**
 * Desvincula la carpeta de su causa CONSERVÁNDOLA con todo su contenido.
 * Aplica a EJE y a los portales IOL, cuyo vínculo es por expediente; PJN, MEV y
 * SCBA se desvinculan por credenciales desde el perfil.
 */
export const unlinkFolderFromCausa = (folderId: string) => async (dispatch: Dispatch) => {
	try {
		dispatch({ type: SET_FOLDER_LOADING });
		const response = await axios.put(`${import.meta.env.VITE_BASE_URL}/api/folders/unlink-causa/${folderId}`);

		if (response.data.success) {
			dispatch({ type: UPDATE_FOLDER, payload: response.data.data });
			return { success: true, message: response.data.message, folder: response.data.data };
		}
		return { success: false, message: response.data.message || "No se pudo desvincular la carpeta." };
	} catch (error) {
		const errorMessage = axios.isAxiosError(error)
			? error.response?.data?.message || "Error al desvincular la carpeta."
			: "Error desconocido al desvincular la carpeta.";
		return { success: false, message: errorMessage };
	}
};

export const linkFolderToCausa =
	(
		folderId: string,
		linkData: {
			pjnCode?: string;
			number?: string;
			year?: string;
			overwrite?: boolean;
			pjn?: boolean;
			mev?: boolean;
			eje?: boolean;
			cuij?: string;
			navigationCode?: string;
			// Portales IOL: se manda uno solo en true.
			pjsalta?: boolean;
			pjcatamarca?: boolean;
			pjmendoza?: boolean;
		},
	) =>
	async (dispatch: Dispatch) => {
		try {
			dispatch({ type: SET_FOLDER_LOADING });
			const response = await axios.put(`${import.meta.env.VITE_BASE_URL}/api/folders/link-causa/${folderId}`, linkData);

			if (response.data.success) {
				// Las ramas del endpoint no son homogéneas: unas devuelven `folder` y
				// otras `data`. Sin este fallback, despachar `undefined` rompía el
				// reducer y el modal mostraba "Error desconocido" pese al 200 OK.
				const actualizado = response.data.folder ?? response.data.data;

				if (actualizado) {
					dispatch({ type: UPDATE_FOLDER, payload: actualizado });
				}

				return {
					success: true,
					message: response.data.message,
					folder: actualizado,
					causaInfo: response.data.causaInfo,
					isPivot: response.data.isPivot,
				};
			} else {
				return {
					success: false,
					message: response.data.message || "No se pudo vincular la causa.",
				};
			}
		} catch (error) {
			const errorMessage = axios.isAxiosError(error)
				? error.response?.data?.message || "Error al vincular la causa."
				: "Error desconocido al vincular la causa.";

			dispatch({
				type: SET_FOLDER_ERROR,
				payload: errorMessage,
			});

			return { success: false, message: errorMessage };
		}
	};

// Vincular carpeta con Poder Judicial de Buenos Aires (MEV)
export const linkFolderToPJBA =
	(folderId: string, linkData: { number: string; year: string; navigationCode: string; overwrite?: boolean }) =>
	async (dispatch: Dispatch) => {
		try {
			dispatch({ type: SET_FOLDER_LOADING });

			// Preparar el body con mev: true
			const requestBody = {
				...linkData,
				mev: true, // Indicador de que es una causa MEV
			};

			// Usar el endpoint correcto: /api/folders/link-causa/{folderId}
			const response = await axios.put(`${import.meta.env.VITE_BASE_URL}/api/folders/link-causa/${folderId}`, requestBody);

			if (response.data.success) {
				// Actualizar el folder en el store con los nuevos datos
				dispatch({
					type: UPDATE_FOLDER,
					payload: response.data.folder,
				});

				return {
					success: true,
					message: response.data.message,
					folder: response.data.folder,
					causaInfo: response.data.causaInfo,
					mev: response.data.mev,
				};
			} else {
				return {
					success: false,
					message: response.data.message || "No se pudo vincular la causa.",
					code: response.data.code,
				};
			}
		} catch (error) {
			const errorMessage = axios.isAxiosError(error)
				? error.response?.data?.message || "Error al vincular la causa."
				: "Error desconocido al vincular la causa.";
			// p.ej. MEV_CREDENTIAL_REQUIRED: el modal muestra los campos de credencial.
			const code = axios.isAxiosError(error) ? error.response?.data?.code : undefined;

			dispatch({
				type: SET_FOLDER_ERROR,
				payload: errorMessage,
			});

			return { success: false, message: errorMessage, code };
		}
	};

// Vincular carpeta con Poder Judicial de CABA (EJE)
export const linkFolderToEJE =
	(folderId: string, linkData: { cuij?: string; number?: string; year?: string; overwrite?: boolean }) => async (dispatch: Dispatch) => {
		try {
			dispatch({ type: SET_FOLDER_LOADING });

			const requestBody = {
				...linkData,
				eje: true,
			};

			const response = await axios.put(`${import.meta.env.VITE_BASE_URL}/api/folders/link-causa/${folderId}`, requestBody);

			if (response.data.success) {
				dispatch({
					type: UPDATE_FOLDER,
					payload: response.data.folder,
				});

				return {
					success: true,
					message: response.data.message,
					folder: response.data.folder,
					causaInfo: response.data.causaInfo,
					eje: response.data.eje,
				};
			} else {
				return {
					success: false,
					message: response.data.message || "No se pudo vincular la causa.",
				};
			}
		} catch (error) {
			const errorMessage = axios.isAxiosError(error)
				? error.response?.data?.message || "Error al vincular la causa."
				: "Error desconocido al vincular la causa.";

			dispatch({
				type: SET_FOLDER_ERROR,
				payload: errorMessage,
			});

			return { success: false, message: errorMessage };
		}
	};

// Action para guardar el ordenamiento seleccionado
export const setFolderSort = (sortBy: string, sortDesc: boolean) => ({
	type: SET_FOLDER_SORT,
	payload: { sortBy, sortDesc },
});

// ============================================
// ACCIONES PARA SELECCIÓN MÚLTIPLE DE CAUSAS
// ============================================

export interface PendingCausasResponse {
	success: boolean;
	causas: PendingCausa[];
	causaType: string | null;
	searchTerm: string | null;
	count: number;
	error?: string;
	tooManyResults?: boolean;
	searchTotalResults?: number | null;
}

export interface SelectCausaResponse {
	success: boolean;
	message?: string;
	folder?: FolderData;
	causa?: PendingCausa;
	error?: string;
}

/**
 * Obtener las causas pendientes de selección para un folder
 */
export const getPendingCausas =
	(folderId: string) =>
	async (dispatch: Dispatch): Promise<PendingCausasResponse> => {
		try {
			const response = await axios.get(`${import.meta.env.VITE_BASE_URL}/api/folders/pending-causas/${folderId}`);

			if (response.data.success) {
				return {
					success: true,
					causas: response.data.data.causas,
					causaType: response.data.data.causaType,
					searchTerm: response.data.data.searchTerm,
					count: response.data.data.count,
					// IOL-1: sample truncado por pivotMaxResults
					tooManyResults: !!response.data.data.tooManyResults,
					searchTotalResults: response.data.data.searchTotalResults ?? null,
				};
			}

			return {
				success: false,
				causas: [],
				causaType: null,
				searchTerm: null,
				count: 0,
				error: response.data.message || "Error al obtener causas pendientes",
			};
		} catch (error) {
			const errorMessage = axios.isAxiosError(error)
				? error.response?.data?.message || "Error al obtener causas pendientes"
				: "Error desconocido";

			return {
				success: false,
				causas: [],
				causaType: null,
				searchTerm: null,
				count: 0,
				error: errorMessage,
			};
		}
	};

/**
 * Seleccionar una causa de las pendientes y completar la vinculación
 */
export const selectPendingCausa =
	(folderId: string, causaId: string, overwrite: boolean = true) =>
	async (dispatch: Dispatch): Promise<SelectCausaResponse> => {
		try {
			dispatch({ type: SET_FOLDER_LOADING });

			const response = await axios.put(`${import.meta.env.VITE_BASE_URL}/api/folders/select-causa/${folderId}`, {
				causaId,
				overwrite,
			});

			if (response.data.success) {
				// Actualizar el folder en el store
				dispatch({
					type: UPDATE_FOLDER,
					payload: response.data.data.folder,
				});

				return {
					success: true,
					message: response.data.message,
					folder: response.data.data.folder,
					causa: response.data.data.causa,
				};
			}

			dispatch({
				type: SET_FOLDER_ERROR,
				payload: response.data.message || "Error al seleccionar la causa",
			});

			return {
				success: false,
				error: response.data.message || "Error al seleccionar la causa",
			};
		} catch (error) {
			const errorMessage = axios.isAxiosError(error)
				? error.response?.data?.message || "Error al seleccionar la causa"
				: "Error desconocido";

			dispatch({
				type: SET_FOLDER_ERROR,
				payload: errorMessage,
			});

			return {
				success: false,
				error: errorMessage,
			};
		}
	};

/**
 * Limpiar las causas pendientes sin seleccionar ninguna (cancelar selección)
 */
export const clearPendingCausas =
	(folderId: string) =>
	async (dispatch: Dispatch): Promise<{ success: boolean; error?: string }> => {
		try {
			dispatch({ type: SET_FOLDER_LOADING });

			const response = await axios.delete(`${import.meta.env.VITE_BASE_URL}/api/folders/pending-causas/${folderId}`);

			if (response.data.success) {
				// Actualizar el folder en el store
				dispatch({
					type: UPDATE_FOLDER,
					payload: response.data.data.folder,
				});

				return { success: true };
			}

			dispatch({
				type: SET_FOLDER_ERROR,
				payload: response.data.message || "Error al cancelar la selección",
			});

			return {
				success: false,
				error: response.data.message || "Error al cancelar la selección",
			};
		} catch (error) {
			const errorMessage = axios.isAxiosError(error)
				? error.response?.data?.message || "Error al cancelar la selección"
				: "Error desconocido";

			dispatch({
				type: SET_FOLDER_ERROR,
				payload: errorMessage,
			});

			return {
				success: false,
				error: errorMessage,
			};
		}
	};

export default folder;
