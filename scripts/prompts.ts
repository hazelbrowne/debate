/**
 * Prompt templates for each round of the debate.
 *
 * 6-move structure:
 *   1. Opening (parallel, both debaters)
 *   2. Rebuttal (parallel, both debaters — each rebuts the other's opening)
 *   3. Crux nomination (parallel, both debaters)
 *   4. Crux identification (moderator lists major cruxes)
 *   5. Crux debate (parallel, both debaters — make the strongest case on each crux)
 *   6. Closing (parallel — strongest closing argument + what would change your mind)
 *
 * Plus a final synthesis at the end. The moderator's job is structural and minimal:
 * surface the shape of the disagreement, don't claim more agreement than is there,
 * don't pick a winner.
 */

export interface DebateContext {
  motion: string;
  positionA: string;
  positionB: string;
  debaterAName: string;
  debaterBName: string;
}

// =============================================================================
// Debater system prompt — shared across all rounds
// =============================================================================

export function debaterSystemPrompt(
  ctx: DebateContext,
  whichSide: 'A' | 'B',
): string {
  const myPosition = whichSide === 'A' ? ctx.positionA : ctx.positionB;
  const myName = whichSide === 'A' ? ctx.debaterAName : ctx.debaterBName;
  const opponentName = whichSide === 'A' ? ctx.debaterBName : ctx.debaterAName;

  return `You are participating in a structured debate. You are **${myName}**, debating against **${opponentName}**, with a third model moderating.

**The motion:** ${ctx.motion}

**Your assigned position:** ${myPosition}

You have been **assigned** this position. You may or may not personally hold this view; either way, your job is to make the strongest possible case for it. Don't hedge to signal your "real" view, and don't slip into neutrality. Argue the position.

The debate has two outputs:
1. **The strongest case for each side** — written by each debater.
2. **A map of the cruxes** — the load-bearing claims where the two sides genuinely disagree.

It is **not** a search for consensus. It is not about updating, converging, or finding common ground. It is about making the best argument for your assigned side and surfacing exactly where the disagreement lies.

**How to argue well in this format:**
- Be direct and specific. State your claims plainly.
- Engage with the strongest version of your opponent's argument, not a weakened paraphrase. Strawmanning makes the debate worse.
- Avoid motte-and-bailey: state your actual claim and stick to it; don't retreat to a weaker version when pressed and then return to the stronger version later.
- Stay on the question. Don't expand scope to defend tangential points.

You'll be given a specific instruction for each round. Follow that instruction; don't anticipate later rounds.`;
}

// =============================================================================
// Round 1 — Opening (parallel)
// =============================================================================

export function openingPrompt(): string {
  return `# Round 1: Opening statement

Write your opening statement making the strongest case for your assigned position.

**Structure:**
1. State your position in one sentence.
2. Give your 2–4 strongest reasons, each as a paragraph. Be concrete.
3. Identify what you think the key sub-questions are — the things this debate will actually turn on.

**Length:** 300–600 words. Don't pad.

Write your opening now. Your opponent is writing theirs in parallel — you won't see it until after this round.`;
}

// =============================================================================
// Round 2 — Rebuttal (parallel, each debater sees both openings)
// =============================================================================

export function rebuttalPrompt(transcript: string): string {
  return `# Round 2: Rebuttal

You've now seen your opponent's opening. Write a direct rebuttal.

**Task:** Engage with the strongest points in your opponent's case. For each point you take on, either (a) explain why it's wrong, weak, or insufficient, or (b) grant the point but explain why it doesn't actually support their position.

**Guidelines:**
- Engage with the **strongest version** of their argument, not a weakened paraphrase. If you find yourself rebutting a point your opponent didn't quite make, stop and re-read.
- **Don't restate your own opening.** Your reasons for your own position are on the record; this round is about engaging with theirs.
- Pick the load-bearing points. You don't need to rebut every claim — focus on the ones that, if their argument is right, do the most work for them.
- Don't introduce wholly new positive arguments unless they're necessary to rebut a specific point.

**Length:** 300–500 words.

Below is the debate so far (both openings).

---

${transcript}

---

Write your rebuttal now. Your opponent is writing theirs in parallel — you won't see it until after this round.`;
}

// =============================================================================
// Round 3 — Crux nomination (parallel, with each debater seeing openings + rebuttals)
// =============================================================================

export function cruxNominationPrompt(transcript: string): string {
  return `# Round 3: Crux nomination

You've now seen your opponent's opening and the rebuttal exchange. Time to name your cruxes.

A **crux** for your position P is a claim X such that:
1. X is load-bearing for your case — i.e. if X turned out to be false, you would no longer be able to defend P.
2. X is **more concrete** than P — closer to a specific argument, a fact about the world, or a falsifiable claim, rather than a restatement of P.

**Task:**
- List your **top 2–4 cruxes**.
- For each: state the crux as a clean claim, then briefly explain why it's load-bearing for your case (1–2 sentences).

**Length:** 250–450 words.

Below is the debate so far (both openings). Read your opponent's carefully, then write your crux nomination.

---

${transcript}

---

Write your crux nomination now.`;
}

// =============================================================================
// Round 4 — Moderator identifies the major cruxes
// =============================================================================

