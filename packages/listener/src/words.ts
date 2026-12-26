/**
 * How the speech model spells each number, as ids from its token list
 * (tokens.txt in the model's release). Words that sound the same are listed too, because the
 * model may prefer them.
 */
/** Stored with each event that a heard call produced. */
export const MODEL_ID = "sherpa-kws-zipformer-gigaspeech-3.3M-2024-01-01-int8";

const TEEN = [82, 63];
const UNITS: readonly (readonly number[][])[] = [
  [[20, 181, 38, 22], [432]], // zero, oh
  [[119], [69, 78]], // one, won
  [[275], [7], [7, 22]], // two, to, too
  [[384]],
  [[430], [47]], // four, for
  [[55, 202]],
  [[450]],
  [[117, 57, 9]],
  [[52, 166], [6, 82]], // eight, ate
  [[475]],
  [[62, 63]],
  [[52, 50, 57, 9]],
  [[62, 56, 131, 57]],
  [[273, 128, ...TEEN]],
  [[430, ...TEEN]],
  [[198, 48, ...TEEN]],
  [[450, ...TEEN]],
  [[117, 57, 9, ...TEEN]],
  [[52, 166, 10, 63]],
  [[475, ...TEEN]],
];
const TWENTY = 466;

export const MAX_NUMBER = 29;

/** Every way the model may write a number from 0 to MAX_NUMBER. */
export function spellings(value: number): readonly (readonly number[])[] {
  if (value < 20) return UNITS[value]!;
  if (value === 20) return [[TWENTY]];
  return UNITS[value - 20]!.map((unit) => [TWENTY, ...unit]);
}
