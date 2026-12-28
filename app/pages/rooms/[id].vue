<script lang="ts" setup>
import { useClipboard } from "@vueuse/core";
import type { Room, Story, TransferCandidate } from "~/types/room";
import { DEFAULT_CARD_VALUES } from "~/utils/card-decks";

const route = useRoute();

const roomId = computed(() => String(route.params.id));
const { user, refresh: refreshCurrentUser } = useCurrentUser();
const toast = useToast();
const { copy, copied } = useClipboard({ legacy: true });
const posthog = usePostHog();

const isEditModalOpen = ref(false);
const isDeleteModalOpen = ref(false);
const isNewStoryModalOpen = ref(false);
const isStoryEditModalOpen = ref(false);
const isStoryDeleteModalOpen = ref(false);
const isStoryCompleteModalOpen = ref(false);
const isStoryVotesModalOpen = ref(false);
const selectedStory = ref<Story | null>(null);
const isJoinModalOpen = ref(false);
const isJoiningRoom = ref(false);
const joinDisplayName = ref("");
const pokeBurstKey = ref(0);
const {
    token: turnstileToken,
    failed: turnstileFailed,
    siteKey: turnstileSiteKey,
    enabled: turnstileEnabled,
    solved: turnstileSolved,
    headers: turnstileHeaders,
    reset: resetTurnstile,
} = useAuthTurnstile();

const {
    data: inviteRoom,
    status: inviteStatus,
    error: inviteError,
} = await useAsyncData(
    () => `room-invite-${roomId.value}`,
    () => $fetch<{ id: string; name: string; description: string | null }>(`/api/rooms/${roomId.value}/invite`),
    { watch: [roomId] },
);

const {
    data: roomAccess,
    status: roomStatus,
    error: roomError,
    refresh: refreshAccess,
} = await useAsyncData(
    () => `room-access-${roomId.value}`,
    async () => {
        if (!user.value) return null;
        return $fetch<{ room: Room; isParticipant: boolean }>(`/api/rooms/${roomId.value}`);
    },
    {
        watch: [user, roomId],
    },
);

const initialRoom = computed(() => roomAccess.value?.room ?? null);
const hasRoomLoadFailed = computed(() => {
    if (inviteError.value) return true;
    if (!user.value || roomStatus.value === "idle" || roomStatus.value === "pending") return false;

    return Boolean(roomError.value) || !roomAccess.value || !initialRoom.value;
});
const hasJoinedRoom = computed(() => Boolean(initialRoom.value && roomAccess.value?.isParticipant));

watch(
    [inviteStatus, roomStatus, roomAccess, hasRoomLoadFailed, user],
    ([publicStatus, accessStatus, access, loadFailed, currentUser]) => {
        if (publicStatus === "idle" || publicStatus === "pending") return;
        if (currentUser && (accessStatus === "idle" || accessStatus === "pending")) return;

        if (loadFailed || (currentUser && !access)) {
            isJoinModalOpen.value = false;
            return;
        }

        isJoinModalOpen.value = !access?.isParticipant;
        if (currentUser?.isAnonymous && currentUser.name !== "Guest" && !joinDisplayName.value) {
            joinDisplayName.value = currentUser.name;
        }
    },
    { immediate: true },
);

async function joinRoom() {
    if (!canJoinRoom.value) return;

    isJoiningRoom.value = true;

    try {
        if (!user.value) {
            // Anonymous sign-in is captcha-gated; tokens are single-use either way.
            const result = await authClient.signIn.anonymous({
                fetchOptions: { headers: turnstileHeaders() },
            });
            resetTurnstile();
            if (result.error) throw new Error(result.error.message || "Unable to start a guest session.");
            await refreshCurrentUser();
        }

        await $fetch(`/api/rooms/${roomId.value}/join`, {
            method: "POST",
            body: user.value?.isAnonymous ? { name: joinDisplayName.value } : {},
        });
        await Promise.all([refreshCurrentUser(), refreshAccess()]);
        posthog?.capture("room_joined", { room_id: roomId.value, is_guest: Boolean(user.value?.isAnonymous) });
        isJoinModalOpen.value = false;
    } catch (error: any) {
        toast.add({
            title: "Unable to join room",
            description: error?.data?.message ?? error.message,
            color: "error",
        });
    } finally {
        isJoiningRoom.value = false;
    }
}

