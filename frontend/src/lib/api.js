const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

export async function apiRequest(path, options = {}) {
  const { suppressSessionExpired = false, timeoutMs = 15000, ...requestOptions } = options;
  const headers = new Headers(requestOptions.headers);
  headers.set('Accept', 'application/json');
  const timeout = AbortSignal.timeout(timeoutMs);
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...requestOptions,
      signal: requestOptions.signal ? AbortSignal.any([requestOptions.signal, timeout]) : timeout,
      headers,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Não foi possível conectar ao serviço. Confira sua conexão e tente novamente.', { cause: error });
  }
  const contentType = response.headers.get('content-type') || '';
  let data = null;
  if (contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch (error) {
      if (error.name === 'AbortError') throw error;
    }
  }
  if (!response.ok) {
    const authorization = headers.get('Authorization');
    if (response.status === 401 && authorization?.startsWith('Bearer ') && !suppressSessionExpired) {
      notifySessionEnd(authorization.slice(7));
    }
    const error = new Error(data?.error || 'Não foi possível concluir a solicitação.');
    error.code = data?.code;
    error.status = response.status;
    throw error;
  }
  if (response.status !== 204 && data === null) throw new Error('O serviço retornou uma resposta inesperada. Tente novamente.');
  return data;
}

export function authHeaders(token) { return { Authorization: `Bearer ${token}` }; }

export function notifySessionEnd(token, notice) {
  window.dispatchEvent(new CustomEvent('paroquia:session-expired', { detail: { token, notice } }));
}
