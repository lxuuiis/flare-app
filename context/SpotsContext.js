import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import { apiFetch } from '../utils/api';
import { useAuth } from './AuthContext';

const SpotsContext = createContext(null);

const POLL_INTERVAL = 10000;

export function SpotsProvider({ children }) {
  const { user } = useAuth();
  const [spots, setSpots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const intervalRef = useRef(null);

  const refreshSpots = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch(`/spots?userId=${user.id}`);
      setSpots(data.spots ?? data);
    } catch (err) {
      setError(err.message ?? 'Failed to load spots');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refreshSpots();

    intervalRef.current = setInterval(() => {
      refreshSpots();
    }, POLL_INTERVAL);

    return () => {
      clearInterval(intervalRef.current);
    };
  }, [refreshSpots]);

  const addSpot = useCallback((spot) => {
    setSpots((prev) => [spot, ...prev]);
  }, []);

  const likeSpot = useCallback((spotId) => {
    setSpots((prev) =>
      prev.map((s) => {
        if (s.id !== spotId) return s;
        const liked = !s.liked;
        return {
          ...s,
          liked,
          like_count: liked ? (s.like_count ?? 0) + 1 : Math.max((s.like_count ?? 1) - 1, 0),
        };
      })
    );
  }, []);

  const removeSpot = useCallback((spotId) => {
    setSpots((prev) => prev.filter((s) => s.id !== spotId));
  }, []);

  return (
    <SpotsContext.Provider
      value={{ spots, loading, error, refreshSpots, addSpot, likeSpot, removeSpot }}
    >
      {children}
    </SpotsContext.Provider>
  );
}

export function useSpots() {
  const ctx = useContext(SpotsContext);
  if (!ctx) throw new Error('useSpots must be used within a SpotsProvider');
  return ctx;
}