const joinModalTitle = computed(() => {
    if (inviteRoom.value?.name) return inviteRoom.value.name;
    if (room.value?.name) return room.value.name;
    return "Join this room";
});

const joinModalDescription = computed(() => {
    if (inviteRoom.value?.description) return inviteRoom.value.description;
    if (room.value?.description) return room.value.description;
    return "You've been invited to collaborate in this planning poker room.";
});

const isRoomLoading = computed(() => {
    if (inviteStatus.value === "idle" || inviteStatus.value === "pending") return true;
    return Boolean(user.value && (roomStatus.value === "idle" || roomStatus.value === "pending"));
});

const needsJoinChallenge = computed(() => !user.value);
const canJoinRoom = computed(() => {
    if (isJoiningRoom.value) return false;
    if (needsJoinChallenge.value && !turnstileSolved.value) return false;
    if (!user.value || user.value.isAnonymous) return joinDisplayName.value.trim().length >= 2;
    return true;
});

const notNowPath = computed(() => user.value && !user.value.isAnonymous ? "/rooms" : "/");
const authRedirect = computed(() => route.fullPath);

const showRoomError = computed(() => {
    return hasRoomLoadFailed.value;
});

const realtime = useRoomRealtime(roomId, hasJoinedRoom);
const connectionStatus = realtime.status;
const realtimeError = realtime.error;
const room = computed(() => realtime.room.value ?? initialRoom.value);

const canEdit = computed(() => {
    return !!(
        user.value &&
        room.value &&
        room.value.adminUserId === user.value.id
    );
});

const currentRoomCreatorId = computed(() => room.value?.adminUserId);

// Composables
const {
    stories,
    activeStory,
    isVoting,
    isVoted,
    isStoryActionPending,
    pendingStoryActionType,
    setActive,
    startVote,
    stopVote,
    completeStory,
    refreshStories,
    updateStoryLocally,
    removeStoryLocally,
} = useRoomStories(roomId, realtime, hasJoinedRoom);

const storyLinks = ref<Record<string, string>>({});
watch([roomId, hasJoinedRoom, () => user.value?.id, () => stories.value.map(s => s.id).join(",")],
    async ([id, joined, viewer, ids], _, onCleanup) => {
        let current = true;
        onCleanup(() => { current = false; });
        storyLinks.value = {};
        if (!joined || !viewer || !ids || user.value?.isAnonymous) return;
        const links = await $fetch<Record<string, string>>(`/api/rooms/${id}/links`).catch(() => ({}));
        if (current) storyLinks.value = links;
    }, { immediate: true });

const { votes, selectedCard, selectCard, voteError } = useRoomVotes(
    roomId,
    realtime,
    activeStory,
    isVoting,
    hasJoinedRoom,
);

const { players, pokeUsers, lastPokeId } = useRoomPresence(roomId, realtime);

const allVotesCounted = computed(() => {
    if (!isVoting.value) return false;

    const onlinePlayers = players.value.filter((player) => player.isOnline);
    return (
        onlinePlayers.length > 0 &&
        onlinePlayers.every((player) => votes.value[player.id] !== undefined)
    );
});

watch(lastPokeId, (value) => {
    if (!value) return;
    pokeBurstKey.value += 1;
});

function handlePokeUsers() {
    posthog?.capture("poke_team_clicked", { room_id: roomId.value });
    pokeUsers();
}

const transferCandidates = computed<TransferCandidate[]>(() =>
    players.value
        .filter((player) => player.id !== currentRoomCreatorId.value && !player.isAnonymous)
        .map((player) => ({
            id: player.id,
            name: player.name,
            avatar: player.avatar,
            isOnline: player.isOnline,
            isAnonymous: player.isAnonymous,
        })),
);

