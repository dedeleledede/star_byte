import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";

test("saved messages are private, access checked, and removed with the message", async () => {
  process.env.NODE_ENV = "test";
  process.env.DB_PATH = join(mkdtempSync(join(tmpdir(), "starbyte-saved-")), "db.sqlite");
  process.env.JWT_SECRET = "test-secret-that-is-long-enough";
  const app = await buildApp();
  try {
    async function register(username: string) {
      const response = await app.inject({ method: "POST", url: "/api/auth/register", payload: {
        username, displayName: username, password: "password123", confirmPassword: "password123"
      }});
      assert.equal(response.statusCode, 200, response.body);
      return response.json() as { token: string; user: { id: string } };
    }

    const alice = await register("savealice");
    const bob = await register("savebobby");
    const outsider = await register("saveoutsider");
    const room = app.db.createRoom({ name: "Saved Room", hostUserId: alice.user.id });
    app.db.addMemberToRoom(room.id, bob.user.id, "member");
    const thread = app.db.createThread({ title: "Notes", creatorId: alice.user.id, roomId: room.id });
    const otherThread = app.db.createThread({ title: "Other", creatorId: alice.user.id, roomId: room.id });
    const message = app.db.createMessage({ threadId: thread.id, userId: alice.user.id, body: "Keep this" });
    const saveUrl = `/api/threads/${thread.id}/messages/${message.id}/save`;
    const headers = (token: string) => ({ authorization: `Bearer ${token}` });

    const unauthenticated = await app.inject({ method: "GET", url: "/api/saved-messages" });
    assert.equal(unauthenticated.statusCode, 401);
    const forbidden = await app.inject({ method: "POST", url: saveUrl, headers: headers(outsider.token) });
    assert.equal(forbidden.statusCode, 403);
    const wrongThread = await app.inject({ method: "POST",
      url: `/api/threads/${otherThread.id}/messages/${message.id}/save`, headers: headers(bob.token) });
    assert.equal(wrongThread.statusCode, 404);

    for (let i = 0; i < 2; i++) {
      const saved = await app.inject({ method: "POST", url: saveUrl, headers: headers(bob.token) });
      assert.equal(saved.statusCode, 200, saved.body);
    }
    const bobList = await app.inject({ method: "GET", url: "/api/saved-messages", headers: headers(bob.token) });
    assert.equal(bobList.statusCode, 200, bobList.body);
    assert.equal(bobList.json().messages.length, 1);
    assert.equal(bobList.json().messages[0].id, message.id);
    assert.equal(bobList.json().messages[0].threadTitle, "Notes");
    assert.equal(bobList.json().messages[0].roomId, room.id);
    const aliceList = await app.inject({ method: "GET", url: "/api/saved-messages", headers: headers(alice.token) });
    assert.deepEqual(aliceList.json().messages, []);

    const whisper = app.db.createWhisper({ creatorId: alice.user.id, targetUserId: bob.user.id });
    const whisperMessage = app.db.createMessage({ threadId: whisper.id, userId: alice.user.id, body: "Private note" });
    const whisperUrl = `/api/threads/${whisper.id}/messages/${whisperMessage.id}/save`;
    const savedWhisper = await app.inject({ method: "POST", url: whisperUrl, headers: headers(bob.token) });
    assert.equal(savedWhisper.statusCode, 200, savedWhisper.body);
    const acrossThreads = await app.inject({ method: "GET", url: "/api/saved-messages", headers: headers(bob.token) });
    assert.equal(acrossThreads.json().messages.length, 2);
    assert.equal(acrossThreads.json().messages.find((item: { id: string }) => item.id === whisperMessage.id)?.threadKind, "whisper");
    const outsiderList = await app.inject({ method: "GET", url: "/api/saved-messages", headers: headers(outsider.token) });
    assert.deepEqual(outsiderList.json().messages, []);
    await app.inject({ method: "DELETE", url: whisperUrl, headers: headers(bob.token) });

    app.db.updateMessage({ messageId: message.id, body: "Updated note" });
    const updated = await app.inject({ method: "GET", url: "/api/saved-messages", headers: headers(bob.token) });
    assert.equal(updated.json().messages[0].body, "Updated note");

    const aliceRemove = await app.inject({ method: "DELETE", url: saveUrl, headers: headers(alice.token) });
    assert.equal(aliceRemove.statusCode, 200);
    assert.equal(app.db.listSavedMessages(bob.user.id).length, 1);
    const removed = await app.inject({ method: "DELETE", url: saveUrl, headers: headers(bob.token) });
    assert.equal(removed.statusCode, 200);
    assert.deepEqual(app.db.listSavedMessages(bob.user.id), []);

    await app.inject({ method: "POST", url: saveUrl, headers: headers(bob.token) });
    app.db.deleteMessage(message.id);
    assert.deepEqual(app.db.listSavedMessages(bob.user.id), []);
    const deleted = await app.inject({ method: "POST", url: saveUrl, headers: headers(bob.token) });
    assert.equal(deleted.statusCode, 404);
  } finally {
    await app.close();
  }
});
