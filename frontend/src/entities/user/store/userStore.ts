import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { UserProfile } from '../model/types';

export interface UserState {
    profile: UserProfile | null;
}

const initialState: UserState = {
    profile: null,
};

const userSlice = createSlice({
    name: 'user',
    initialState,
    reducers: {
        setProfile(state, action: PayloadAction<UserProfile>) {
            state.profile = action.payload;
        },
        clearProfile(state) {
            state.profile = null;
        },
    },
});

export const { setProfile, clearProfile } = userSlice.actions;
export const userReducer = userSlice.reducer;

export const selectUserProfile = (state: { user: UserState }) => state.user.profile;
