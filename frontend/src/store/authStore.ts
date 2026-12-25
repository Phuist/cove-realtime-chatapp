import { create } from 'zustand';
import { cleanupWebRTC } from '../features/call/hooks/useWebRTC';
import { useCallStore } from '../features/call/callStore';
import { disconnectSocket } from '../lib/socket';
import { useChatStore } from './chatStore';
import { useFriendStore } from './friendStore';

export interface User {
  _id: string;
  username: string;
  fullName: string;
  familyName?: string;
  givenName?: string;
  email?: string;
  avatar?: string;
  githubLinked?: boolean;
  googleLinked?: boolean;
  hasPassword?: boolean;
  isOnline?: boolean;
  lastSeenAt?: string;
}

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isInitializing: boolean;
  sessionVersion: number;
  setAuth: (user: User, accessToken: string) => void;
  setAccessToken: (accessToken: string) => void;
  setUser: (user: User) => void;
  logout: () => void;
  setInitializing: (isInitializing: boolean) => void;
}

const clearSessionData = () => {
  disconnectSocket();
  cleanupWebRTC();
  useCallStore.getState().resetCall();
  useChatStore.setState(useChatStore.getInitialState());
  useFriendStore.setState(useFriendStore.getInitialState());
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  isAuthenticated: false,
  isInitializing: true,
  sessionVersion: 0,

  setAuth: (user, accessToken) => {
    const current = get();
    const userChanged = current.user?._id !== user._id;
    if (userChanged) clearSessionData();
    set({
      user,
      accessToken,
      isAuthenticated: true,
      isInitializing: false,
      sessionVersion: current.sessionVersion + Number(userChanged),
    });
  },

  setAccessToken: (accessToken) =>
    set({
      accessToken,
      isAuthenticated: true,
    }),

  setUser: (user) => set({ user }),

  logout: () => {
    set({
      user: null,
      accessToken: null,
      isAuthenticated: false,
      isInitializing: false,
      sessionVersion: get().sessionVersion + 1,
    });
    clearSessionData();
  },

  setInitializing: (isInitializing) => set({ isInitializing }),
}));
