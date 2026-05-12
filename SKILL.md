---
name: debate
description: This skill should be used when the user wants to run a structured debate between two AI models with a third as moderator — phrases like "/debate", "run a debate", "debate between models", "have GPT and Claude debate X", "find the crux", "Find the crux of the disagreement between two models on Y". Produces a transcript and a map of the cruxes. Does not declare a winner.
---

# Debate

Run a structured 6-round crux-finding debate between two AI models with a third as moderator. Output is a map of the disagreement — the strongest case for each side and the load-bearing cruxes — not a verdict.

> **Setup:** This skill expects the project to be cloned and installed. The path placeholder `<DEBATE_DIR>` below should be replaced with the absolute path to your clone (e.g. `~/code/debate` or `~/.agents/skills/debate`). See the project's README for installation details.

## When this skill is invoked

**IMPORTANT**: When this skill is triggered (via `/debate` or natural language), follow the execution steps below. Do NOT just describe what the skill does.

### Execution Steps

#### Step 1: Get or draft the debate motion + positions

**Cold start** (conversation just began): Ask the user for:
- The motion (the question being debated)
- Position A (the side debater A defends — a short clear sentence)
- Position B (the side debater B defends — a short clear sentence)

If the user gave a motion but not explicit positions, propose two minimal positions that bracket the disagreement and ask them to confirm or edit before proceeding.

**Mid-conversation** (substantive discussion has happened): Draft a motion and two positions from the conversation. Save to a tmp file and show for approval:

```bash
cat > /tmp/debate-draft-$(date +%s).md <<'EOF'
**Motion:** <one-sentence question>

**Position A:** <one clear sentence>

**Position B:** <one clear sentence>
EOF
open /tmp/debate-draft-*.md
```

Ask: "I've drafted a motion and two positions. Review and say 'go' to proceed, or tell me what to change."

**Hard rules on positions and motion:**
- **Use the user's wording verbatim.** If the user gives you a position or motion, pass it through unchanged. Edit only for clarity or precision — never to add framing, reasoning, or hints toward arguments.
- **Don't bake arguments into positions.** A position states *what* is being defended, not *why*. "Python first is the right default for programming education" — good. "Python first is the right default because beginners need accessibility before rigor" — bad (anchors the debater's argument).
- **Don't pass extra context to the debaters or moderator.** The skill only takes motion + position A + position B. Do not synthesise background from the conversation, do not append "constraints," do not include excerpts from earlier discussion. Anchoring the debaters with pre-debate framing defeats the point.
- **Clarify the subject, not the predicate.** If a position is ambiguous, ask the user what they mean — don't make assumptions that change the substance.

#### Step 2: Model selection

**MANDATORY**: Always show the model menu and wait for the user's choice. The user picks all three roles each time. Heterogeneous base models (different providers) are recommended — research shows the structure surfaces cruxes better when debaters come from different model families.

Print this menu and wait for input:

```
Pick three models — debater A, debater B, moderator.

Reasoning-strong models (good for debaters):
  1. claude-4.6-opus-thinking
  2. gpt-5.4-thinking
  3. gemini-3.1-pro
  4. grok-4.1

Faster / cheaper (good for moderator or low-stakes debates):
  5. claude-4.5-sonnet
  6. gemini-3-flash
  7. grok-4.1-non-reasoning
  8. gpt-5.4

Recommended pairings:
  - Heterogeneous reasoners: claude-4.6-opus-thinking vs gpt-5.4-thinking, gemini-3.1-pro moderates
  - Speed: claude-4.5-sonnet vs gpt-5.4, gemini-3-flash moderates

Enter three numbers separated by commas: debater A, debater B, moderator
e.g. "1,2,3"
```

Parse three comma-separated numbers. Map to model IDs.

If the user types something like "claude vs gpt, gemini moderates" or three model names directly, accept that and skip the numbered menu.

#### Step 3: Run the debate

Map numbers to model IDs:
- 1 → `claude-4.6-opus-thinking`
- 2 → `gpt-5.4-thinking`
- 3 → `gemini-3.1-pro`
- 4 → `grok-4.1`
- 5 → `claude-4.5-sonnet`
- 6 → `gemini-3-flash`
- 7 → `grok-4.1-non-reasoning`
- 8 → `gpt-5.4`

