// One fetch helper: attaches the JWT, sends JSON or FormData (image upload), throws readable errors.
const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';
export const api = async (path, { method = 'GET', body } = {}) => {
  const form = body instanceof FormData;
  const res = await fetch(BASE + '/api' + path, {
    method, body: body && (form ? body : JSON.stringify(body)),
    headers: { ...(!form && { 'Content-Type': 'application/json' }), ...(localStorage.token && { Authorization: 'Bearer ' + localStorage.token }) }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
};
