
import { createStore } from "@/lib/create-store";
import { platform, usePlatform, type AppUser, type Role } from "@/data/platform";
import {
  loginWithPassword,
  fetchCurrentUser,
  getStoredToken,
  onUnauthorized,
  setStoredToken,
  type CurrentUserResponse,
  type LoginResponse,
} from "@/lib/api-client";

export interface AuthStoreState {
  userId: string | null;
  token: string | null;
  user: AppUser | null;
  isRestoring: boolean;
}

export function mapBackendRole(backendRole: string): Role {
  if (backendRole === "faculty") return "reviewer";
  if (backendRole === "admin") return "admin";
  return "learner";
}

function syncUserToPlatform(
  backendUser: { id: string; name: string; email: string; role: string },
): AppUser {
  const currentUsers = platform.get().users;
  const existing = currentUsers.find(
    (u) =>
      u.id === backendUser.id ||
      u.email.toLowerCase() === backendUser.email.toLowerCase(),
  );

  // Backend authorization roles must come exclusively from the backend.
  // Existing local users may contribute profile metadata, never permissions.
  const mappedRole = mapBackendRole(backendUser.role);

  const appUser: AppUser = {
    id: backendUser.id,
    name: backendUser.name,
    email: backendUser.email,
    role: mappedRole,
    creatorType: existing?.creatorType,
    department:
      existing?.department ??
      (mappedRole === "reviewer" ? "FET Faculty" : undefined),
    timeMultiplier: existing?.timeMultiplier,
  };

  platform.update((s) => {
    const withoutUser = s.users.filter((u) => u.id !== appUser.id);
    return { ...s, users: [...withoutUser, appUser] };
  });

  return appUser;
}

const auth = createStore<AuthStoreState>("jfet-auth-v1", () => {
  const token = getStoredToken();

  return {
    userId: null,
    token,
    user: null,
    isRestoring: Boolean(token),
  };
});

let restorationPromise: Promise<AppUser | null> | null = null;

// Keep in-memory auth state synchronized whenever any API call receives HTTP 401.
onUnauthorized(() => {
  auth.set({
    userId: null,
    token: null,
    user: null,
    isRestoring: false,
  });
});

export const signInDemo = (userId: string) => {
  const user = platform.get().users.find((u) => u.id === userId) ?? null;
  auth.set({ userId, token: null, user, isRestoring: false });
};

export const signInByEmail = (email: string): AppUser | null => {
  const u = platform
    .get()
    .users.find(
      (x) => x.email.toLowerCase() === email.trim().toLowerCase(),
    );

  if (u) {
    auth.set({
      userId: u.id,
      token: null,
      user: u,
      isRestoring: false,
    });
  }

  return u ?? null;
};

export async function signIn(
  email: string,
  password: string,
): Promise<AppUser> {
  const res: LoginResponse = await loginWithPassword(email, password);
  setStoredToken(res.access_token);

  const appUser = syncUserToPlatform({
    id: res.user_id,
    name: res.name,
    email,
    role: res.role,
  });

  auth.set({
    userId: appUser.id,
    token: res.access_token,
    user: appUser,
    isRestoring: false,
  });

  return appUser;
}

export async function initializeAuth(): Promise<AppUser | null> {
  if (restorationPromise) return restorationPromise;

  const token = getStoredToken();

  if (!token) {
    if (auth.get().token) {
      auth.set({
        userId: null,
        token: null,
        user: null,
        isRestoring: false,
      });
    } else {
      auth.update((state) => ({ ...state, isRestoring: false }));
    }

    return null;
  }

  auth.update((state) => ({ ...state, token, isRestoring: true }));

  restorationPromise = (async () => {
    try {
      const userRes: CurrentUserResponse = await fetchCurrentUser(token);

      // A newer sign-in or sign-out supersedes this request's result.
      if (getStoredToken() !== token) {
        if (auth.get().token === token) {
          auth.set({
            userId: null,
            token: null,
            user: null,
            isRestoring: false,
          });
        }

        return auth.get().user;
      }

      const appUser = syncUserToPlatform(userRes);

      auth.set({
        userId: appUser.id,
        token,
        user: appUser,
        isRestoring: false,
      });

      return appUser;
    } catch {
      // Do not clear a token created by a newer successful sign-in.
      if (auth.get().token === token) {
        setStoredToken(null);
        auth.set({
          userId: null,
          token: null,
          user: null,
          isRestoring: false,
        });
      }

      return auth.get().user;
    } finally {
      restorationPromise = null;
    }
  })();

  return restorationPromise;
}

export const signOut = () => {
  setStoredToken(null);
  auth.set({
    userId: null,
    token: null,
    user: null,
    isRestoring: false,
  });
};

export function useAuth() {
  const state = auth.use();
  const users = usePlatform().users;

  const user =
    state.user ??
    (state.userId
      ? users.find((u) => u.id === state.userId) ?? null
      : null);

  const isRestoring =
    state.isRestoring ?? Boolean(getStoredToken());

  return {
    user,
    role: user?.role ?? null,
    token: state.token,
    isSignedIn: !!user,
    isRestoring,
  };
}