Run from the skill directory:

```bash
cd <DEBATE_DIR> && npm run debate -- \
  --motion "<motion>" \
  --position-a "<position A>" \
  --position-b "<position B>" \
  --debater-a "<model-id-A>" \
  --debater-b "<model-id-B>" \
  --moderator "<moderator-model-id>"
```

This takes ~3–8 minutes depending on the models chosen. The script writes progress to stdout and a live markdown/HTML file as each round completes.

Say "Running the debate — debater A: X, debater B: Y, moderator: Z. This will take a few minutes." before invoking.

#### Step 4: Open results

When the script finishes, it prints the output paths. Open the HTML version:

```bash
open <output-dir>/results.html
```

The HTML has a sticky table of contents and is optimised for long-form reading.

---

## What the debate structure does

The skill implements a fixed 6-move structure aimed at producing two things: (1) the strongest case for each side, and (2) a clear map of the cruxes — the load-bearing claims where the two sides actually disagree. It is **not** a search for consensus; the debaters aren't asked to update, converge, or find common ground.

| Round | What happens | Who |
|---|---|---|
| 1 | **Openings** — each debater makes the strongest case for their assigned position | Both debaters (parallel) |
| 2 | **Rebuttal** — each debater directly rebuts the other's opening | Both debaters (parallel, each sees both openings) |
| 3 | **Crux nomination** — each debater names their own top cruxes (load-bearing claims their case depends on) | Both debaters (parallel) |
| 4 | **Major cruxes** — moderator lists 3–5 cruxes the debate turns on, frames round 5 | Moderator |
| 5 | **Crux debate** — each debater addresses every crux in turn, making the strongest case for their side; surfaces empirical resolutions where applicable | Both debaters (parallel) |
| 6 | **Closing** — strongest closing argument for the assigned position + what would change your mind | Both debaters (parallel) |
| — | **Final synthesis** — map of the disagreement: each crux with each side's view, empirical resolutions where applicable, strongest case for each side, what would change each side's mind | Moderator |

**Design choices:**
- No winner declared. The output is a *map* of the disagreement.
- Debaters are assigned positions and asked to argue them, regardless of their "real" view. No probability scoring (which would encourage models to pretend the assigned view is their own).
- Moderator's role is minimal and structural: list the cruxes, distinguish what each side has and hasn't said. No claims of agreement that aren't explicit. No verdict.
- Heterogeneous base models recommended (different providers).
- Independent-first: openings and crux nominations are simultaneous, not sequential, to prevent anchoring.

---

## Output structure

```
data/debate-outputs/
└── 2026-05-12-1430-some-motion-slug/
    ├── results.md       # synthesis at top, full transcript below
    ├── results.html     # same content, serif-typography reading view
    └── turns.json       # raw turns + metadata (for re-rendering or auditing)
```

The `results.md` / `results.html` is laid out as:
1. **Metadata** (motion, positions, models, timestamp)
2. **Synthesis** — the adversarial-collaboration artefact (most readers can stop here)
3. **Full transcript** — every round in order, with moderator notes interleaved

---

## Configuration

Model definitions are read from `../ask-many-models/models.json` so the two skills stay in sync. API keys are read from `.env`, which is symlinked to the ask-many-models `.env` — set up amm first and debate inherits the keys.

To override models or add new ones, create `config.json` in this directory; it merges on top of `models.json`.

---

## Costs / expectations

A debate makes 12 model calls total:
- 10 debater calls (5 rounds × 2 debaters; parallelised per round)
- 2 moderator calls (round 4 crux identification + final synthesis)

With thinking-mode reasoners on both debater seats and a fast moderator, expect 3–7 minutes wall-clock and similar token usage to a deep `ask-many-models` query.

---

## Tips

1. **Pick crisp positions.** "X is more likely than not" vs "X is less likely than not" beats "X might happen" vs "X is uncertain". The debate's quality is gated by the framing.
2. **Use different model families on the two debater seats.** Two Claudes will agree too readily.
3. **Read the synthesis first.** The transcript is for when you want to interrogate where a claim came from.
4. **Re-run with different positions** if the motion turns out to be ambiguous — sometimes the first attempt surfaces *that* the question wasn't well-posed, which is itself useful.
