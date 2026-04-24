import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiFetch, saveToken, loadToken, setAuthToken } from '../utils/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [avatarUri, setAvatarUri] = useState(null);

  useEffect(() => {
    async function restoreSession() {
      try {
        const storedToken = await loadToken();
        if (!storedToken) return;

        const storedUserId = await AsyncStorage.getItem('flare_user_id');
        if (!storedUserId) return;

        setToken(storedToken);

        const data = await apiFetch(`/users/${storedUserId}`);
        const userData = (data && data.user) ? data.user : data;
        if (userData) {
          setUser(userData);
          // Load local avatar image
          const uri = await AsyncStorage.getItem(`avatarUri_${storedUserId}`);
          if (uri) setAvatarUri(uri);
        }
      } catch (_) {
        await clearAuth();
      } finally {
        setLoading(false);
      }
    }

    restoreSession();
  }, []);

  async function clearAuth() {
    setAuthToken(null);
    setToken(null);
    setUser(null);
    await AsyncStorage.removeItem('flare_token');
    await AsyncStorage.removeItem('flare_user_id');
  }

  async function login(username, password) {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
      headers: { 'Content-Type': 'application/json' },
    });

    const { token: newToken, user: newUser } = data;

    await saveToken(newToken);
    await AsyncStorage.setItem('flare_user_id', String(newUser.id));

    setToken(newToken);
    setUser(newUser);

    // Load avatar if one was saved before
    const uri = await AsyncStorage.getItem(`avatarUri_${newUser.id}`);
    if (uri) setAvatarUri(uri); else setAvatarUri(null);

    return data;
  }

  async function register(username, password, display_name) {
    const data = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password, display_name }),
      headers: { 'Content-Type': 'application/json' },
    });

    const { token: newToken, user: newUser } = data;

    await saveToken(newToken);
    await AsyncStorage.setItem('flare_user_id', String(newUser.id));

    setToken(newToken);
    setUser(newUser);
    setAvatarUri(null);

    return data;
  }

  async function logout() {
    await clearAuth();
  }

  function updateUser(data) {
    setUser((prev) => (prev ? { ...prev, ...data } : data));
  }

  async function updateAvatarUri(uri) {
    setAvatarUri(uri);
    if (user?.id) {
      if (uri) await AsyncStorage.setItem(`avatarUri_${user.id}`, uri);
      else await AsyncStorage.removeItem(`avatarUri_${user.id}`);
    }
  }

  return (
    <AuthContext.Provider value={{ user, token, loading, avatarUri, login, register, logout, updateUser, updateAvatarUri }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
