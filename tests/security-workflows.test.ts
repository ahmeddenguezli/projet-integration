import assert from "node:assert/strict";
import test from "node:test";
import { ApplicationStatus, RequestStatus } from "@prisma/client";
import { createOpaqueSessionToken, hashSessionToken } from "../lib/security";
import { hashPassword, verifyPassword } from "../lib/password";
import { canTransitionApplication, canTransitionRequest } from "../lib/workflows";

test("session tokens are random and only stored through their digest", () => {
  const first = createOpaqueSessionToken();
  const second = createOpaqueSessionToken();

  assert.equal(first.length, 64);
  assert.notEqual(first, second);
  assert.equal(hashSessionToken(first).length, 64);
  assert.notEqual(hashSessionToken(first), first);
});

test("passwords are stored as verifiable hashes", async () => {
  const hash = await hashPassword("Correct horse battery staple!");

  assert.notEqual(hash, "Correct horse battery staple!");
  assert.equal(await verifyPassword("Correct horse battery staple!", hash), true);
  assert.equal(await verifyPassword("incorrect", hash), false);
});

test("request and application workflows prevent reopening terminal decisions", () => {
  assert.equal(canTransitionRequest(RequestStatus.PENDING, RequestStatus.IN_REVIEW), true);
  assert.equal(canTransitionRequest(RequestStatus.NEEDS_INFO, RequestStatus.APPROVED), true);
  assert.equal(canTransitionRequest(RequestStatus.APPROVED, RequestStatus.IN_REVIEW), false);
  assert.equal(canTransitionApplication(ApplicationStatus.SUBMITTED, ApplicationStatus.ACCEPTED), true);
  assert.equal(canTransitionApplication(ApplicationStatus.REJECTED, ApplicationStatus.IN_REVIEW), false);
});
