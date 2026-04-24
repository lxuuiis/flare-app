import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import { apiFetch } from '../utils/api';
import { useAuth } from './AuthContext';

const ChatContext = createContext(null);

export function ChatProvider({ children }) {
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
  const [messages, setMessages] = useState({});
  const [dmMessages, setDmMessages] = useState({});
  const [loadingGroups, setLoadingGroups] = useState(false);

  const fetchGroups = useCallback(async () => {
    setLoadingGroups(true);
    try {
      const data = await apiFetch('/groups');
      setGroups(data.groups ?? data);
    } catch (_) {
      // ignore network errors
    } finally {
      setLoadingGroups(false);
    }
  }, []);

  const fetchMessages = useCallback(async (groupId) => {
    const data = await apiFetch(`/messages?group_id=${groupId}`);
    const msgs = data.messages ?? data;
    setMessages((prev) => ({ ...prev, [groupId]: msgs }));
  }, []);

  const fetchDMs = useCallback(async (userId) => {
    const data = await apiFetch(`/messages/dm?with=${userId}`);
    const msgs = data.messages ?? data;
    setDmMessages((prev) => ({ ...prev, [userId]: msgs }));
  }, []);

  const sendMessage = useCallback(async (payload) => {
    const data = await apiFetch('/messages', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const newMsg = data.message ?? data;

    if (payload.group_id != null) {
      setMessages((prev) => ({
        ...prev,
        [payload.group_id]: [...(prev[payload.group_id] ?? []), newMsg],
      }));
    } else if (payload.receiver_id != null) {
      setDmMessages((prev) => ({
        ...prev,
        [payload.receiver_id]: [...(prev[payload.receiver_id] ?? []), newMsg],
      }));
    }
  }, []);

  const createGroup = useCallback(async (name, description, avatar_emoji) => {
    const data = await apiFetch('/groups', {
      method: 'POST',
      body: JSON.stringify({ name, description, avatar_emoji }),
    });
    const newGroup = data.group ?? data;
    setGroups((prev) => [newGroup, ...prev]);
    return newGroup;
  }, []);

  useEffect(() => {
    if (user) {
      fetchGroups();
    }
  }, [user, fetchGroups]);

  return (
    <ChatContext.Provider
      value={{
        groups,
        messages,
        dmMessages,
        loadingGroups,
        fetchGroups,
        fetchMessages,
        fetchDMs,
        sendMessage,
        createGroup,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used within a ChatProvider');
  return ctx;
}
