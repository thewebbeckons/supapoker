/// <reference types="@cloudflare/workers-types" />

import { DurableObject } from "cloudflare:workers";
import type {
  ConnectedRoomUser,
  RoomMetadataState,
  RoomRealtimeServerMessage,
  RoomRealtimeSnapshot,
  Story,
  StoryStatus,
  VotesMap,
} from "~/types/room";
import {
  decodeRoomConnectionUser,
  isConnectedRoomUser,
  isRoomMetadataState,
  ROOM_DELETED_CLOSE_CODE,
  ROOM_SESSION_USER_HEADER,
  votesForViewer,
} from "~/utils/room-realtime";
import { DEFAULT_CARD_VALUES, isCardDeckVote } from "~/utils/card-decks";

interface Env {}

interface StoryRow {
  [key: string]: string | number | null;
  id: string;
  room_id: string;
  title: string;
  status: string;
  sort_order: number;
  final_estimate: number | null;
  vote_average: number | null;
  vote_count: number;
  created_at: string;
  updated_at: string;
}

interface VoteRow {
  [key: string]: string;
  story_id: string;
  user_id: string;
  vote_value: string;
}

const METADATA_KEY = "room_metadata";
const METADATA_FINGERPRINT_KEY = "room_metadata_fingerprint";
const REVISION_KEY = "revision";
const SYNC_SEQUENCE_KEY = "sync_sequence";
const COMMITTED_SYNC_KEY = "committed_sync";
const DELETED_KEY = "deleted";

const ACTIVE_STORY_STATUSES = new Set<StoryStatus>(["active", "voting", "voted"]);

function emptyMetadata(): RoomMetadataState {
  return {
    room: null,
    players: [],
  };
}

function parseMetadata(value: string | null | undefined): RoomMetadataState {
  if (!value) return emptyMetadata();

  try {
    const metadata: unknown = JSON.parse(value);
    return isRoomMetadataState(metadata) ? metadata : emptyMetadata();
  } catch {
    return emptyMetadata();
  }
}

/**
 * Fingerprints only the D1-authoritative fields of room metadata so background
 * updates to `rooms.updatedAt` or `rooms.activeStoryTitle` never trigger
 * spurious revision bumps or snapshot broadcasts on WebSocket connect.
 */
function metadataFingerprint(metadata: RoomMetadataState): string {
  const room = metadata.room
    ? {
        id: metadata.room.id,
        name: metadata.room.name,
        description: metadata.room.description,
        adminUserId: metadata.room.adminUserId,
        cardDeckId: metadata.room.cardDeckId,
        cardValues: metadata.room.cardValues,
      }
    : null;
  const players = metadata.players.map(player => ({
    id: player.id,
    name: player.name,
    avatar: player.avatar,
    isModerator: player.isModerator,
    isAnonymous: player.isAnonymous,
  }));

  return JSON.stringify({ room, players });
}

function isStoryStatus(value: string): value is StoryStatus {
  return value === "pending"
    || value === "active"
    || value === "voting"
    || value === "voted"
    || value === "completed";
}

