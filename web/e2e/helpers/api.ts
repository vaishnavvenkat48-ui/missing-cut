// Set-up through the real API, for the parts a test is not about. Every call makes or changes its own project.
import { expect, type APIRequestContext, type APIResponse } from "@playwright/test";
import type { ClipPatch, Project, RevisionOperation } from "../../src/api/types";

const id = () => crypto.randomUUID();

async function project(response: APIResponse): Promise<Project> {
  expect(response.ok(), `${response.url()} ${response.status()} ${await response.text()}`).toBe(true);
  return (await response.json()) as Project;
}

export const read = async (api: APIRequestContext, p: Project) => project(await api.get(`/api/projects/${p.id}`));

const write = async (api: APIRequestContext, p: Project, method: "post" | "patch", path: string, body: object) =>
  project(await api[method](`/api/projects/${p.id}${path}`, { data: { base_version: p.state_version, request_id: id(), ...body } }));

/** A name no parallel test shares, so the project can be picked from the list by its words. */
export const uniqueName = (what: string) => `E2E ${what} ${id().slice(0, 8)}`;

export async function sample(
  api: APIRequestContext, what: string, { mode = "reviewed", draft = true }: { mode?: "reviewed" | "guided"; draft?: boolean } = {},
): Promise<Project> {
  let made = await project(await api.post("/api/samples", { data: { request_id: id(), key: "fest", mode } }));
  made = await write(api, made, "patch", "", { name: uniqueName(what) });
  return draft ? write(api, made, "post", "/draft", { locked_ids: [] }) : made;
}

export const blank = async (api: APIRequestContext, what: string, priorities: string[] = []) =>
  project(await api.post("/api/projects", {
    data: { request_id: id(), name: uniqueName(what), priorities, fps: 30, target_frames: 600 },
  }));

export const patchClip = (api: APIRequestContext, p: Project, clip: string, patch: ClipPatch) =>
  write(api, p, "patch", `/clips/${clip}`, patch);
export const revise = (api: APIRequestContext, p: Project, operation: RevisionOperation) =>
  write(api, p, "post", "/revisions", operation);

export const head = (p: Project) => p.revisions.find((r) => r.id === p.head_id)!;
