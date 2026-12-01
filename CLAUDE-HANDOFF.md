# EKAM — Public Edition · Handoff note for Claude

Read this first, then deploy the app in this folder. Do not redesign the app.
Ask the user before spending money, adding a card, or changing any code
behaviour. The user (Dev, the founder) will paste his own NVIDIA API key
himself after deploy — never ask him to paste a key into this chat.

## What this is

EKAM Public Edition: a multi-AI chat app. A visitor signs up (name +
email), pastes their own NVIDIA API key in Developer setup, and chats.
Behind the chat, a "Divider" AI splits each task into parts, specialists
answer the parts, and a combiner merges them into one final result.
Per-visitor accounts, keys, chats, runs and learning all live in the
app's own database. Footer credit: "EKAM Founded by Dev Mishra".

## Stack — do not change it

- Runtime: **Bun** (`bun run start` runs `host/host.ts`).
- Server code: `server/actions.ts` (the whole engine) + `server/schema.ts`.
- Database: SQLite, file `data/ekam.db`, created from `drizzle/*.sql`
  migrations applied automatically on first start. Blob files in
  `data/blobs/`.
- Client: prebuilt static files in `client/` (do not rebuild the client).
- API: NVIDIA NIM, `https://integrate.api.nvidia.com/v1/chat/completions`,
  OpenAI-compatible shape, one key per visitor.
- Port comes from `PORT` env; data folder from `DATA_DIR` env.
- `package.json` start script is `bun run start`. No build step.

## The Divider brain (already wired — verify, do not re-pick)

- The Divider and the combiner both run on the **planning** capability's
  models in `server/actions.ts` (`DIVIDER_CAP`).
- First model is `qwen/qwen2.5-7b-instruct` (`QWEN_DIVIDER` const, "the
  Qwen route" label), then the flagship Nemotron 3 Ultra, Step 5,
  Lightning as fallback. If Qwen errors, the code falls back
  automatically — do not remove the fallback.
- Qwen was chosen by the founder on 1 Dec 2026: it scored 67/72 on his
  12-task Divider bench vs 64/72 for Groq gpt-oss-120b.
- The Divider system prompt in `dividerSystem()` carries two rules from
  30 Nov 2026: calculations go to "reasoning" ("code" is only for real
  code), and every part must stand alone (never "based on the other
  part"). Keep both.
- Caveat to verify in the live test: NVIDIA's NGC page marks the
  qwen2.5-7b-instruct container End of Support. If NVIDIA's hosted API
  no longer serves it, the Divider note in the app will name the
  flagship route instead of the Qwen route — report that plainly, do
  not silently swap in a different model.

## Goal: a public website (Render, free tier, no card)

The founder wants a public link. Deploy this app to **Render** (free
web service, no credit card):

1. Push this exact code to GitHub repo `dev7aiscientist-cpu/ekam-public-edition`
   (it is stale — last commit 28 Oct 2026 — so push first, do not deploy
   from the old repo state). Branch: the repo default branch.
2. In the Render Dashboard: New > Blueprint, connect that repo, Apply.
   `render.yaml` is already at the repo root: free plan, region
   Singapore, build `bun install --frozen-lockfile`, start
   `bun run start`, health check `/`. Render gives a free
   `https://<name>.onrender.com` address with HTTPS.
   (If the Blueprint path fails, the same values work as a manual
   Web Service: runtime Node, build `bun install`, start `bun run start`.)
3. Verify the deploy: open the URL, the front page loads, sign up a
   test account, Developer setup shows **25** task sections, and a
   fake key is refused ("NVIDIA didn't accept this key"). Then hand
   the URL to the founder.

## Free-tier limits — say them plainly, do not hide them

- The service sleeps after 15 minutes idle (about 1 minute to wake).
- No persistent disk on free: the `data/` folder (accounts, keys,
  chats) is wiped whenever Render restarts or redeploys the service.
  Fine for this first live test. The real launch later needs the $7/mo
  instance + a disk — do not buy it now without the founder's yes.

## After deploy — the founder's live test (his hands)

1. He opens the URL, creates his account, opens Developer setup,
   pastes his NVIDIA key (from build.nvidia.com), confirms Connected.
2. He sends one real task in chat. It should divide, run, and return
   one combined answer. The run note names the route the Divider used
   ("the Qwen route" if Qwen served it).
3. If anything fails, report the exact error and which step it was —
   never fake a success.

## Known local issue — ignore the local path

On the founder's Windows laptop, double-clicking `START.bat` opens a
window that closes in milliseconds, even after fixing the file to CRLF
line endings. Do not debug the local laptop path — deploy to Render
instead. `START.bat` / `start.sh` are only for running on one's own
computer; they are not the deploy.
