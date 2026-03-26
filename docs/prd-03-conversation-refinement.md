# PRD 03 — Conversation Refinement

> **User story:** As a user, I can refine my search by continuing the conversation — rejecting suggestions, adding constraints, or changing direction — without starting over.

## Problem

First suggestions may miss. The user should be able to say what's wrong and get better results instantly, without repeating themselves.

## Pool Strategy

Initial `search_recipes` returns **15 recipes**. Top 3 shown, 12 held in pool. This enables instant replacements without hitting the DB.

## Refinement Types

### Soft (no DB query — instant)

The agent re-selects from the existing pool.

| User says | Signal extracted | Action |
|-----------|-----------------|--------|
| "Not that one" | None | Next from pool |
| "Too many ingredients" | Prefer simplicity | Re-rank pool, prioritize fewer ingredients |
| "Something simpler" | Prefer simplicity | Same |
| "Show me more" | None | Next 3 from pool |

### Hard (new DB query — <3s)

New constraints require a fresh `search_recipes` call.

| User says | Action |
|-----------|--------|
| "Actually only 30 minutes" | Re-query with `max_time: 30` + existing ingredients |
| "I also have garlic and onions" | Re-query with expanded ingredient list |
| "Nothing Asian" | Re-query with category exclusion |
| "Forget chicken, try pasta" | Full reset, new query |

## Context

The agent tracks across messages:
- **Ingredients** — accumulated ("I have chicken" + later "and garlic")
- **Constraints** — time, category, rating
- **Rejected recipe IDs** — never repeat
- **Shown recipe IDs** — avoid duplicates

Stored in session, not DB. Lost on close. Passed as a state summary with each LLM call — not full message history. After 10+ exchanges, older messages are summarized.

## Edge Cases

| Scenario | Behavior |
|----------|----------|
| Contradictory ("quick" then "all day") | Use latest, confirm: "Got it, no rush" |
| 5+ rejections from same pool | Suggest changing ingredients |
| Ambiguous ("something else?") | Ask: "Different recipes or different ingredients?" |
| Pool exhausted | Re-query with relaxed filters |

## Success Criteria

- Context maintained across 5+ exchanges
- Rejection with reason → visibly different replacements
- Soft refinements: <1s
- Hard refinements: <3s
- User never repeats themselves

## Out of Scope

Cross-session persistence, learning from past conversations, multi-user, voice.
