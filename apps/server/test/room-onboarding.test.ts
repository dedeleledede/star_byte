import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { buildApp } from "../src/app.js";

test("hosts configure onboarding and new members complete it", async () => {
  process.env.NODE_ENV = "test";
  process.env.DB_PATH = join(mkdtempSync(join(tmpdir(), "starbyte-onboarding-")), "db.sqlite");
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
    const host = await register("onboardhost");
    const member = await register("onboardmember");
    const outsider = await register("onboardoutsider");
    const headers = (token: string) => ({ authorization: `Bearer ${token}` });
    const created = await app.inject({ method: "POST", url: "/api/rooms", headers: headers(host.token),
      payload: { name: "Welcome Room", description: "A place to start" } });
    assert.equal(created.statusCode, 200, created.body);
    const roomId = created.json().room.id as string;
    assert.equal(created.json().room.description, "A place to start");
    assert.ok(created.json().room.onboardingCompletedAt);

    const updateUrl = `/api/rooms/${roomId}`;
    const update = await app.inject({ method: "PATCH", url: updateUrl, headers: headers(host.token), payload: {
      description: "About this room", rules: "Be kind", welcomeMessage: "Welcome aboard",
      onboardingSteps: ["Read the rules", "Introduce yourself"]
    } });
    assert.equal(update.statusCode, 200, update.body);
    const forbiddenUpdate = await app.inject({ method: "PATCH", url: updateUrl, headers: headers(member.token),
      payload: { rules: "No rules" } });
    assert.equal(forbiddenUpdate.statusCode, 403);
    const invalid = await app.inject({ method: "PATCH", url: updateUrl, headers: headers(host.token),
      payload: { onboardingSteps: [""] } });
    assert.equal(invalid.statusCode, 400);

    const pass = await app.inject({ method: "POST", url: `/api/rooms/${roomId}/pass`, headers: headers(host.token) });
    const joined = await app.inject({ method: "POST", url: "/api/rooms/join", headers: headers(member.token),
      payload: { roomPass: pass.json().roomPass } });
    assert.equal(joined.statusCode, 200, joined.body);
    assert.equal(joined.json().isNewMember, true);
    assert.equal(joined.json().room.onboardingCompletedAt, null);
    assert.deepEqual(joined.json().room.onboardingSteps, ["Read the rules", "Introduce yourself"]);
    const memberRooms = await app.inject({ method: "GET", url: "/api/rooms", headers: headers(member.token) });
    assert.equal(memberRooms.json().rooms[0].rules, "Be kind");
    assert.equal(memberRooms.json().rooms[0].welcomeMessage, "Welcome aboard");

    const completeUrl = `/api/rooms/${roomId}/onboarding/complete`;
    const forbiddenComplete = await app.inject({ method: "POST", url: completeUrl, headers: headers(outsider.token) });
    assert.equal(forbiddenComplete.statusCode, 403);
    const completed = await app.inject({ method: "POST", url: completeUrl, headers: headers(member.token) });
    assert.equal(completed.statusCode, 200);
    const afterComplete = await app.inject({ method: "GET", url: "/api/rooms", headers: headers(member.token) });
    assert.ok(afterComplete.json().rooms[0].onboardingCompletedAt);
    const rejoined = await app.inject({ method: "POST", url: "/api/rooms/join", headers: headers(member.token),
      payload: { roomPass: pass.json().roomPass } });
    assert.equal(rejoined.json().isNewMember, false);
    assert.ok(rejoined.json().room.onboardingCompletedAt);
  } finally {
    await app.close();
  }
});
