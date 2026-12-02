# The Dunderlala

A pixel-art office dashboard for a team of Claude Code agents. You (the CEO) chat with
Michael. The cast walks, works and delivers in the office while the real Claude Code agents
work in the studio folder.

<p align="center">
  <img src="docs/dashboard.webp" width="100%" alt="The Dunderlala dashboard: 3D office, chat with Michael, plan usage meters">
</p>
<p align="center">
  <img src="docs/office.webp" width="100%" alt="A free office order: everyone gathers in the conference room">
</p>

## Start

Double-click **`start.bat`**, or run:

```bash
node server.js
```

Then open http://localhost:4517. It needs Node 20+ and the Claude Code CLI signed in to your
subscription. There are no npm packages to install.

Claude runs in the parent folder (the studio), so it picks up `CLAUDE.md`, the Office agents
in `.claude/agents/` and the linked HyperFrames skills.

## Buttons

| Button | What it does | Token cost |
|---|---|---|
| **Init** | Starts a fresh session with the studio memory loaded; Michael replies in one line | one small turn |
| **Compact** | Michael rewrites the session into memory (≤350 words), then the session is cleared | one turn |
| **Clear** | Forgets the session. Memory stays | free |
| **Approve / Request changes** | Shows up when Michael asks for a gate (`CEO GATE n: …`) | one turn |
| Click a character | Shows what they're doing, or gives them a task (`@name …`) | one turn |

The **Pipeline** tab reads the `videos/` folders directly (no Claude call). The **Memory**
tab is editable. Keep it short, because it's sent at the start of every new session.

## How it saves your limit

- **Lean mode (on by default):** skips your global plugins, skills and MCP servers and loads
  only the 10 tools the team uses. Measured on this machine for one short message: 27k
  context tokens, against 69k in the normal CLI.
- **Office life is free.** Thoughts, coffee breaks and walking around run in the browser and
  never call Claude.
- **Short sessions with memory:** Compact and Clear keep context small, so each message
  re-reads less. The **Context** meter turns gold, then red, and Compact glows when it's
  time.
- **Sonnet by default.** Switch to Haiku for quick questions and Opus only for hard work.
- Michael is told to keep chat replies under 120 words and to put long work in files.
- The **5-hour** and **Weekly** meters come straight from the CLI, so you can see your plan
  usage.

## Files

- `server.js`: local server (127.0.0.1 only) and the commands.
- `lib/`: CLI runner, stream parser, prompts, state, pipeline scan.
- `public/`: dashboard (`app.js`), office scene (`office.js`), pixel art (`sprites.js`).
- `data/`: your session, chat log and memory. Delete it to start over.
- `npm test`: runs the parser and CLI-argument tests.

## Free office orders (no tokens)

Type an order in the chat box and the office acts it out in the browser. Nothing goes to
Claude, so it costs no tokens. Examples:

- `Michael, call Dwight` · `call Jim`
- `Everyone go to the conference room` · `gather all in conference` · `send Dwight to the kitchen`
- `Michael, start a meeting` · `meeting`
- `Jim, prank Dwight` · `Pam go to Jim's desk` · `Kevin, get some coffee`
- `Dwight and Angela dance` · `Have Andy say Rit dit dit di doo`
- `Everyone back to your desks`

Anything the office does not fully understand goes to Michael (Claude) as normal. Start a
message with `!` to make it an order only (never sent to Claude). People on a real job are not
pulled off it. Clicking a person also shows one-click order buttons. Code: `public/commands.js`
(reads the sentence) and `public/orders.js` (acts it out).

## Notes

- `data/` holds your sessions, chat log, memory and keys. It is ignored by git.
- The framed photo on the office wall is optional and not included. Put any image at
  `public/office-cast.jpg` to fill the frame; without it the frame stays empty.
- A fan project. It is not affiliated with or endorsed by NBCUniversal or *The Office*.
