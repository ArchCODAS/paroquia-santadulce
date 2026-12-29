export const publicationsAdminPath = '/secretaria/publicacoes';
export const isPublicationsAdminPath = (path) => /^\/secretaria\/publicacoes(?:\/nova|\/[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}\/editar)?\/?$/i.test(path);
export const isPublicationEditorPath = (path) => isPublicationsAdminPath(path) && path.replace(/\/$/, '') !== publicationsAdminPath;
