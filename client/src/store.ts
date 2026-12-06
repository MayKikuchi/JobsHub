import { configureStore } from '@reduxjs/toolkit'

import { api } from './api/api'

// configureStore = createStore + combineReducers + thunk + Redux DevTools, with sensible defaults.
export const store = configureStore({
  reducer: {
    // RTK Query keeps its cache (data, loading/error status) under state.api.
    [api.reducerPath]: api.reducer,
  },
  // The API middleware runs the requests and manages cache lifetimes and invalidation.
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(api.middleware),
})

export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch
