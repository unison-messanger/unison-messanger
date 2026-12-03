import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { getChatById } from '../api/getChatById';
import type { Chat } from '../model/types';

export const fetchChat = createAsyncThunk('chat/fetchChat', async (id: string) => {
    return getChatById(id);
});

interface ChatState {
    chat: Chat | null;
    error: string | null;
    loading: boolean;
    requestId: string | null;
}

const initialState: ChatState = {
    chat: null,
    error: null,
    loading: false,
    requestId: null,
};

export const chatSlice = createSlice({
    name: 'chat',
    initialState,
    reducers: {
        clearChat(state) {
            state.chat = null;
            state.error = null;
            state.loading = false;
            state.requestId = null;
        },
    },
    extraReducers: (builder) => {
        builder.addCase(fetchChat.pending, (state, action) => {
            state.requestId = action.meta.requestId;
            state.loading = state.chat?.id !== action.meta.arg;
            state.error = null;
            if (state.loading) state.chat = null;
        });
        builder.addCase(fetchChat.fulfilled, (state, action) => {
            if (state.requestId !== action.meta.requestId) return;
            state.requestId = null;
            state.loading = false;
            state.chat = action.payload;
        });
        builder.addCase(fetchChat.rejected, (state, action) => {
            if (state.requestId !== action.meta.requestId) return;
            state.requestId = null;
            state.loading = false;
            if (!state.chat) state.error = action.error.message ?? 'Failed to fetch chat';
        });
    },
});

export const { clearChat } = chatSlice.actions;
export const chatReducer = chatSlice.reducer;

export const selectChat = (state: { chat: ChatState }) => state.chat.chat;
export const selectChatLoading = (state: { chat: ChatState }) => state.chat.loading;
export const selectChatError = (state: { chat: ChatState }) => state.chat.error;
