// `test` with two guards on every page: nothing leaves the engine's origin, and no uncaught page error.
import { test as base, expect } from "@playwright/test";

export const test = base.extend<{ guards: void }>({
  guards: [async ({ context, baseURL }, use) => {
    const origin = new URL(baseURL!).origin;
    const foreign: string[] = [];
    const errors: string[] = [];
    context.on("request", (request) => {
      const url = new URL(request.url());
      if (!["data:", "blob:"].includes(url.protocol) && url.origin !== origin) foreign.push(url.href);
    });
    context.on("weberror", (error) => errors.push(error.error().message));
    await use();
    expect(foreign, "requests to a host other than the engine").toEqual([]);
    expect(errors, "uncaught errors in the page").toEqual([]);
  }, { auto: true }],
});
export { expect };