// Modal handlers
function openEditModal(): void {
    isEditModalOpen.value = true;
}

function onEditStory(story: Story) {
    selectedStory.value = story;
    isStoryEditModalOpen.value = true;
}

function onDeleteStory(story: Story) {
    selectedStory.value = story;
    isStoryDeleteModalOpen.value = true;
}

function onStoryEditSuccess(story: Story) {
    updateStoryLocally(story.id, story);
    selectedStory.value = story;
    if (!realtime.isConnected.value) void refreshStories();
}

function onViewVotes(story: Story) {
    selectedStory.value = story;
    isStoryVotesModalOpen.value = true;
}

function onStoryDeleteSuccess() {
    if (selectedStory.value) removeStoryLocally(selectedStory.value.id);
    selectedStory.value = null;
    isStoryDeleteModalOpen.value = false;
    if (!realtime.isConnected.value) void refreshStories();
}

function onStoriesCreated() {
    if (!realtime.isConnected.value) void refreshStories();
}

async function onRoomEditSuccess() {
    // An admin transfer can change the caller's guest room ownership.
    await Promise.all([
        refreshAccess(),
        realtime.isConnected.value ? Promise.resolve() : realtime.refresh(),
        refreshCurrentUser(),
    ]);
}

async function copyRoomUrl(): Promise<void> {
    const inviteUrl = new URL(`/rooms/${roomId.value}`, window.location.origin).toString();

    await copy(inviteUrl);
    toast.add(copied.value
        ? { title: "Copied!", description: "Room URL copied to clipboard.", color: "success" }
        : { title: "Couldn't copy the link", description: inviteUrl, color: "warning" });
}

watch(stories, (nextStories) => {
    const selected = selectedStory.value;
    if (!selected) return;

    const latestStory = nextStories.find((story) => story.id === selected.id);
    if (latestStory) {
        selectedStory.value = latestStory;
        return;
    }

    isStoryEditModalOpen.value = false;
    isStoryDeleteModalOpen.value = false;
    isStoryVotesModalOpen.value = false;
    selectedStory.value = null;
});
</script>

