/**
 * Finds a called score in continuous speech.
 *
 * The model gives, for each 40 ms of sound, how well each word piece fits. The spotter
 * follows every score that could be called, and compares each with the model's own best
 * guess at what was said. A call scores near 0 when it explains the sound as well as
 * that guess does, and far below 0 when something else was said. The result is a
 * matching score. It is not a probability.
 */
import { spellings } from "./words";

export type Call = readonly number[];

export interface Heard {
  call: Call;
  /** 0 is a perfect match with the model's own best guess. Lower is worse. */
  match: number;
}

/** Log scores for every token after a two-token context, for one moment of sound. */
export type Scorer = (contexts: readonly Context[]) => Promise<Float32Array[]>;
export type Context = readonly [number, number];

const BLANK = 0;
const START: Context = [BLANK, BLANK];

/**
 * Chosen by trying values on recorded voices with added noise
 * (docs/reports/voice-calls.md). A call that can come next in the match needs less
 * proof than any other, which is what keeps another court's score out.
 */
const EXPECTED_MIN = -9;
const OTHER_MIN = -3;
const EXPECTED_LEAD = 2;
/** The best call must beat the next best by this much. */
const MARGIN = 0.5;

/** Below this, a partly heard call is dropped to save work. */
const PRUNE = -14;
/** How long a call must stand with nothing better, in 40 ms steps. */
const SETTLE = 12;
/** "Five, fourteen" begins with "five, four". The longer one wins if it is this close. */
const LONGER = 3;

/** After this long without a word, what was said before no longer matters. */
const PAUSE = 25;

interface Node {
  context: Context;
  next: Map<number, Node>;
  call: Call | null;
}

const key = ([a, b]: Context) => a * 1000 + b;

function buildTree(calls: readonly Call[]): Node {
  const root: Node = { context: START, next: new Map(), call: null };
  for (const call of calls) {
    let ends = [root];
    for (const number of call) {
      ends = ends.flatMap((end) =>
        spellings(number).map((tokens) => {
          let node = end;
          for (const token of tokens) {
            let next = node.next.get(token);
            if (!next) {
              next = { context: [node.context[1], token], next: new Map(), call: null };
              node.next.set(token, next);
            }
            node = next;
          }
          return node;
        }),
      );
    }
    for (const end of ends) end.call = call;
  }
  return root;
}

const tokensOf = (call: Call) => call.flatMap((number) => spellings(number)[0]!);
function continues(long: Call, short: Call): boolean {
  const start = tokensOf(short);
  const whole = tokensOf(long);
  return whole.length > start.length && start.every((token, i) => token === whole[i]);
}

export class Spotter {
  private root: Node = buildTree([]);
  private expected = new Set<string>();
  /** Best score of each partly or fully heard call. */
  private active = new Map<Node, number>();
  private guess: Context = START;
  /** Best match so far of each complete call in the current stretch of speech. */
  private found = new Map<Call, { match: number; end: number }>();
  private now = 0;
  private blanks = 0;
  private improvedAt = 0;

  /**
   * `calls` is everything that could be called. `expected` is what can come next in
   * this match, and may include calls that are not in `calls`.
   */
  listenFor(calls: readonly Call[], expected: readonly Call[]) {
    const all = new Map([...calls, ...expected].map((call) => [call.join(), call]));
    this.root = buildTree([...all.values()]);
    this.expected = new Set(expected.map((call) => call.join()));
    this.reset();
  }

  reset() {
    this.active.clear();
    this.found.clear();
    this.guess = START;
    this.now = 0;
    this.improvedAt = 0;
  }

  /** True once nothing has been said for a while. */
  get isQuiet() {
    return this.blanks >= PAUSE && this.found.size === 0;
  }

  /** Takes the next 40 ms. Returns a call once it is complete and nothing beats it. */
  async step(scorer: Scorer): Promise<Heard | null> {
    const contexts = new Map<number, Context>([
      [key(this.guess), this.guess],
      [key(START), START],
    ]);
    for (const node of this.active.keys()) contexts.set(key(node.context), node.context);
    const rows = await scorer([...contexts.values()]);
    const scores = new Map([...contexts.keys()].map((k, i) => [k, rows[i]!]));

    const own = scores.get(key(this.guess))!;
    let best = BLANK;
    for (let token = 1; token < own.length; token++) if (own[token]! > own[best]!) best = token;
    // Judged against the best score after any of the contexts, so no call can beat it.
    let reference = -Infinity;
    for (const row of rows) for (const score of row) if (score > reference) reference = score;
    if (best !== BLANK) {
      this.guess = [this.guess[1], best];
      this.blanks = 0;
    } else if (++this.blanks === PAUSE) {
      this.guess = START;
    }

    const next = new Map<Node, number>();
    const offer = (node: Node, score: number) => {
      if (score > PRUNE && score > (next.get(node) ?? -Infinity)) next.set(node, score);
    };
    for (const [node, score] of [[this.root, 0] as const, ...this.active]) {
      const row = scores.get(key(node.context))!;
      if (node !== this.root) offer(node, score + row[BLANK]! - reference);
      for (const [token, child] of node.next) offer(child, score + row[token]! - reference);
    }
    this.active = next;

    this.now += 1;
    for (const [node, match] of next) {
      if (!node.call) continue;
      const before = this.found.get(node.call);
      if (before && match <= before.match) continue;
      this.found.set(node.call, { match, end: this.now });
      if (match >= this.least(node.call)) this.improvedAt = this.now;
    }
    if (this.found.size === 0 || this.now - this.improvedAt < SETTLE) return null;
    return this.settle();
  }

  private least(call: Call) {
    return this.expected.has(call.join()) ? EXPECTED_MIN : OTHER_MIN;
  }

  private settle(): Heard | null {
    const ranked = [...this.found]
      .map(([call, { match, end }]) => {
        const lead = this.expected.has(call.join()) ? EXPECTED_LEAD : 0;
        return { call, match, end, rank: match + lead };
      })
      .sort((x, y) => y.rank - x.rank);
    let best = ranked[0]!;
    for (const other of ranked) {
      if (continues(other.call, best.call) && other.match > best.match - LONGER) best = other;
    }
    const rival = ranked.find(({ call }) => call !== best.call && !continues(best.call, call));
    const clear = !rival || best.rank - rival.rank >= MARGIN;
    if (clear && best.match >= this.least(best.call)) {
      this.reset();
      return { call: best.call, match: best.match };
    }
    // Not settled. Let go of what is past, but keep following a call still being spoken.
    for (const { call, end } of ranked) if (this.now - end >= SETTLE) this.found.delete(call);
    return null;
  }
}
