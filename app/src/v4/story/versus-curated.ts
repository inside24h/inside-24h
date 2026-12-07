// Phase P3 (roadmap 2026-11-24): the curated versus pages. Owner decision: versus pages come ONLY from this list (plus
// Compare's PAIRS, the app's own suggested comparisons); pages are never generated for every pair of foods. The owner
// reviews and edits this list: add, remove or reword a row, rebuild, and the /compare/<a>-vs-<b>/ pages, the sitemap and
// the tests (versus-curated.test.ts) follow.
// Each row: two foods by database id (fooddb.json), at one usual serving, or `id@<grams>` for another amount; `q` is
// how people search for it ("coffee vs tea"), used for the page's title and heading; `frame` (optional) says what the
// pair has in common when the five measures cannot part them ("same caffeine, different sugar").

/** The app's suggested comparisons (Compare.tsx shows them as buttons), as the words the app parses. */
export const PAIRS: [string, string][] = [
  // (round 5: the same amount of water as the can, so the race out of the stomach is fair)
  ['1 can of cola', '330 ml of water'], ['1 can of cola', 'diet cola'], ['orange juice', '1 orange'],
  ['beer', 'glass of red wine'], ['doughnut', '1 apple'], ['white bread', 'rye bread'],
  ['espresso', 'energy drink'], ['cornflakes', 'oatmeal'], ['potato chips', 'almonds'],
  ['milk chocolate', 'dark chocolate'], ['white rice', 'lentils'], ['coffee with milk', 'cappuccino'],
];

export interface CuratedPair { a: string; b: string; q: string; frame?: string }

