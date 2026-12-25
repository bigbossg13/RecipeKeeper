// Doubles, halves or triples the amount at the start of an ingredient line.
const GLYPHS = {
  '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅕': 1 / 5, '⅖': 2 / 5, '⅗': 3 / 5, '⅘': 4 / 5,
  '⅙': 1 / 6, '⅚': 5 / 6, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8,
}
const NICE = [
  [1 / 16, '1/16'], [1 / 12, '1/12'], [1 / 8, '⅛'], [1 / 6, '⅙'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [1 / 2, '½'],
  [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [5 / 6, '⅚'], [7 / 8, '⅞'],
]
const G = `[${Object.keys(GLYPHS).join('')}]`
const FRACTION = String.raw`\d{1,2}\s?[/⁄]\s?(?:2|3|4|5|6|8|16)(?!\d)`
// 1 1/2, 1½, 1 and 1/2, 1/2, ½, 1.5, 1,000, 2
const NUMBER = String.raw`(?:\d+\s?(?:and\s|&\s?|-)?\s?(?:${G}|${FRACTION})|${G}|${FRACTION}|\d{1,3}(?:,\d{3})+|\d*\.\d+|\d+)`
const AMOUNT = String.raw`${NUMBER}(?:\s?(?:-|–|—|to\s|or\s)\s?${NUMBER})?`
const METRIC = 'g|gr|grams?|kg|kgs|kilos?|kilograms?|mg|ml|mls|millilit(?:er|re)s?|cl|dl|l|lit(?:er|re)s?'
const MEASURE = `${METRIC}|cups?|c|teaspoons?|tsps?|t|tablespoons?|tbsps?|tbs|ounces?|oz|fl\\.?\\s?oz|fluid\\sounces?|pounds?|lbs?|pints?|pts?|quarts?|qts?|gallons?|sticks?`

const START = new RegExp(String.raw`^((?:about|approx\.?|approximately|roughly|~)?\s*)(${AMOUNT})(.*)$`, 'is')
// Sizes, not amounts: "9-inch crust", "2% milk", "7-grain bread", "80/20 beef".
const NOT_AMOUNT = /^\s?(?:%|"|”|″|°|\/|-(?!\s)|(?:inch|inches|in\.|cm|mm|degrees?)\b)/i
const UNIT = new RegExp(String.raw`^\s*-?\s*(?:${MEASURE})(?![a-z])\.?`, 'i')
// The same amount said again, or added on: "(281g)", "/ 240ml", "plus 2 tablespoons", "2 oz".
const ALSO = new RegExp(
  String.raw`^(\s*(?:\(|/|,|\+|&|=|plus\s|and\s|or\s)?\s*(?:about\s|approx\.?\s|~|plus\s)?\s*)(${AMOUNT})((?:\s|-)*(?:${MEASURE})(?![a-z])\.?)(?!\s*(?:each|apiece))`,
  'i',
)

function toNumber(text) {
  let rest = text.replace(/,(?=\d{3})/g, '').replace(/\band\b|&/i, ' ')
  let total = 0
  rest = rest.replace(new RegExp(G), glyph => { total += GLYPHS[glyph]; return ' ' })
  rest = rest.replace(/(\d+)\s?[/⁄]\s?(\d+)/, (_, top, bottom) => { total += top / bottom; return ' ' })
  const whole = /\d*\.\d+|\d+/.exec(rest)
  return total + (whole ? Number(whole[0]) : 0)
}

function format(value, asDecimal) {
  if (asDecimal) return String(value >= 10 ? Math.round(value) : Math.round(value * 100) / 100)
  const whole = Math.floor(value + 0.001)
  const part = value - whole
  if (Math.abs(part) < 0.01) return String(whole)
  const nice = NICE.find(([size]) => Math.abs(size - part) < 0.004)
  if (!nice) return String(Math.round(value * 100) / 100)
  return whole ? `${whole}${nice[1].length > 1 ? ' ' : ''}${nice[1]}` : nice[1]
}

function scaleAmount(text, factor, unitText) {
  const asDecimal = /\.\d/.test(text) || new RegExp(`^[\\s-]*(?:${METRIC})(?![a-z])`, 'i').test(unitText)
  let last = 0
  const scaled = text.replace(new RegExp(NUMBER, 'gi'), number => {
    last = toNumber(number) * factor
    return format(last, asDecimal)
  })
  return { text: scaled, value: last }
}

const COUNTED = 'cup|teaspoon|tablespoon|ounce|pound|pint|quart|gallon|stick|can|clove|package|packet|jar|slice|egg|lemon|lime|onion|carrot'
const PLURAL = new RegExp(String.raw`^(\s+(?:(?:extra[- ])?(?:large|medium|small)\s+)?(?:\([^)]*\)\s+)?)(${COUNTED})(s?)(?![a-z-])`, 'i')

const fixPlural = (rest, value) =>
  rest.replace(PLURAL, (_, before, word) => `${before}${word}${value > 1 ? 's' : ''}`)

export function scaleIngredient(line, factor) {
  const start = START.exec(line)
  if (factor === 1 || !start) return line
  const [, before, amount, after] = start
  if (NOT_AMOUNT.test(after) || /^0\d/.test(amount) || !toNumber(amount)) return line

  const first = scaleAmount(amount, factor, after)
  let result = before + first.text
  let rest = fixPlural(after, first.value)
  // Only a measured amount can have a second amount: "1 can (14 oz)" is still a 14 oz can.
  const unit = UNIT.exec(rest)
  if (!unit) return result + rest
  result += unit[0]
  rest = rest.slice(unit[0].length)
  for (let more = ALSO.exec(rest); more; more = ALSO.exec(rest)) {
    const next = scaleAmount(more[2], factor, more[3])
    result += more[1] + next.text + fixPlural(more[3], next.value)
    rest = rest.slice(more[0].length)
  }
  return result + rest
}

export const canScale = ingredients => ingredients.some(line => scaleIngredient(line, 2) !== line)
