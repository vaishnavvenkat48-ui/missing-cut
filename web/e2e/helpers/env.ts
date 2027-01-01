import { resolve } from "node:path";

/** The repository's .runtime/test-inputs (MISSING_CUT.md section 4), unless the engine keeps its runtime elsewhere. */
export const INPUTS = resolve(process.env.MC_TEST_INPUTS ?? `${import.meta.dirname}/../../../.runtime/test-inputs`);
export const VALID = [1, 2, 3, 4, 5].map((n) => resolve(INPUTS, `valid-0${n}.mp4`));
