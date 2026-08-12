import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import {
  MAX_OWNED_ROOMS_PER_USER,
  MAX_PARTICIPANTS_PER_ROOM,
  MAX_STORIES_PER_ROOM,
} from "../app/utils/resource-limits.ts";

const migrationsDirectory = fileURLToPath(new URL("../server/db/migrations/sqlite/", import.meta.url));

function migratedDatabase() {
  const database = new DatabaseSync(":memory:");
  for (const filename of readdirSync(migrationsDirectory).filter(name => name.endsWith(".sql")).sort()) {
    database.exec(readFileSync(`${migrationsDirectory}/${filename}`, "utf8"));
  }
  database.exec("PRAGMA foreign_keys = ON");
  return database;
}

function insertUser(database: DatabaseSync, id: string) {
  database.prepare(`
    INSERT INTO user (id, name, email, emailVerified, isAnonymous, createdAt, updatedAt)
    VALUES (?, ?, ?, 1, 0, 1, 1)
  `).run(id, id, `${id}@example.com`);
}

test("database triggers enforce room, story, and participant caps", () => {
  const database = migratedDatabase();

  try {
    insertUser(database, "owner");
    const insertRoom = database.prepare(`
      INSERT INTO rooms (id, name, admin_user_id, created_at, updated_at)
      VALUES (?, ?, 'owner', 1, 1)
    `);
    for (let index = 1; index <= MAX_OWNED_ROOMS_PER_USER; index += 1) {
      insertRoom.run(`room-${index}`, `Room ${index}`);
    }
    assert.throws(
      () => insertRoom.run("room-over-limit", "Room over limit"),
      /ROOM_OWNER_LIMIT/,
    );

    const insertStory = database.prepare(`
      INSERT INTO stories (id, room_id, title, created_at, updated_at)
      VALUES (?, 'room-1', ?, 1, 1)
    `);
    for (let index = 1; index <= MAX_STORIES_PER_ROOM; index += 1) {
      insertStory.run(`story-${index}`, `Story ${index}`);
    }
    assert.throws(
      () => insertStory.run("story-over-limit", "Story over limit"),
      /ROOM_STORY_LIMIT/,
    );

    const insertParticipant = database.prepare(`
      INSERT INTO room_participants (room_id, user_id, joined_at)
      VALUES ('room-1', ?, 1)
    `);
    for (let index = 1; index <= MAX_PARTICIPANTS_PER_ROOM + 1; index += 1) {
      insertUser(database, `participant-${index}`);
    }
    for (let index = 1; index <= MAX_PARTICIPANTS_PER_ROOM; index += 1) {
      insertParticipant.run(`participant-${index}`);
    }
    assert.throws(
      () => insertParticipant.run(`participant-${MAX_PARTICIPANTS_PER_ROOM + 1}`),
      /ROOM_PARTICIPANT_LIMIT/,
    );
    assert.doesNotThrow(() => database.prepare(`
      INSERT OR IGNORE INTO room_participants (room_id, user_id, joined_at)
      VALUES ('room-1', 'participant-1', 1)
    `).run());
  } finally {
    database.close();
  }
});
