import type { AccountRole } from "#shared/utils/planning";

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  image?: string | null;
  role: AccountRole;
}

interface Session {
  user: CurrentUser | null;
  organizationName: string | null;
}

export function useCurrentUser() {
  const user = useState<CurrentUser | null>("current-user", () => null);
  const organizationName = useState<string | null>("organization-name", () => null);
  const ready = useState("current-user-ready", () => false);

  const loggedIn = computed(() => Boolean(user.value));
  /** Servers enforce this again. */
  const isAdmin = computed(() => user.value?.role === "admin");

  async function refresh() {
    const session = await $fetch<Session>("/api/session");
    user.value = session.user;
    organizationName.value = session.organizationName;
    ready.value = true;
  }

  async function signOut() {
    await authClient.signOut();
    user.value = null;
    organizationName.value = null;
    // Workspace data belongs to the account that just left.
    clearNuxtData();
    await navigateTo("/login");
  }

  return { user, organizationName, ready, loggedIn, isAdmin, refresh, signOut };
}
