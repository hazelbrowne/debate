# debate

Run a structured, crux-finding debate between two AI models, with a third as moderator.

The output is a **map of the disagreement** — the strongest case for each side, the load-bearing cruxes, and where applicable, what evidence would resolve them. No winner is declared. The moderator's role is deliberately minimal: list the cruxes, distinguish precisely what each side has and hasn't said, and avoid claiming agreement that isn't there.

## Why this exists

LLMs are good at writing persuasive arguments on both sides of a question. They're not as good, on their own, at telling you *where* two sides actually disagree — at finding the load-bearing claim that, if resolved, would shift the whole debate. This skill structures a debate to surface that.

Typical use: you want to think through a tricky question, you'd like to see the strongest case on both sides made by different models (so they don't share blind spots), and you want a clear, quotable map of the disagreement at the end.

## How it works — the 6-round structure

| Round | What happens | Who |
|---|---|---|
| 1 | **Openings** — each debater makes the strongest case for their assigned position | Both debaters, parallel |
| 2 | **Rebuttal** — each debater directly rebuts the other's opening | Both debaters, parallel |
| 3 | **Crux nomination** — each debater names their own load-bearing claims | Both debaters, parallel |
| 4 | **Major cruxes** — moderator lists 3–5 cruxes the debate turns on, frames round 5 | Moderator |
| 5 | **Crux debate** — each debater addresses every crux in turn, making the strongest case for their side; surfaces empirical resolutions where applicable | Both debaters, parallel |
| 6 | **Closing** — strongest closing argument + what would change your mind | Both debaters, parallel |
| — | **Final synthesis** — map of the disagreement: each crux with each side's view, empirical resolutions where they exist | Moderator |

Total: 12 model calls. Wall-clock ~3–7 minutes with mixed thinking/non-thinking models.

The whole thing is one TypeScript file ([scripts/debate.ts](scripts/debate.ts)) plus the prompts ([scripts/prompts.ts](scripts/prompts.ts)). The prompt design is opinionated — read those files to understand what each model is being asked to do.

## Installation

You'll need Node 20+ and API keys for the providers whose models you want to use.

```bash
git clone https://github.com/hazelbrowne/debate.git
cd debate
npm install
cp .env.example .env
# edit .env and fill in API keys (you only need keys for the providers you'll use)
```

## Usage

```bash
npm run debate -- \
  --motion "Should programming education start with Python rather than a statically typed language?" \
  --position-a "Yes — Python first is the right default." \
  --position-b "No — a statically typed language is a better first language." \
  --debater-a "claude-4.6-opus-thinking" \
  --debater-b "gpt-5.4-thinking" \
  --moderator "gemini-3.1-pro"
```

While the debate runs, a live markdown and HTML file are written and updated round-by-round. When it finishes, the synthesis is prepended to the top of the file. Open the HTML version for a nicer reading experience:

```bash
open data/debate-outputs/<timestamp>-<slug>/results.html
```

### Picking positions

This matters more than people expect. The hard rule:

> **A position states *what* is being defended, not *why*.**
>
> Good: `"Python first is the right default for programming education."`
>
> Bad: `"Python first is the right default because beginners need accessibility before rigor."`
>
> The "because" anchors the debater's argument before they've started. Let the model find its own strongest reasons.

Also: prefer crisp positions over hedged ones. `"X is more likely than not"` vs `"X is less likely than not"` will produce a sharper debate than `"X might happen"` vs `"X is uncertain"`.

### Picking models

A few practical notes:

- **Use different model families on the two debater seats** — two Claudes or two GPTs will agree too readily.
- **Thinking-mode reasoners on debater seats, fast model on moderator** is a good default — debaters benefit from the extra reasoning, the moderator's role is mostly structural.
- All shipped model IDs are in [models.json](models.json). To use a model that's not listed, add it to a `config.json` in the project root (it merges on top of `models.json`) or just edit `models.json` directly.

## Output structure

Each debate creates:

```
data/debate-outputs/
└── 2026-05-12-1430-some-motion-slug/
    ├── results.md       # synthesis at top, full transcript below
    ├── results.html     # same content, serif-typography reading view
    └── turns.json       # raw turns + metadata, for re-rendering or auditing
```

## Re-running synthesis

If a debate completed but the synthesis was disappointing — or if you want to try a different moderator on the same transcript — there's [`scripts/resynth.ts`](scripts/resynth.ts):

```bash
npx tsx scripts/resynth.ts data/debate-outputs/<timestamp>-<slug>/
```

It reads `turns.json` from the output directory and re-runs the final synthesis step, rewriting `results.md` and `results.html`. No re-running of the debate itself.

## Use as a Claude Code skill (optional)

If you use [Claude Code](https://claude.com/claude-code), you can install this as a `/debate` skill so you can invoke it from within a Claude Code session:

1. Edit [SKILL.md](SKILL.md) and replace `<DEBATE_DIR>` with the absolute path to your clone (e.g. `~/code/debate`).
2. Symlink the project directory into your Claude Code skills folder:
   ```bash
   ln -s "$(pwd)" ~/.claude/skills/debate
   ```
3. In a Claude Code session, type `/debate` and follow the prompts.

The skill flow guides Claude through: asking for the motion and positions, presenting a model menu, running the debate, and opening the results.

## Design choices

A few non-obvious ones, in case they're useful:

- **No winner declared.** The moderator produces a map of the disagreement, not a verdict.
- **Debaters are *assigned* positions** and asked to argue them regardless of their "real" views. There's no probability scoring or "what do you think?" framing, because that encourages models to pretend the assigned view is their own and softens the arguments.
- **No "updates" framing.** The closing round asks for the strongest closing argument and what would change the debater's mind — not what they updated on. The point is to make the disagreement legible, not to manufacture convergence.
- **The moderator's role is minimal.** It identifies cruxes in round 4 and produces the final synthesis. Between rounds, the debate flows directly between debaters. The moderator is explicitly instructed to distinguish precisely what each side has and hasn't said, and not to claim agreement that wasn't explicitly stated.
- **Heterogeneous base models matter.** Different provider families have different blind spots; surface them by mixing.

If you want to tweak the prompts (and you probably will, eventually), they're all in [scripts/prompts.ts](scripts/prompts.ts).

## Cost

Roughly the cost of a deep multi-model query — 12 calls totalling a few hundred thousand tokens with thinking models on. Budget pennies on Gemini Flash, low dollars on Claude Opus + GPT-5.4 Thinking.

## Credits

Prompt design informed by [AI safety via debate](https://arxiv.org/abs/1805.00899) (Irving, Christiano, Amodei), CFAR's [double crux](https://www.lesswrong.com/posts/exa5kmvopeRyfJgCy/double-crux-a-strategy-for-mutual-understanding) protocol, and the adversarial-collaboration tradition (Kahneman / Mellers / Tetlock).

## License

Released into the public domain under [The Unlicense](LICENSE). Do whatever you want with it.
