# Credits

Versions are those installed or locked on 1 January 2027.

## Fonts (bundled, no remote font requests)

| Font | Copyright | Licence |
|---|---|---|
| Space Grotesk | 2020 The Space Grotesk Project Authors | SIL Open Font License 1.1 |
| DM Sans | 2014 The DM Sans Project Authors | SIL Open Font License 1.1 |
| DM Mono | 2020 The DM Mono Project Authors | SIL Open Font License 1.1 |

Packaged by Fontsource. Full licence texts: `web/node_modules/@fontsource*/*/LICENSE` after installing. Ship them with any copy of the built app.

## Software

| Package | Version | Licence | Used for |
|---|---|---|---|
| react | 19.3.1 | MIT | the app |
| react-dom | 19.3.1 | MIT | the app |
| @playwright/test | 1.66.1 | Apache-2.0 | building and testing |
| @testing-library/jest-dom | 8.0.0 | MIT | building and testing |
| @testing-library/react | 16.3.3 | MIT | building and testing |
| @testing-library/user-event | 14.6.15 | MIT | building and testing |
| @types/node | 24.19.5 | MIT | building and testing |
| @types/react | 19.3.4 | MIT | building and testing |
| @types/react-dom | 19.3.0 | MIT | building and testing |
| @vitejs/plugin-react | 6.4.0 | MIT | building and testing |
| jsdom | 29.1.1 | MIT | building and testing |
| typescript | 7.1.2 | Apache-2.0 | building and testing |
| vite | 8.4.6 | MIT | building and testing |
| vitest | 5.1.2 | MIT | building and testing |
| fastapi | 0.170.9 | MIT | the local engine |
| starlette | 1.11.2 | BSD-3-Clause | the local engine |
| uvicorn | 0.58.0 | BSD-3-Clause | the local engine |
| pydantic | 2.14.4 | MIT | the local engine |
| python-multipart | 0.0.37 | Apache-2.0 | the local engine |
| pillow | 13.0.0 | MIT-CMU | drawing the sample clips and stills |
| google-genai | 3.12.0 | Apache-2.0 | optional AI suggestions, never called live |
| pytest | 9.2.0 | MIT | engine tests |

FFmpeg and ffprobe make the proxies, stills and MP4 files. They are installed separately and not included here.
The build used for testing is the gyan.dev 9.0.1 full build. It includes libx264 and is distributed under the GPL.

## Pictures and video

- All 24 sample clips and the practice clips are **illustrations drawn by this project's own code** (`scripts/scenes.py`). No real event, person or recording.
- The pictures in the version 2 pitch and guide are AI-generated illustrations (OpenAI image generation).
- No music, stock footage, logos or third-party photographs.

## AI assistance, disclosed

- **Claude Code** (Anthropic): wrote most of the code, tests and these documents, directed and reviewed by the team.
- **ChatGPT, Codex and OpenAI image generation**: earlier concept work, the project guide and its illustrations, as listed in the version 2 guide.
- **Gemini**: the engine can ask it for suggestions. **No live Gemini request has been made.** The suggestion shown in the sample is a saved example, labelled as one.

## Research cited in the entry

1. Glassman et al., AI-Resilient Interfaces, working draft, 2024. arxiv.org/abs/2405.08447
2. Buçinca, Malaya and Gajos, To Trust or to Think, CSCW 2021. arxiv.org/abs/2102.09692
3. Clarify or Answer, 2026. arxiv.org/abs/2601.16400

Copied from the version 2 guide. A person should open each link before submission.