<template>
    <div
        v-if="isRoomLoading"
        class="flex justify-center items-center h-screen"
    >
        <UProgress animation="carousel" />
    </div>

    <div
        v-else-if="showRoomError"
        class="container mx-auto p-8 text-center"
    >
        <h1 class="text-2xl font-bold text-error-500">Error</h1>
        <p class="text-neutral-500">Room not found or could not be loaded.</p>
        <UButton
            :to="notNowPath"
            color="neutral"
            variant="ghost"
            class="mt-4"
            icon="i-lucide-arrow-left"
        >
            {{ user && !user.isAnonymous ? "Back to rooms" : "Back to home" }}
        </UButton>
    </div>

    <div v-else-if="!hasJoinedRoom" class="min-h-screen">
        <UModal
            v-model:open="isJoinModalOpen"
            :dismissible="false"
            title="Room Invitation"
            :description="joinModalDescription"
            :ui="{ content: 'sm:max-w-lg' }"
        >
            <template #body>
                <div class="flex flex-col gap-4">
                    <div
                        class="rounded-lg border border-neutral-200 dark:border-neutral-800 p-4 bg-neutral-50 dark:bg-neutral-900/70"
                    >
                        <p
                            class="text-xs uppercase tracking-wide text-neutral-500"
                        >
                            Room
                        </p>
                        <p class="text-lg font-semibold text-neutral-900 dark:text-white">
                            {{ joinModalTitle }}
                        </p>
                        <p class="text-sm text-neutral-500 mt-2">
                        Room ID: {{ roomId }}
                        </p>
                    </div>

                    <UFormField
                        v-if="!user || user.isAnonymous"
                        label="Your name"
                        required
                    >
                        <UInput
                            v-model="joinDisplayName"
                            autofocus
                            maxlength="80"
                            placeholder="How teammates will see you"
                            icon="i-lucide-user"
                            class="w-full"
                            @keyup.enter="joinRoom"
                        />
                    </UFormField>

                    <ClientOnly>
                        <TurnstileWidget
                            v-if="needsJoinChallenge && turnstileEnabled"
                            ref="turnstileWidget"
                            v-model="turnstileToken"
                            :site-key="turnstileSiteKey"
                            :action="AUTH_TURNSTILE_ACTION"
                            @error="turnstileFailed = true"
                        />
                    </ClientOnly>
                    <p v-if="turnstileFailed" class="text-xs text-error-400" role="alert">
                        The security check could not load. Please refresh and try again.
                    </p>

                    <p v-if="!user || user.isAnonymous" class="text-xs text-neutral-500">
                        Prefer a permanent profile?
                        <NuxtLink :to="{ path: '/login', query: { redirectTo: authRedirect } }" class="text-neutral-300 hover:text-white">Log in</NuxtLink>
                        or
                        <NuxtLink :to="{ path: '/signup', query: { redirectTo: authRedirect } }" class="text-neutral-300 hover:text-white">sign up</NuxtLink>.
                    </p>

                    <div class="flex justify-end gap-2">
                        <UButton
                            :to="notNowPath"
                            color="neutral"
                            variant="ghost"
                            label="Not now"
                        />
                        <UButton
                            color="primary"
                            :loading="isJoiningRoom"
                            :disabled="!canJoinRoom"
                            label="Join room"
                            @click="joinRoom"
                        />
                    </div>
                </div>
            </template>
        </UModal>
    </div>

    <div v-else class="room-page">
        <ClientOnly>
            <RoomBirdBurst :burst-key="pokeBurstKey" />
        </ClientOnly>

        <div class="room-shell">
            <main class="room-main">
                <header class="room-header">
                    <div>
                        <p class="room-kicker">PLANNING ROOM · {{ roomId.slice(0, 8) }}</p>
                        <h1>{{ room?.name }}</h1>
                        <p class="room-description">{{ room?.description || "Estimate together, then reveal as a team." }}</p>
                    </div>
                    <RoomControls
                        :can-edit="canEdit"
                        @invite-teammate="copyRoomUrl"
                        @edit-room="openEditModal"
                        @delete-room="isDeleteModalOpen = true"
                    >
                        <template v-if="canEdit && activeStory">
                            <UButton
                                v-if="pendingStoryActionType === 'startVote'"
                                size="sm"
                                color="primary"
                                variant="subtle"
                                icon="i-lucide-loader-circle"
                                loading
                                disabled
                            >
                                Starting Vote
                            </UButton>
                            <UButton
                                v-else-if="pendingStoryActionType === 'stopVote'"
                                size="sm"
                                color="error"
                                variant="subtle"
                                icon="i-lucide-loader-circle"
                                loading
                                disabled
                            >
                                Stopping Vote
                            </UButton>
                            <UButton
                                v-else-if="isVoting"
                                size="sm"
                                color="error"
                                variant="subtle"
                                icon="i-lucide-square"
                                :disabled="isStoryActionPending"
                                @click="stopVote"
                            >
                                Stop Vote
                            </UButton>
                            <template v-else-if="isVoted">
                                <UButton
                                    size="sm"
                                    color="primary"
                                    variant="subtle"
                                    icon="i-lucide-rotate-ccw"
                                    :disabled="isStoryActionPending"
                                    @click="startVote"
                                >
                                    Restart Vote
                                </UButton>
                                <UButton
                                    size="sm"
                                    color="success"
                                    variant="subtle"
                                    icon="i-lucide-check-circle"
                                    :disabled="isStoryActionPending"
                                    @click="isStoryCompleteModalOpen = true"
                                >
                                    Complete Story
                                </UButton>
                            </template>
                            <UButton
                                v-else
                                size="sm"
                                color="primary"
                                variant="solid"
                                icon="i-lucide-play-circle"
                                :disabled="isStoryActionPending"
                                @click="startVote"
                            >
                                Start Vote
                            </UButton>
                        </template>
                    </RoomControls>
                </header>

                <section class="vote-stage">
                    <div v-if="canEdit && allVotesCounted" class="vote-complete-badge" aria-live="polite">
                        <UBadge
                            label="All votes counted"
                            icon="i-lucide-circle-check"
                            color="success"
                            variant="subtle"
                            size="sm"
                        />
                    </div>

                    <div class="current-story">
                        <template v-if="activeStory">
                            <span>CURRENT STORY</span>
                            <h2>{{ activeStory.title }}</h2>
                            <div class="story-state" :class="{ live: isVoting }">
                                <i />
                                {{ isVoting ? "Voting open" : isVoted ? "Votes revealed" : "Ready to vote" }}
                                <RoomTimer v-if="isVoting" :story="activeStory" />
                            </div>
                        </template>
                        <template v-else>
                            <span>CURRENT STORY</span>
                            <h2>No active story</h2>
                            <p class="empty-story-copy">Choose a story below to prepare the next vote.</p>
                        </template>
                    </div>

                    <RoomVoteResults
                        v-if="isVoted"
                        :votes="votes"
                        :cards="room?.cardValues ?? DEFAULT_CARD_VALUES"
                    />
                    <RoomPokerTable
                        v-else
                        :cards="room?.cardValues ?? DEFAULT_CARD_VALUES"
                        :model-value="selectedCard"
                        :is-voting="isVoting"
                        @update:model-value="selectCard"
                    />

                    <div class="stage-feedback" aria-live="polite">
                        <p v-if="voteError" class="stage-alert" role="alert">
                            <UIcon name="i-lucide-circle-alert" aria-hidden="true" />
                            {{ voteError }}
                        </p>
                        <p v-else-if="realtimeError && connectionStatus !== 'connected'" class="stage-notice">
                            <UIcon name="i-lucide-wifi-off" aria-hidden="true" />
                            {{ realtimeError }}
                        </p>
                    </div>
                </section>

                <RoomStoriesPanel
                    :links="storyLinks"
                    :stories="stories"
                    :can-manage="canEdit"
                    @new-story="isNewStoryModalOpen = true"
                    @set-active="setActive"
                    @edit="onEditStory"
                    @delete="onDeleteStory"
                    @view-votes="onViewVotes"
                />
            </main>

            <RoomSidebar
                :players="players"
                :active-story="activeStory"
                :is-voted="isVoted"
                :votes="votes"
                :connection-status="connectionStatus"
                :can-poke="canEdit"
                @poke-users="handlePokeUsers"
            />
        </div>

        <!-- Edit Room Modal -->
        <RoomEditModal
            v-model="isEditModalOpen"
            :room="room ?? null"
            :transfer-candidates="transferCandidates"
            @success="onRoomEditSuccess"
        />

        <!-- New Story Modal -->
        <RoomNewStoryModal
            v-model="isNewStoryModalOpen"
            :room="room ?? null"
            @success="onStoriesCreated"
        />

        <!-- Delete Room Modal -->
        <RoomDeleteModal v-model="isDeleteModalOpen" :room="room ?? null" />

        <!-- Story Edit/Delete Modals -->
        <RoomStoryEditModal
            v-model="isStoryEditModalOpen"
            :story="selectedStory"
            @success="onStoryEditSuccess"
        />
        <RoomStoryDeleteModal
            v-model="isStoryDeleteModalOpen"
            :story="selectedStory"
            @success="onStoryDeleteSuccess"
        />

        <!-- Story Complete Confirmation Modal -->
        <RoomStoryCompleteModal
            v-model="isStoryCompleteModalOpen"
            :story="activeStory ?? null"
            :cards="room?.cardValues ?? DEFAULT_CARD_VALUES"
            @confirm="completeStory"
        />

        <!-- Story Votes Modal -->
        <RoomStoryVotesModal
            v-model="isStoryVotesModalOpen"
            :story="selectedStory"
            :card-values="room?.cardValues ?? DEFAULT_CARD_VALUES"
        />
    </div>
