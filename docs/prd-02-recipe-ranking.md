# PRD 02 — Recipe Ranking

> **User story:** As a user, I see recipes ranked by how well they match my available ingredients, so the top suggestions are the ones I can actually prepare.

## Problem

A search may return dozens of matches. The user needs the 3 most relevant — ranked by how close they are to being makeable with what they have.

## Ranking Signals

| Priority | Signal | Formula | Rationale |
|----------|--------|---------|-----------|
| 1st | Ingredient coverage | `matched / total_ingredients` | "Can I make this?" — percentage, not absolute count |
| 2nd | Community rating | `ratings` (0-5) | Tiebreaker between equal coverage |
| 3rd | Simplicity | `max(0, 10 - total_ingredients) / 10` | Fewer ingredients = more achievable |

```
score = (coverage * 10) + (rating * 1) + (simplicity * 0.5)
```

Weights tuned by testing. Principle: **coverage > rating > simplicity**.

## Matching

Substring match: user says "garlic" → matches "2 cloves garlic, minced" and "garlic powder". No semantic matching ("cheddar" won't match "cheese") — acceptable for prototype.

## Pipeline

```
Filter (WHERE time, category, rating)
  → Match (count ingredient hits per recipe)
    → Rank (score formula)
      → Return top 15 with metadata
```

Filters are indexed. Ranking runs on the filtered subset only.

## Tool Response

```json
{
  "results": [{
    "id": 42,
    "title": "Chicken Fried Rice",
    "category": "Asian Recipes",
    "cook_time": 15,
    "prep_time": 10,
    "rating": 4.8,
    "total_ingredients": 9,
    "matched_ingredients": ["chicken", "rice", "egg"],
    "missing_ingredients": ["soy sauce", "sesame oil", "garlic", "green onion", "vegetable oil", "pepper"],
    "coverage": 0.33,
    "image": "https://..."
  }],
  "total_matches": 47
}
```

The agent decides how to present this — it may highlight coverage for one recipe and rating for another.

## Edge Cases

| Scenario | Behavior |
|----------|----------|
| No ingredients provided | Rank by rating only within filtered set |
| 100% coverage | Highlight: "You have everything!" |
| Best match < 40% | Suggest adding more ingredients |
| Tied scores | Random tiebreak for variety |
| Missing cook_time (15% of data) | Excluded from time-filtered results; included otherwise with "time not specified" |

## Success Criteria

- Highest coverage recipe always ranks first
- Matched/missing ingredients correctly reported
- Query executes under 100ms
- "chicken and rice" → chicken fried rice ranks above chicken salad

## Out of Scope

Personalized ranking, nutritional filtering, semantic ingredient matching.
