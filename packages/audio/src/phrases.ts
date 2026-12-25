const SMALL = [
  ...["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"],
  ...["eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen"],
  ...["eighteen", "nineteen"],
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

/** Spelled out, because voices can read "0-0-2" as a date or a phone number. */
export function numberWord(value: number): string {
  if (value < 20) return SMALL[value] ?? String(value);
  if (value > 99) return String(value);
  const rest = value % 10;
  return TENS[Math.floor(value / 10)]! + (rest ? `-${SMALL[rest]}` : "");
}

/** [0, 0, 2] is spoken "zero, zero, two". */
export const spokenScore = (call: readonly number[]): string => call.map(numberWord).join(", ");