function mapStoryRow(row: StoryRow): Story {
  const status: StoryStatus = isStoryStatus(row.status) ? row.status : "pending";
  return {
    id: row.id,
    roomId: row.room_id,
    room_id: row.room_id,
    title: row.title,
    status,
    sortOrder: Number(row.sort_order),
    finalEstimate: row.final_estimate === null ? null : Number(row.final_estimate),
    voteAverage: row.vote_average === null ? null : Number(row.vote_average),
    voteCount: Number(row.vote_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function numericVote(value: string) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function summarizeVotes(votes: VotesMap) {
  const voteCount = Object.keys(votes).length;
  const numericValues = Object.values(votes)
    .map(numericVote)
    .filter((value): value is number => value !== null);

  if (numericValues.length === 0) {
    return {
      average: null,
      voteCount,
    };
  }

  const total = numericValues.reduce((sum, value) => sum + value, 0);
  return {
    average: Number((total / numericValues.length).toFixed(2)),
    voteCount,
  };
}

export class RoomSession extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        PRAGMA foreign_keys = ON;
        CREATE TABLE IF NOT EXISTS meta (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS stories (
          id TEXT PRIMARY KEY,
          room_id TEXT NOT NULL,
          title TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          sort_order INTEGER NOT NULL DEFAULT 0,
          final_estimate REAL,
          vote_average REAL,
          vote_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS story_votes (
          story_id TEXT NOT NULL,
          user_id TEXT NOT NULL,
          vote_value TEXT NOT NULL,
          created_at TEXT NOT NULL,
          PRIMARY KEY (story_id, user_id),
          FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE
        );
        DROP TABLE IF EXISTS votes;
        DROP TABLE IF EXISTS revealed_votes;
        DROP TABLE IF EXISTS closed_voting_stories;
        DELETE FROM meta WHERE key = 'state';
      `);

      if (!this.ctx.getWebSocketAutoResponse()) {
        this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
      }
    });
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected websocket", { status: 426 });
    }

    if (this.isDeleted()) {
      return new Response("Room deleted", { status: 410 });
    }

    const user = decodeRoomConnectionUser(request.headers.get(ROOM_SESSION_USER_HEADER));
    if (!user) {
      return new Response("Invalid room connection", { status: 401 });
    }

    return this.acceptConnection(user);
  }

  async syncMetadata(metadata: RoomMetadataState, broadcast = true): Promise<number> {
    const sequence = this.reserveMetadataSync();
    return this.commitMetadataSync(sequence, metadata, broadcast);
  }

  async beginMetadataSync(): Promise<number> {
    return this.reserveMetadataSync();
  }

  async commitMetadataSync(
    sequence: number,
    metadata: RoomMetadataState,
    broadcast = true,
  ): Promise<number> {
    this.assertActive();

    if (!Number.isSafeInteger(sequence) || sequence <= 0) {
      throw new Error("Invalid room state sync sequence.");
    }

    if (!isRoomMetadataState(metadata)) {
      throw new Error("Invalid room metadata state.");
    }

    const committedSequence = this.readMetaNumber(COMMITTED_SYNC_KEY);
    if (sequence <= committedSequence) return this.readRevision();

    const nextFingerprint = metadataFingerprint(metadata);
    const previousFingerprint = this.readMetaValue(METADATA_FINGERPRINT_KEY);

    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
      COMMITTED_SYNC_KEY,
      String(sequence),
    );

    if (nextFingerprint === previousFingerprint) {
      return this.readRevision();
    }

    const revision = this.bumpRevision();
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
      METADATA_KEY,
      JSON.stringify(metadata),
    );
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
      METADATA_FINGERPRINT_KEY,
      nextFingerprint,
    );

    if (broadcast) this.broadcastSnapshot();
    return revision;
  }

  async getSnapshot(viewerId: string): Promise<RoomRealtimeSnapshot> {
    this.assertActive();
    return this.buildSnapshot(viewerId);
  }

  // A separate namespace key per workspace serializes sends to different rooms.
  // Expiry allows recovery if the calling Worker is terminated.
  async claimPlanning(token: string) {
    if (this.readMetaNumber("planningUntil") > Date.now()) return false;
    this.ctx.storage.sql.exec("INSERT OR REPLACE INTO meta VALUES ('planningUntil', ?), ('planningToken', ?)",
      String(Date.now() + 120000), token);
    return true;
  }

  async releasePlanning(token: string) {
    if (this.readMetaValue("planningToken") === token) {
      this.ctx.storage.sql.exec("DELETE FROM meta WHERE key IN ('planningUntil', 'planningToken')");
    }
  }

  async allocateStoryIds(count: number) {
    this.assertActive();
    return Array.from({ length: count }, () => crypto.randomUUID() as string);
  }

  async planningResult(storyId: string) {
    this.assertActive();
    const story = this.readStoryById(storyId);
    return story && {
      status: story.status,
      estimate: story.finalEstimate,
      actor: this.readMetaValue(`completedBy:${storyId}`),
    };
  }

  async listStories(): Promise<Story[]> {
    this.assertActive();
    return this.readStories();
  }

  async createStories(
    roomId: string,
    titles: string[],
    allocatedIds?: string[],
  ): Promise<{ stories: Story[]; activeStoryTitle: string | null }> {
    this.assertActive();

    const maxRow = this.ctx.storage.sql
      .exec<{ value: number | null }>("SELECT MAX(sort_order) AS value FROM stories")
      .toArray()[0];
    const nextSortOrder = (maxRow?.value ?? -1) + 1;
    const nowIso = new Date().toISOString();

    const created: Story[] = titles.map((title, index) => {
      const id = allocatedIds?.[index] ?? crypto.randomUUID();
      const trimmedTitle = title.trim();
      const sortOrder = nextSortOrder + index;

      this.ctx.storage.sql.exec(
        `INSERT INTO stories (
          id, room_id, title, status, sort_order,
          final_estimate, vote_average, vote_count, created_at, updated_at
        ) VALUES (?, ?, ?, 'pending', ?, NULL, NULL, 0, ?, ?)`,
        id,
        roomId,
        trimmedTitle,
        sortOrder,
        nowIso,
        nowIso,
      );

      return {
        id,
        roomId,
        room_id: roomId,
        title: trimmedTitle,
        status: "pending",
        sortOrder,
        finalEstimate: null,
        voteAverage: null,
        voteCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        created_at: nowIso,
        updated_at: nowIso,
      };
    });

    this.bumpRevision();
    this.broadcastSnapshot();

    return {
      stories: created,
      activeStoryTitle: this.readActiveStoryTitle(),
    };
  }

  async updateStory(
    storyId: string,
    title: string,
  ): Promise<{ story: Story; activeStoryTitle: string | null }> {
    this.assertActive();

    const existing = this.readStoryById(storyId);
    if (!existing) throw new Error("Story not found.");
    if (existing.status === "completed") {
      throw new Error("Completed stories can't be edited.");
    }

    const trimmedTitle = title.trim();
    const nowIso = new Date().toISOString();

    this.ctx.storage.sql.exec(
      "UPDATE stories SET title = ?, updated_at = ? WHERE id = ?",
      trimmedTitle,
      nowIso,
      storyId,
    );

    const updated: Story = {
      ...existing,
      title: trimmedTitle,
      updatedAt: nowIso,
      updated_at: nowIso,
    };

    this.bumpRevision();
    this.broadcastSnapshot();

    return {
      story: updated,
      activeStoryTitle: this.readActiveStoryTitle(),
    };
  }

  async deleteStory(
    storyId: string,
  ): Promise<{ ok: true; activeStoryTitle: string | null }> {
    this.assertActive();

    const existing = this.readStoryById(storyId);
    if (existing) {
      this.ctx.storage.sql.exec("DELETE FROM story_votes WHERE story_id = ?", storyId);
      this.ctx.storage.sql.exec("DELETE FROM stories WHERE id = ?", storyId);
      this.bumpRevision();
      this.broadcastSnapshot();
    }

    return {
      ok: true,
      activeStoryTitle: this.readActiveStoryTitle(),
    };
  }

  async setActive(
    storyId: string,
  ): Promise<{ ok: true; activeStoryTitle: string | null }> {
    this.assertActive();

    const story = this.readStoryById(storyId);
    if (!story) throw new Error("Story not found.");
    if (story.status === "completed") {
      throw new Error("Completed stories cannot be made active.");
    }

    const nowIso = new Date().toISOString();
    const currentActiveRows = this.ctx.storage.sql
      .exec<{ id: string }>(
        "SELECT id FROM stories WHERE status IN ('active', 'voting', 'voted')",
      )
      .toArray();

    for (const row of currentActiveRows) {
      this.ctx.storage.sql.exec("DELETE FROM story_votes WHERE story_id = ?", row.id);
    }
    this.ctx.storage.sql.exec("DELETE FROM story_votes WHERE story_id = ?", storyId);

    this.ctx.storage.sql.exec(
      `UPDATE stories
       SET status = 'pending', vote_average = NULL, vote_count = 0, updated_at = ?
       WHERE status IN ('active', 'voting', 'voted')`,
      nowIso,
    );
    this.ctx.storage.sql.exec(
      `UPDATE stories
       SET status = 'active', vote_average = NULL, vote_count = 0, updated_at = ?
       WHERE id = ?`,
      nowIso,
      storyId,
    );

    this.bumpRevision();
    this.broadcastSnapshot();

    return {
      ok: true,
      activeStoryTitle: story.title,
    };
  }

  async startVote(
    storyId: string,
  ): Promise<{ ok: true; activeStoryTitle: string | null }> {
    this.assertActive();

    const story = this.readStoryById(storyId);
    if (!story) throw new Error("Story not found.");
    if (story.status !== "active" && story.status !== "voted") {
      throw new Error("Only active or voted stories can start voting.");
    }

    const nowIso = new Date().toISOString();
    this.ctx.storage.sql.exec("DELETE FROM story_votes WHERE story_id = ?", storyId);
    this.ctx.storage.sql.exec(
      `UPDATE stories
       SET status = 'voting', vote_average = NULL, vote_count = 0, updated_at = ?
       WHERE id = ?`,
      nowIso,
      storyId,
    );

    this.bumpRevision();
    this.broadcastSnapshot();

    return {
      ok: true,
      activeStoryTitle: story.title,
    };
  }

  async stopVote(storyId: string): Promise<{
    votes: VotesMap;
    average: number | null;
    voteCount: number;
    activeStoryTitle: string | null;
  }> {
    this.assertActive();

    const story = this.readStoryById(storyId);
    if (!story) throw new Error("Story not found.");
    if (story.status !== "voting") {
      throw new Error("Only voting stories can stop voting.");
    }

    const votes = this.readVotes(storyId);
    const summary = summarizeVotes(votes);
    const nowIso = new Date().toISOString();

    this.ctx.storage.sql.exec(
      `UPDATE stories
       SET status = 'voted', vote_average = ?, vote_count = ?, updated_at = ?
       WHERE id = ?`,
      summary.average,
      summary.voteCount,
      nowIso,
      storyId,
    );

    this.bumpRevision();
    this.broadcastSnapshot();

    return {
      votes,
      average: summary.average,
      voteCount: summary.voteCount,
      activeStoryTitle: story.title,
    };
  }

  async completeStory(storyId: string, actor: string, estimate?: number | null): Promise<{
    finalEstimate: number | null;
    votes: VotesMap;
    average: number | null;
    voteCount: number;
    activeStoryTitle: string | null;
  }> {
    this.assertActive();

    const story = this.readStoryById(storyId);
    if (!story) throw new Error("Story not found.");
    if (story.status !== "voted") {
      throw new Error("Only voted stories can be completed.");
    }

    const finalEstimate = estimate === undefined ? story.voteAverage : estimate;
    this.ctx.storage.sql.exec("INSERT OR REPLACE INTO meta VALUES (?, ?)", `completedBy:${storyId}`, actor);
    const votes = this.readVotes(storyId);
    const nowIso = new Date().toISOString();

    this.ctx.storage.sql.exec(
      `UPDATE stories
       SET status = 'completed', final_estimate = ?, updated_at = ?
       WHERE id = ?`,
      finalEstimate,
      nowIso,
      storyId,
    );

    this.bumpRevision();
    this.broadcastSnapshot();

    return {
      votes,
      finalEstimate,
      average: story.voteAverage,
      voteCount: story.voteCount,
      activeStoryTitle: null,
    };
  }

  async submitVote(storyId: string, userId: string, voteValue: string) {
    this.assertActive();

    const cardValues = this.readMetadata().room?.cardValues ?? DEFAULT_CARD_VALUES;
    if (!isCardDeckVote(voteValue, cardValues)) {
      throw new Error("Invalid vote value.");
    }

    const story = this.readStoryById(storyId);
    if (!story) throw new Error("Story not found.");
    if (story.status !== "voting") {
      throw new Error("Story is not accepting votes.");
    }

    this.ctx.storage.sql.exec(
      `INSERT OR REPLACE INTO story_votes (story_id, user_id, vote_value, created_at)
       VALUES (?, ?, ?, ?)`,
      storyId,
      userId,
      voteValue,
      new Date().toISOString(),
    );

    this.broadcastVotes(storyId);
    return { ok: true };
  }

  async getStoryVotes(storyId: string): Promise<VotesMap> {
    this.assertActive();

    const story = this.readStoryById(storyId);
    if (!story) throw new Error("Story not found.");
    if (story.status !== "voted" && story.status !== "completed") {
      throw new Error("Votes have not been revealed for this story.");
    }

    return this.readVotes(storyId);
  }

  async transferUserIdentity(fromUserId: string, toUserId: string): Promise<void> {
    this.assertActive();
    if (fromUserId === toUserId) return;

    this.ctx.storage.sql.exec(
      `INSERT OR IGNORE INTO story_votes (story_id, user_id, vote_value, created_at)
       SELECT story_id, ?, vote_value, created_at FROM story_votes WHERE user_id = ?`,
      toUserId,
      fromUserId,
    );
    this.ctx.storage.sql.exec("DELETE FROM story_votes WHERE user_id = ?", fromUserId);

    for (const socket of this.connectedSockets()) {
      const user = this.connectionUser(socket);
      if (user?.id === fromUserId) {
        socket.serializeAttachment({ ...user, id: toUserId });
      }
    }

    this.bumpRevision();
    this.broadcastSnapshot();
    this.broadcastPresence();
  }

  /** Drops a deleted user's in-flight voting ballots while preserving revealed/completed history. */
  async removeUserVotes(userId: string): Promise<void> {
    if (this.isDeleted()) return;

    const votingStory = this.ctx.storage.sql
      .exec<{ id: string }>("SELECT id FROM stories WHERE status = 'voting' LIMIT 1")
      .toArray()[0];

    this.ctx.storage.sql.exec(
      `DELETE FROM story_votes
       WHERE user_id = ?
         AND story_id IN (SELECT id FROM stories WHERE status = 'voting')`,
      userId,
    );

    if (votingStory) {
      this.broadcastVotes(votingStory.id);
    }
  }

  async beginDelete(): Promise<void> {
    const deletionState = this.readMetaValue(DELETED_KEY);
    if (!deletionState) {
      this.ctx.storage.sql.exec(
        "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
        DELETED_KEY,
        "deleting",
      );
    }

    this.notifyRoomDeleted();
    await this.ctx.storage.setAlarm(Date.now() + 60_000);
  }

  async cancelDelete(): Promise<void> {
    if (this.readMetaValue(DELETED_KEY) !== "deleting") return;
    this.ctx.storage.sql.exec("DELETE FROM meta WHERE key = ?", DELETED_KEY);
    await this.ctx.storage.deleteAlarm();
  }

  async finalizeDelete(): Promise<void> {
    if (!this.isDeleted()) throw new Error("Room deletion was not started.");
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
      DELETED_KEY,
      "deleted",
    );
  }

  async poke(fromUserId: string): Promise<void> {
    this.assertActive();
    this.broadcast({
      type: "poke",
      id: crypto.randomUUID(),
      fromUserId,
    });
  }

  override webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): void {
    if (typeof message !== "string") return;

    try {
      const command: unknown = JSON.parse(message);
      if (typeof command === "object"
        && command !== null
        && "type" in command
        && command.type === "resync") {
        const user = this.connectionUser(socket);
        if (user) this.send(socket, this.buildSnapshotMessage(user.id));
      }
    } catch {
      this.send(socket, {
        type: "error",
        code: "invalid_message",
        message: "Invalid realtime message.",
      });
    }
  }

  override webSocketClose(socket: WebSocket): void {
    this.broadcastPresence(socket);
  }

  override webSocketError(socket: WebSocket): void {
    this.broadcastPresence(socket);
  }

  override alarm(): void {
    this.notifyRoomDeleted();
    this.ctx.storage.sql.exec("DELETE FROM meta WHERE key <> ?", DELETED_KEY);
    this.ctx.storage.sql.exec("DELETE FROM story_votes");
    this.ctx.storage.sql.exec("DELETE FROM stories");
  }

  private acceptConnection(user: ConnectedRoomUser): Response {
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(user);
    this.send(server, this.buildSnapshotMessage(user.id));
    this.broadcastPresence();

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  private readMetadata(): RoomMetadataState {
    return parseMetadata(this.readMetaValue(METADATA_KEY));
  }

  private readStories(): Story[] {
    const rows = this.ctx.storage.sql
      .exec<StoryRow>(
        `SELECT id, room_id, title, status, sort_order, final_estimate,
                vote_average, vote_count, created_at, updated_at
         FROM stories
         ORDER BY sort_order ASC, created_at ASC`,
      )
      .toArray();

    return rows.map(mapStoryRow);
  }

  private readStoryById(storyId: string): Story | null {
    const row = this.ctx.storage.sql
      .exec<StoryRow>(
        `SELECT id, room_id, title, status, sort_order, final_estimate,
                vote_average, vote_count, created_at, updated_at
         FROM stories
         WHERE id = ?`,
        storyId,
      )
      .toArray()[0];

    return row ? mapStoryRow(row) : null;
  }

  private readActiveStoryTitle(): string | null {
    const row = this.ctx.storage.sql
      .exec<{ title: string }>(
        "SELECT title FROM stories WHERE status IN ('active', 'voting', 'voted') LIMIT 1",
      )
      .toArray()[0];

    return row?.title ?? null;
  }

  private readRevision(): number {
    return this.readMetaNumber(REVISION_KEY);
  }

  private bumpRevision(): number {
    const revision = this.readRevision() + 1;
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
      REVISION_KEY,
      String(revision),
    );
    return revision;
  }

  private readMetaNumber(key: string): number {
    const value = Number(this.readMetaValue(key) ?? 0);
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  }

  private readMetaValue(key: string): string | null {
    return this.ctx.storage.sql
      .exec<{ value: string }>("SELECT value FROM meta WHERE key = ?", key)
      .toArray()[0]?.value ?? null;
  }

  private reserveMetadataSync(): number {
    this.assertActive();
    const sequence = this.readMetaNumber(SYNC_SEQUENCE_KEY) + 1;
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)",
      SYNC_SEQUENCE_KEY,
      String(sequence),
    );
    return sequence;
  }

  private isDeleted(): boolean {
    return this.readMetaValue(DELETED_KEY) !== null;
  }

  private assertActive(): void {
    if (this.isDeleted()) throw new Error("Room has been deleted.");
  }

  private notifyRoomDeleted(): void {
    this.broadcast({ type: "room_deleted" });
    for (const socket of this.connectedSockets()) {
      try {
        socket.close(ROOM_DELETED_CLOSE_CODE, "Room deleted");
      } catch {
        // The socket is already closed.
      }
    }
  }

  private readVotes(storyId: string): VotesMap {
    const rows = this.ctx.storage.sql
      .exec<VoteRow>(
        "SELECT story_id, user_id, vote_value FROM story_votes WHERE story_id = ?",
        storyId,
      )
      .toArray();

    return Object.fromEntries(rows.map(row => [row.user_id, row.vote_value]));
  }

  /** Reads everything a snapshot needs once; only the vote mask varies per viewer. */
  private snapshotBuilder(): (viewerId: string) => RoomRealtimeSnapshot {
    const metadata = this.readMetadata();
    const stories = this.readStories();
    const revision = this.readRevision();
    const players = this.withOnlineState(metadata.players);
    const activeStory = stories.find(story => ACTIVE_STORY_STATUSES.has(story.status));
    const room = metadata.room
      ? {
          ...metadata.room,
          activeStoryTitle: activeStory?.title ?? null,
        }
      : null;
    const activeVotes = activeStory && (activeStory.status === "voting" || activeStory.status === "voted")
      ? this.readVotes(activeStory.id)
      : {};

    return viewerId => ({
      revision,
      room,
      stories,
      players,
      votes: activeStory?.status === "voting"
        ? votesForViewer(activeVotes, viewerId, false)
        : activeStory?.status === "voted"
          ? activeVotes
          : {},
    });
  }

  private buildSnapshot(viewerId: string): RoomRealtimeSnapshot {
    return this.snapshotBuilder()(viewerId);
  }

  private buildSnapshotMessage(viewerId: string): RoomRealtimeServerMessage {
    return {
      type: "snapshot",
      ...this.buildSnapshot(viewerId),
    };
  }

  private broadcastSnapshot(): void {
    const sockets = this.connectedSockets();
    if (sockets.length === 0) return;

    const build = this.snapshotBuilder();
    for (const socket of sockets) {
      const user = this.connectionUser(socket);
      if (user) this.send(socket, { type: "snapshot", ...build(user.id) });
    }
  }

  private broadcastVotes(storyId: string): void {
    const sockets = this.connectedSockets();
    if (sockets.length === 0) return;

    const currentVotes = this.readVotes(storyId);
    for (const socket of sockets) {
      const user = this.connectionUser(socket);
      if (!user) continue;
      this.send(socket, {
        type: "votes",
        storyId,
        votes: votesForViewer(currentVotes, user.id, false),
      });
    }
  }

  private withOnlineState(
    players: RoomMetadataState["players"],
    excludedSocket?: WebSocket,
  ) {
    const onlineIds = new Set(this.connectedUsers(excludedSocket).map(user => user.id));
    return players.map(player => ({
      ...player,
      isOnline: onlineIds.has(player.id),
    }));
  }

  private broadcastPresence(excludedSocket?: WebSocket): void {
    const players = this.withOnlineState(this.readMetadata().players, excludedSocket);
    this.broadcast({ type: "presence", players }, excludedSocket);
  }

  private broadcast(payload: RoomRealtimeServerMessage, excludedSocket?: WebSocket): void {
    for (const socket of this.connectedSockets(excludedSocket)) {
      this.send(socket, payload);
    }
  }

  private send(socket: WebSocket, payload: RoomRealtimeServerMessage): void {
    try {
      socket.send(JSON.stringify(payload));
    } catch {
      try {
        socket.close(1011, "Realtime delivery failed");
      } catch {
        // The socket is already closed.
      }
    }
  }

  private connectedSockets(excludedSocket?: WebSocket): WebSocket[] {
    return this.ctx.getWebSockets().filter(socket => socket !== excludedSocket);
  }

  private connectionUser(socket: WebSocket): ConnectedRoomUser | null {
    const user: unknown = socket.deserializeAttachment();
    return isConnectedRoomUser(user) ? user : null;
  }

  private connectedUsers(excludedSocket?: WebSocket): ConnectedRoomUser[] {
    return this.connectedSockets(excludedSocket)
      .map(socket => this.connectionUser(socket))
      .filter((user): user is ConnectedRoomUser => user !== null);
  }
}
