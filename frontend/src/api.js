const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const DEFAULT_TIMEOUT_MS = 35000;

export function getToken() {
  return localStorage.getItem('forma_token');
}

export function setSession(token, user) {
  localStorage.setItem('forma_token', token);
  localStorage.setItem('forma_user', JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem('forma_token');
  localStorage.removeItem('forma_user');
}

function formatErrorMessage(data) {
  if (Array.isArray(data?.errors) && data.errors.length) {
    const details = data.errors
      .map(item => (typeof item === 'string' ? item : item?.message))
      .filter(Boolean)
      .slice(0, 3);
    if (details.length) return details.join(' ');
  }
  return data?.message || 'Request failed.';
}

export async function api(path, options = {}) {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: externalSignal, ...fetchOptions } = options;
  const isFormData = typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(fetchOptions.headers || {})
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const res = await fetch(`${BASE}${path}`, {
      ...fetchOptions,
      headers,
      signal: controller.signal
    });
    const data = await res.json().catch(() => ({ message: 'Unexpected server response.' }));
    if (!res.ok) {
      if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/register')) {
        clearSession();
        window.dispatchEvent(new CustomEvent('forma:unauthorized'));
      }
      throw new Error(formatErrorMessage(data));
    }
    return data;
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error('The request timed out. Please check your connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
  }
}
