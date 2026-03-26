const UNITS = [
  'cups?',
  'tablespoons?',
  'tbsp',
  'teaspoons?',
  'tsp',
  'ounces?',
  'oz',
  'pounds?',
  'lbs?',
  'cloves?',
  'cans?',
  'packages?',
  'pinch',
  'dash',
  'bunch',
  'heads?',
  'stalks?',
  'slices?',
  'pieces?',
  'quarts?',
  'pints?',
  'gallons?',
  'liters?',
  'ml',
  'kg',
  'grams?',
  'g',
];

const UNIT_PATTERN = UNITS.join('|');

// Matches leading quantities: digits, fractions (1/2), unicode fractions (½ ¼ ⅓), decimals
// followed by optional units
const LEADING_QTY_RE = new RegExp(
  `^[\\d\\s./\\u00BC-\\u00BE\\u2150-\\u215E]*(${UNIT_PATTERN})\\b\\s*(?:of\\s+)?`,
  'i',
);

// Fallback: strip pure numeric/fraction prefixes without a recognized unit
const LEADING_NUMBER_RE = /^[\d\s./\u00BC-\u00BE\u2150-\u215E]+/;

const TRAILING_PREP_RE = /,\s*.*$/;
const TO_TASTE_RE = /\s+to\s+taste$/;

/**
 * Strips leading quantities (numbers, fractions, units) and trailing prep notes
 * from raw ingredient strings.
 *
 * "2 cloves garlic, minced" -> "garlic"
 * "1 cup all-purpose flour" -> "all-purpose flour"
 * "salt and pepper to taste" -> "salt and pepper"
 * "½ cup milk" -> "milk"
 */
export function simplifyIngredient(raw: string): string {
  let s = raw.toLowerCase().trim();

  // Strip trailing prep notes after comma
  s = s.replace(TRAILING_PREP_RE, '');

  // Strip "to taste"
  s = s.replace(TO_TASTE_RE, '');

  // Strip leading quantity + unit
  if (LEADING_QTY_RE.test(s)) {
    s = s.replace(LEADING_QTY_RE, '');
  } else {
    // Strip bare numbers/fractions
    s = s.replace(LEADING_NUMBER_RE, '');
  }

  return s.trim();
}
