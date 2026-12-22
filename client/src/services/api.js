import axios from 'axios';

// The JWT lives in an HTTP-only cookie, so scripts never read or store it.
const http = axios.create({ baseURL: '/api', withCredentials: true });

http.interceptors.response.use((r) => r.data, (error) => {
  const e = new Error(error.response?.data?.message || 'Cannot reach the server');
  e.status = error.response?.status;
  if (e.status === 401 && !error.config.url.startsWith('/auth/')) window.location.assign('/login');
  return Promise.reject(e);
});

export default http;
