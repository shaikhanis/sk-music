import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { api, ApiError, refreshSession, setAccessToken } from '../../services/api/client.js';

/**
 * Account state. `status`: checking → guest | signedIn. `server` says whether accounts exist
 * in this deployment at all (false = static build or no database configured).
 */
const initialState = { status: 'checking', user: null, server: null, syncing: false, syncError: null, unread: 0 };

const errorPayload = (err) => ({ status: err.status ?? 0, code: err.code ?? 'error', message: err.message, details: err.details ?? null });
const thunk = (type, fn) =>
  createAsyncThunk(type, async (arg, { rejectWithValue, dispatch, getState }) => {
    try {
      return await fn(arg, { dispatch, getState });
    } catch (err) {
      return rejectWithValue(errorPayload(err instanceof ApiError ? err : new ApiError(0, 'error', 'Something went wrong.')));
    }
  });

export const bootstrapAuth = thunk('auth/bootstrap', async () => {
  // First: do accounts exist in this deployment at all? (Always a 200, so no console noise.)
  const available = await api('/accounts', { token: null, noRetry: true })
    .then((r) => r.available === true)
    .catch(() => false);
  if (!available) return { user: null, server: false };
  try {
    const data = await refreshSession();
    return { user: data.user, server: true };
  } catch {
    setAccessToken(null);
    return { user: null, server: true };
  }
});

export const login = thunk('auth/login', async ({ email, password }) => {
  const data = await api('/auth/login', { method: 'POST', body: { email, password }, token: null, noRetry: true });
  setAccessToken(data.accessToken);
  return data.user;
});

export const register = thunk('auth/register', async ({ email, password, displayName }) => {
  const data = await api('/auth/register', { method: 'POST', body: { email, password, displayName }, token: null, noRetry: true });
  setAccessToken(data.accessToken);
  return data.user;
});

export const logout = thunk('auth/logout', async () => {
  try {
    await api('/auth/logout', { method: 'POST', noRetry: true });
  } finally {
    setAccessToken(null);
  }
  return true;
});

export const updateProfile = thunk('auth/updateProfile', async (changes) => api('/users/me', { method: 'PATCH', body: changes }));

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionEnded(state) {
      state.status = 'guest';
      state.user = null;
      state.unread = 0;
    },
    setUnread(state, { payload }) {
      state.unread = Math.max(0, Number(payload) || 0);
    },
    setSyncing(state, { payload }) {
      state.syncing = payload;
    },
    setSyncError(state, { payload }) {
      state.syncError = payload;
    },
    setUser(state, { payload }) {
      state.user = payload;
    },
  },
  extraReducers: (b) => {
    b.addCase(bootstrapAuth.fulfilled, (state, { payload }) => {
      state.server = payload.server;
      state.user = payload.user;
      state.status = payload.user ? 'signedIn' : 'guest';
    });
    for (const t of [login, register]) {
      b.addCase(t.fulfilled, (state, { payload }) => {
        state.user = payload;
        state.status = 'signedIn';
        state.server = true;
      });
    }
    for (const t of [logout.fulfilled, logout.rejected]) {
      b.addCase(t, (state) => {
        state.user = null;
        state.status = 'guest';
        state.unread = 0;
      });
    }
    b.addCase(updateProfile.fulfilled, (state, { payload }) => {
      state.user = payload;
    });
  },
});

export const authActions = authSlice.actions;
export default authSlice.reducer;

export const selectSignedIn = (s) => s.auth.status === 'signedIn';
export const selectIsAdmin = (s) => s.auth.user?.role === 'admin';
