import { createSlice, nanoid } from '@reduxjs/toolkit';

const welcome = {
  id: 'welcome',
  role: 'sk',
  text: 'Namaste! Tell me what you feel like hearing — a song, a singer, a film, a decade or just a mood. Hindi, English and Hinglish all work.',
};

const assistantSlice = createSlice({
  name: 'assistant',
  initialState: { messages: [welcome], status: 'idle' },
  reducers: {
    addMessage: {
      reducer(state, { payload }) {
        state.messages.push(payload);
        if (state.messages.length > 60) state.messages.splice(1, state.messages.length - 60);
      },
      prepare(message) {
        return { payload: { id: nanoid(8), at: Date.now(), ...message } };
      },
    },
    resolveClarification(state, { payload: messageId }) {
      const message = state.messages.find((m) => m.id === messageId);
      if (message) message.resolved = true;
    },
    setStatus(state, { payload }) {
      state.status = payload;
    },
    clearConversation(state) {
      state.messages = [welcome];
      state.status = 'idle';
    },
  },
});

export const assistantActions = assistantSlice.actions;
export default assistantSlice.reducer;