/** The starter list: comparisons people search for (owner to review). */
export const VERSUS_CURATED: CuratedPair[] = [
  // coffee, tea and caffeine
  { a: 'filter-coffee', b: 'black-tea', q: 'Coffee vs tea' },
  { a: 'filter-coffee', b: 'green-tea', q: 'Coffee vs green tea' },
  { a: 'espresso', b: 'filter-coffee', q: 'Espresso vs filter coffee' },
  { a: 'filter-coffee', b: 'energy-drink', q: 'Coffee vs energy drink' },
  { a: 'matcha', b: 'filter-coffee', q: 'Matcha vs coffee' },
  { a: 'green-tea', b: 'black-tea', q: 'Green tea vs black tea', frame: 'Same almost-zero kcal; the difference is the caffeine' },
  { a: 'cappuccino', b: 'latte', q: 'Cappuccino vs latte' },
  { a: 'cola', b: 'filter-coffee', q: 'Cola vs coffee' },
  { a: 'energy-drink', b: 'cola', q: 'Energy drink vs cola' },
  // alcohol
  { a: 'red-wine', b: 'white-wine', q: 'Red wine vs white wine', frame: 'Almost the same alcohol and kcal per glass: the color changes little in your body' },
  { a: 'vodka', b: 'beer', q: 'Vodka vs beer' },
  { a: 'vodka', b: 'red-wine', q: 'Vodka vs wine' },
  { a: 'hard-seltzer', b: 'beer', q: 'Hard seltzer vs beer' },
  { a: 'hard-cider', b: 'beer', q: 'Cider vs beer' },
  // soft drinks and juice
  { a: 'orange-juice', b: 'cola', q: 'Orange juice vs cola', frame: 'Similar kcal and a similar sugar rise; cola adds caffeine, the juice a little protein' },
  { a: 'lemonade', b: 'cola', q: 'Lemonade vs cola' },
  { a: 'kombucha', b: 'cola', q: 'Kombucha vs soda' },
  { a: 'sports-drink', b: 'water', q: 'Sports drink vs water' },
  { a: 'coconut-water', b: 'sports-drink', q: 'Coconut water vs sports drink' },
  { a: 'sparkling-water', b: 'water', q: 'Sparkling water vs still water', frame: 'Both are water to your body: no kcal, no sugar, no caffeine' },
  { a: 'apple-juice', b: 'apple', q: 'Apple juice vs an apple' },
  { a: 'smoothie', b: 'orange-juice', q: 'Smoothie vs juice' },
  // milk and yogurt
  { a: 'milk-whole', b: 'milk-skimmed', q: 'Whole milk vs skim milk' },
  { a: 'oat-milk', b: 'almond-milk', q: 'Oat milk vs almond milk' },
  { a: 'oat-milk', b: 'milk-whole', q: 'Oat milk vs cow’s milk' },
  { a: 'soy-milk', b: 'milk-whole', q: 'Soy milk vs cow’s milk', frame: 'About the same protein and blood sugar rise; cow’s milk has far more saturated fat' },
  { a: 'yogurt-greek', b: 'yogurt-plain', q: 'Greek yogurt vs regular yogurt' },
  { a: 'kefir', b: 'yogurt-plain', q: 'Kefir vs yogurt' },
  // grains, bread and breakfast
  { a: 'rice-white', b: 'rice-brown', q: 'White rice vs brown rice' },
  { a: 'pasta', b: 'rice-white', q: 'Pasta vs rice' },
  { a: 'pasta-wholewheat', b: 'pasta', q: 'Whole-wheat pasta vs regular pasta' },
  { a: 'bread-white', b: 'bread-wholemeal', q: 'White bread vs wholemeal bread' },
  { a: 'bagel', b: 'bread-white', q: 'Bagel vs bread' },
  { a: 'granola', b: 'oatmeal', q: 'Granola vs oatmeal' },
  { a: 'muesli', b: 'granola', q: 'Muesli vs granola' },
  { a: 'quinoa', b: 'rice-white', q: 'Quinoa vs rice' },
  { a: 'potato-boiled', b: 'rice-white', q: 'Potato vs rice' },
  { a: 'sweet-potato', b: 'potato-boiled', q: 'Sweet potato vs potato' },
  { a: 'fries', b: 'potato-baked', q: 'Fries vs baked potato' },
  { a: 'pancake', b: 'waffles', q: 'Pancakes vs waffles' },
  { a: 'croissant', b: 'bagel', q: 'Croissant vs bagel' },
  // protein
  { a: 'chicken-breast', b: 'beef-steak', q: 'Chicken vs beef' },
  { a: 'salmon', b: 'tuna-canned', q: 'Salmon vs tuna' },
  { a: 'turkey-breast', b: 'chicken-breast', q: 'Turkey vs chicken' },
  { a: 'tofu', b: 'chicken-breast', q: 'Tofu vs chicken' },
  { a: 'egg-boiled', b: 'egg-fried', q: 'Boiled egg vs fried egg', frame: 'The same protein; frying adds a little fat and kcal' },
  { a: 'lentils', b: 'chickpeas', q: 'Lentils vs chickpeas' },
  // snacks and sweets
  { a: 'honey', b: 'sugar', q: 'Honey vs sugar' },
  { a: 'popcorn', b: 'potato-chips', q: 'Popcorn vs chips' },
  { a: 'almonds', b: 'walnuts', q: 'Almonds vs walnuts' },
  { a: 'peanut-butter', b: 'nutella', q: 'Peanut butter vs Nutella' },
  { a: 'banana', b: 'apple', q: 'Banana vs apple' },
  { a: 'dates', b: 'raisins', q: 'Dates vs raisins' },
  { a: 'muffin', b: 'doughnut', q: 'Muffin vs donut' },
  { a: 'protein-bar', b: 'granola-bar', q: 'Protein bar vs granola bar' },
  // meals
  { a: 'pizza', b: 'hamburger', q: 'Pizza vs burger' },
  { a: 'ramen', b: 'pho', q: 'Ramen vs pho' },
  { a: 'hummus', b: 'guacamole', q: 'Hummus vs guacamole' },
  { a: 'butter', b: 'olive-oil', q: 'Butter vs olive oil' },
];