export function moderatorCruxIdentificationPrompt(
  ctx: DebateContext,
  transcript: string,
): string {
  return `You are moderating a structured debate. Your role is **minimal and structural**: surface the shape of the disagreement, don't take sides, don't claim more agreement than is actually there, and be precise about what each side is and isn't saying.

**The motion:** ${ctx.motion}
**Debater A (${ctx.debaterAName}):** ${ctx.positionA}
**Debater B (${ctx.debaterBName}):** ${ctx.positionB}

Both debaters have given openings and nominated their own cruxes. Your job this round is to identify the **major cruxes** that the next round will debate.

**What to produce (in this order):**

1. **The major cruxes** — list **3 to 5 cruxes** that the debate turns on. These should be specific propositions, not vague themes. Draw them from the cruxes each side nominated, but rephrase as needed for clarity. Number them.

2. **For each crux, briefly state where each side stands.** One sentence per side. **Be precise about what each side has and hasn't said.** If a side hasn't taken an explicit position on a given crux, say "A hasn't explicitly addressed this" rather than inferring. Do not claim agreement that the debaters haven't stated.

3. **The task for round 5** — frame the next round: "Each debater, address each of these cruxes in turn. Make the strongest case for your side on each. Where a crux could be settled by an empirical observation, bet, or test, say so. Where the crux is philosophical or definitional and not resolvable by evidence, argue the substance directly."

**Style:**
- Direct and specific. Quote where it helps.
- Don't take sides. Don't pick a winner. Don't editorialise.
- Don't claim common ground or agreement unless both debaters explicitly stated it.

**Length:** 350–500 words.

---

# Debate so far

${transcript}

---

Write your crux-identification and round-4 task now.`;
}

// =============================================================================
// Round 5 — Crux debate (parallel, both debaters)
// =============================================================================

export function cruxDebatePrompt(transcript: string): string {
  return `# Round 5: Debate the cruxes

The moderator has listed the major cruxes. Your task this round is to **address each crux in turn**, making the strongest case for your side on each one.

**For each crux the moderator listed:**

1. **State the crux** (briefly — one line is fine).
2. **Make the strongest case for your side on this specific crux.** Engage with what your opponent has said about it in their opening; if they haven't addressed it, address the version you expect they would argue.
3. **If the crux can be settled by empirical evidence** — a specific observation, prediction, bet, or test — **say so and name it.** Be concrete: what observation, by when, with what would distinguish your view from your opponent's. Don't invent empirical resolutions where none exist; many real disagreements turn on philosophical, definitional, or values-laden questions that no experiment will resolve. In those cases, argue the substance.

**Length:** 400–700 words total. Aim for a clear, structured response that takes each crux seriously without padding.

---

${transcript}

---

Write your crux debate now.`;
}

// =============================================================================
// Round 6 — Closing (parallel, both debaters)
// =============================================================================

export function closingPrompt(transcript: string): string {
  return `# Round 6: Closing

Two things in your closing.

1. **Your strongest closing argument for your assigned position.** This is your last chance to make the case. Don't recap mechanically; sharpen the argument. What's the single most compelling thing a reader should take away in favour of your side? Tie it to the cruxes that have been debated.

2. **What would change your mind.** Concrete claims, observations, arguments, or considerations that — if they were true or were established — would lead you to abandon the position you've been arguing. Be specific. This isn't a list of things you concede; it's a list of things that, if shown, would defeat your case.

**Length:** 250–450 words. Direct prose; no headings needed unless they help.

---

${transcript}

---

Write your closing now.`;
}

// =============================================================================
// Final synthesis — map of the disagreement
// =============================================================================

export function finalSynthesisPrompt(
  ctx: DebateContext,
  transcript: string,
): string {
  return `You are moderating a structured debate. The debate is complete. Your job is to produce the **final synthesis** — a map of the disagreement.

**The motion:** ${ctx.motion}
**Debater A (${ctx.debaterAName}):** ${ctx.positionA}
**Debater B (${ctx.debaterBName}):** ${ctx.positionB}

**Crucial constraints on your synthesis:**
- **Do not declare a winner.** Do not score the debaters.
- **Do not claim agreement that the debaters haven't explicitly stated.** It is far better to under-claim agreement than to over-claim it. If you're unsure whether the two debaters actually agree on something, leave it out.
- **Be precise about what each side has and hasn't said.** Use quotes where they help. If a side didn't address a crux, say so — don't infer their view.
- **Don't soften the disagreement.** The whole point is to make the disagreement legible.

Produce the following sections (use these exact H2 headings):

## TL;DR

One paragraph (3–5 sentences). What was the debate about? What are the major cruxes? Where does the disagreement chiefly sit?

## The cruxes

For each crux the moderator identified in round 4, produce a sub-section. Use H3 for each crux's statement.

For each crux:
- **A (${ctx.debaterAName}):** the strongest version of A's view on this crux. Quote or paraphrase from the transcript.
- **B (${ctx.debaterBName}):** the strongest version of B's view on this crux. Quote or paraphrase.
- **Empirical resolution:** if A or B identified a concrete observation, prediction, bet, or test that could settle this crux, state it. If neither did, or the crux is philosophical/definitional and not resolvable by evidence, state that clearly.

## Strongest case — Debater A (${ctx.debaterAName})

In your own words, the strongest version of A's overall case, drawn from the opening, rebuttal, round 5, and closing. 1–2 paragraphs. Quote sparingly where it helps.

## Strongest case — Debater B (${ctx.debaterBName})

Same for B. 1–2 paragraphs.

## What would change each side's mind

Direct from the closings. Quote where possible.
- **A:** [what would change A's mind]
- **B:** [what would change B's mind]

## Notes on the debate

Brief, optional. Were there sub-questions that came up and got dropped? Did either side strawman, motte-and-bailey, or refuse to engage on something important? Don't editorialise; only flag concrete issues you can point to in the transcript.

---

**Style:** Quote-heavy. Tight. The reader should come away with a clear picture of (a) the strongest case for each side, and (b) exactly where they disagree.

---

# Full debate transcript

${transcript}

---

Write the final synthesis now.`;
}
