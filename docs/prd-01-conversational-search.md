# PRD 01 — Conversational Recipe Search

> **User story:** As a user, I can describe what ingredients I have at home and get recipe suggestions through a conversation.

## Problem

10,000 recipes. Users have random ingredients at home. Traditional search forces them into forms and filters. A conversational agent lets them say what they have and get answers.

## Approach Decision

Five ways to connect an LLM to a recipe database. We evaluated each:

| Approach | Strength | Weakness | Verdict |
|----------|----------|----------|---------|
| **Context stuffing** | Simplest implementation | 10k recipes ≈ 2-3M tokens. Exceeds context windows, high cost, no structured ranking | Not viable |
| **RAG** | Great for semantic queries ("something comforting") | Ingredient coverage can't be expressed as vector distance. "chicken and rice" matches "chicken soup" | Wrong tool for the job |
| **Tool use** | Precise, deterministic. SQL handles matching, LLM handles language | No fuzzy/semantic search | **Best fit** |
| **MCP** | Standardized, multi-client ready | Protocol overhead for a single-agent prototype | Over-engineered |
| **Hybrid (Tools + RAG)** | Best of both worlds | Two systems to build for marginal gain | Ideal later, not now |

**Chosen: Tool use.** The problem is structured (match ingredients → rank recipes). SQL does this better than vectors. The LLM adds the natural language layer. RAG can be added later via pgvector without rebuilding.

## User Flow

1. User opens the app → chat interface with: *"Tell me what's in your fridge and I'll find you something to cook."*
2. User describes their situation in natural language.
3. Agent extracts intent, calls `search_recipes` with all parameters in one shot.
4. Agent presents top 3 recipes conversationally.

**Example inputs:**

| Message | Extracted parameters |
|---------|---------------------|
| "I have chicken, rice, and some vegetables" | `ingredients: [chicken, rice, vegetables]` |
| "Something quick with pasta, 20 minutes max" | `ingredients: [pasta], max_time: 20` |
| "Highly rated Mexican beef recipe" | `ingredients: [beef], category: Mexican Recipes, min_rating: 4.5` |

**Example output:**

> 1. **Chicken Fried Rice** (25 min) — Uses your chicken and rice. Missing: soy sauce, sesame oil, garlic. Rated 4.8/5.
> 2. **Chicken Rice Casserole** (55 min) — Uses all three. Missing: cream of mushroom soup, cheddar cheese. Rated 4.6/5.
> 3. **One-Pot Chicken and Rice** (40 min) — Uses your chicken and rice. Missing: chicken broth, onion. Rated 4.7/5.

## Tools

Two tools. One does the work, one fetches details.

### `search_recipes`

| Parameter | Type | Required | Notes |
|-----------|------|----------|-------|
| `ingredients` | string[] | No | Matched against recipe ingredient strings via substring |
| `max_time` | int | No | Filters on cook_time + prep_time |
| `category` | string | No | Exact match. 983 categories listed in system prompt for LLM mapping. |
| `min_rating` | float | No | 0-5 scale |
| `max_results` | int | No | Default 15 (3 shown + 12 pool for refinement) |

All optional. Filters apply as WHERE clauses first, then ranking runs on the reduced set.

**Execution:** Filter (SQL WHERE) → Match (count ingredient hits) → Rank (coverage score) → Return top N.

### `get_recipe_details`

| Parameter | Type | Required |
|-----------|------|----------|
| `recipe_id` | int | Yes |

Returns full recipe: ingredients with quantities, times, rating, category, image.

### Why 2 tools, not 5?

Started with separate `filter_by_time`, `filter_by_category`, `list_categories` tools. Merged filters into `search_recipes` to avoid multi-step chaining (more latency, more LLM errors). Dropped `list_categories` — 983 items is useless to list; included in system prompt instead.

## Edge Cases

| Scenario | Behavior |
|----------|----------|
| Vague input ("what should I cook?") | Ask for ingredients |
| No matches | Show closest partial matches, explain coverage |
| Unknown ingredient ("jackfruit") | Acknowledge, search with remaining ingredients |
| Non-food input | Stay on topic |

## Success Criteria

- Natural language → correct tool call >90% of the time
- Response under 3 seconds (LLM + DB)
- Agent queries the DB — never hallucinates recipes
- One message from open to results

## Out of Scope

User accounts, cross-session history, image recognition, meal planning, shopping lists.
