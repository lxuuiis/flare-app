import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE_URL = 'http://192.168.2.139:3001/api';

let authToken = null;

export function setAuthToken(token) {
  authToken = token;
}

export function getAuthToken() {
  return authToken;
}

export async function saveToken(token) {
  authToken = token;
  if (token) {
    await AsyncStorage.setItem('flare_token', token);
  } else {
    await AsyncStorage.removeItem('flare_token');
  }
}

export async function loadToken() {
  const token = await AsyncStorage.getItem('flare_token');
  if (token) {
    authToken = token;
  }
  return token;
}

export async function apiFetch(path, options = {}) {
  const url = BASE_URL + path;

  const headers = { ...(options.headers || {}) };

  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }

  if (options.body && typeof options.body === 'string') {
    headers['Content-Type'] = 'application/json';
  } else if (options.body && typeof options.body === 'object') {
    headers['Content-Type'] = 'application/json';
    options = { ...options, body: JSON.stringify(options.body) };
  }

  const response = await fetch(url, { ...options, headers });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const data = await response.json();
      if (data && data.message) {
        message = data.message;
      } else if (data && data.error) {
        message = data.error;
      }
    } catch (_) {
      // ignore parse errors
    }
    throw new Error(message);
  }

  const text = await response.text();
  if (!text) return null;
  return JSON.parse(text);
}

export const api = {
  get(path) {
    return apiFetch(path, { method: 'GET' });
  },
  post(path, body) {
    return apiFetch(path, { method: 'POST', body });
  },
  put(path, body) {
    return apiFetch(path, { method: 'PUT', body });
  },
  delete(path) {
    return apiFetch(path, { method: 'DELETE' });
  },
};

export default api;