</template>

<style scoped>
.room-page {
    min-height: calc(100dvh - 4rem);
    padding-block: 1.5rem;
}

.room-shell {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 17rem;
    min-height: calc(100dvh - 8rem);
    color: #d4d4d8;
    border: 1px solid rgba(255, 255, 255, 0.11);
    background: #0a0a0c;
    box-shadow: 0 28px 80px rgba(0, 0, 0, 0.34);
}

.room-main {
    display: flex;
    min-width: 0;
    flex-direction: column;
}

.room-header {
    display: flex;
    min-height: 7rem;
    align-items: center;
    justify-content: space-between;
    gap: 2rem;
    padding: 1.4rem 1.75rem;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.room-kicker,
.current-story > span,
.story-state {
    font-size: 0.72rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
}

.room-kicker { color: #60a5fa; }
.room-header h1 { margin-top: 0.4rem; color: #fafafa; font-size: 1.35rem; font-weight: 600; }
.room-description { margin-top: 0.3rem; color: #b4b4bd; font-size: 0.86rem; }

.vote-stage {
    position: relative;
    display: grid;
    flex: 1;
    align-content: center;
    justify-items: center;
    min-height: 32rem;
    padding: 3.25rem 1.5rem;
    background: radial-gradient(circle at 50% 42%, rgba(37, 99, 235, 0.075), transparent 42%);
}

.vote-complete-badge {
    position: absolute;
    top: 1.25rem;
    right: 1.25rem;
    animation: vote-complete-enter 540ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes vote-complete-enter {
    0% { opacity: 0; transform: translateY(-0.4rem) scale(0.96); }
    48% { opacity: 1; transform: translateY(0) scale(1); }
    64% { transform: translateX(-2px); }
    78% { transform: translateX(2px); }
    90% { transform: translateX(-1px); }
    100% { opacity: 1; transform: translateX(0); }
}

.current-story { margin-bottom: 2.6rem; text-align: center; }
.current-story > span { color: #a8a8b2; }
.current-story h2 { max-width: 48rem; margin-top: 0.7rem; color: #fafafa; font-size: clamp(1.2rem, 2vw, 1.55rem); font-weight: 500; }
.story-state { display: flex; align-items: center; justify-content: center; gap: 0.5rem; margin-top: 0.85rem; color: #b4b4bd; letter-spacing: 0.08em; }
.story-state.live { color: #7ab8ff; }
.story-state > i { width: 5px; height: 5px; border-radius: 999px; background: currentColor; }
.story-state :deep(.room-timer) { margin-left: 0.35rem; }
.empty-story-copy { margin-top: 0.6rem; color: #a8a8b2; font-size: 0.82rem; }

.stage-feedback { min-height: 1.5rem; margin-top: 1.25rem; }
.stage-alert,
.stage-notice { display: flex; align-items: center; gap: 0.45rem; font-size: 0.82rem; }
.stage-alert { color: #fca5a5; }
.stage-notice { color: #fcd34d; }

@media (max-width: 960px) {
    .room-shell { grid-template-columns: minmax(0, 1fr) 14rem; }
}

@media (max-width: 760px) {
    .room-page { padding-block: 0; }
    .room-shell { display: flex; min-height: auto; flex-direction: column; border-inline: 0; }
    .room-header { min-height: 6rem; padding: 1rem; }
    .vote-stage { min-height: 30rem; padding: 2.5rem 0.75rem; }
}

@media (max-width: 520px) {
    .room-header { align-items: flex-start; gap: 1rem; }
    .room-header h1 { font-size: 1.2rem; }
    .room-header > div > p:last-child { max-width: 15rem; }
    .current-story { margin-bottom: 2rem; }
    .vote-complete-badge { top: 0.75rem; right: 0.75rem; }
}

@media (prefers-reduced-motion: reduce) {
    .vote-complete-badge { animation: none; }
}
</style>
