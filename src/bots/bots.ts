import { SPADES, rankOf, suitOf, type Card } from "../engine/cards";
import {
  beats,
  legalFromHand,
  otherTeam,
  partnerOf,
  placeBid,
  playCard,
  revealHand,
  scoreTeam,
  teamOf,
  type GameState,
  type Play,
  type Seat
} from "../engine/game";
import type { Rng } from "../engine/rng";
import { viewFor, type PlayerView } from "../engine/view";
import { heuristicPlay, type PlayContext } from "./heuristic";

export type Difficulty = "easy" | "normal" | "hard";
export const DIFFICULTIES: readonly Difficulty[] = ["easy", "normal", "hard"];

export interface BotOptions {
  rng?: Rng;
  /** Hard only: number of sampled deals per decision. */
  samples?: number;
}

// ---------------------------------------------------------------- knowledge

function knownVoids(tricks: readonly Play[][]): boolean[][] {
  const voids = [0, 1, 2, 3].map(() => [false, false, false, false]);
  for (const plays of tricks) {
    if (!plays.length) continue;
    const led = suitOf(plays[0].card);
    for (const p of plays) if (suitOf(p.card) !== led) voids[p.seat][led] = true;
  }
  return voids;
}

export function contextFromView(view: PlayerView): PlayContext {
  const played = new Array<boolean>(52).fill(false);
  for (const t of view.tricks) for (const p of t.plays) played[p.card] = true;
  for (const p of view.trick) played[p.card] = true;
  return {
    seat: view.seat,
    hand: view.hand,
    legal: view.legal,
    trick: view.trick,
    played,
    bids: view.bids.map((b) => b ?? 0),
    won: view.won,
    tricksLeft: 13 - view.tricks.length,
    bags: view.bags,
    voids: knownVoids([...view.tricks.map((t) => t.plays), view.trick])
  };
}

// ---------------------------------------------------------------- playing

function easyPlay(view: PlayerView, rng: Rng): Card {
  const legal = view.legal;
  if (legal.length === 1) return legal[0];
  if (rng() < 0.25) return legal[Math.floor(rng() * legal.length)];
  const byRank = [...legal].sort((a, b) => rankOf(a) - rankOf(b));
  if (view.trick.length === 0) return byRank[byRank.length - 1];
  const led = suitOf(view.trick[0].card);
  let best = view.trick[0];
  for (const p of view.trick) if (beats(p.card, best.card, led)) best = p;
  const winners = byRank.filter((c) => beats(c, best.card, led));
  // Take the trick when it can (no partner awareness), else throw the lowest card.
  return winners.length && rng() < 0.7 ? winners[0] : byRank[0];
}

export function botPlay(view: PlayerView, difficulty: Difficulty, options: BotOptions = {}): Card {
  const rng = options.rng ?? Math.random;
  if (view.legal.length === 0) throw new Error("No legal play.");
  if (difficulty === "easy") return easyPlay(view, rng);
  if (difficulty === "normal" || view.legal.length === 1) return heuristicPlay(contextFromView(view));
  return monteCarloPlay(view, rng, options.samples ?? 48);
}

// ---------------------------------------------------------------- Hard: Monte Carlo

/**
 * Deal the unseen cards to the other seats. In Mirror Spades every bid is that seat's spade count,
 * so each seat gets exactly the spades it still holds (its bid minus the spades it has played);
 * the side cards are then dealt consistently with the voids each seat has shown.
 */
export function sampleDeal(view: PlayerView, rng: Rng, voids: boolean[][], played: Set<Card>): Card[][] {
  const mine = new Set(view.hand);
  const unknownSpades: Card[] = [];
  const unknownSide: Card[] = [];
  for (let c = 0; c < 52; c++) if (!played.has(c) && !mine.has(c)) (suitOf(c) === SPADES ? unknownSpades : unknownSide).push(c);
  const spadesLeft = [0, 1, 2, 3].map((s) => (s === view.seat ? 0 : Math.max(0, (view.bids[s] ?? 0) - spadesPlayedBy(view, s))));

  for (let attempt = 0; attempt < 30; attempt++) {
    const hands: Card[][] = [[], [], [], []];
    hands[view.seat] = [...view.hand];
    const capacity = view.handCounts.map((n, s) => (s === view.seat ? 0 : n));
    // Spades first: exactly as many as each bid says.
    const spades = shuffle(unknownSpades, rng);
    let k = 0;
    for (let s = 0; s < 4; s++) {
      for (let n = 0; n < spadesLeft[s] && k < spades.length; n++) {
        hands[s].push(spades[k++]);
        capacity[s]--;
      }
    }
    // Any spades the counts could not place (only if the view were inconsistent) go anywhere.
    const rest = [...spades.slice(k), ...unknownSide];
    const ignoreVoids = attempt >= 25;
    const order = rest
      .map((card) => ({ card, key: rng(), eligible: [0, 1, 2, 3].filter((s) => s !== view.seat && (ignoreVoids || !voids[s][suitOf(card)])).length }))
      .sort((a, b) => a.eligible - b.eligible || a.key - b.key);
    let ok = true;
    for (const { card } of order) {
      const options: number[] = [];
      for (let s = 0; s < 4; s++) {
        if (s !== view.seat && capacity[s] > 0 && (ignoreVoids || !voids[s][suitOf(card)])) {
          for (let n = 0; n < capacity[s]; n++) options.push(s);
        }
      }
      if (!options.length) {
        ok = false;
        break;
      }
      const s = options[Math.floor(rng() * options.length)];
      hands[s].push(card);
      capacity[s]--;
    }
    if (ok) return hands.map((h) => h.sort((a, b) => a - b));
  }
  throw new Error("Could not sample a deal.");
}

function spadesPlayedBy(view: PlayerView, seat: number): number {
  let n = 0;
  for (const t of view.tricks) for (const p of t.plays) if (p.seat === seat && suitOf(p.card) === SPADES) n++;
  for (const p of view.trick) if (p.seat === seat && suitOf(p.card) === SPADES) n++;
  return n;
}

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

interface SimState {
  hands: Card[][];
  trick: Play[];
  tricksDone: number;
  spadesBroken: boolean;
  played: boolean[];
  won: number[];
  voids: boolean[][];
  turn: Seat;
}

function simPlay(sim: SimState, card: Card) {
  const seat = sim.turn;
  const hand = sim.hands[seat];
  hand.splice(hand.indexOf(card), 1);
  if (sim.trick.length && suitOf(card) !== suitOf(sim.trick[0].card)) sim.voids[seat][suitOf(sim.trick[0].card)] = true;
  sim.trick.push({ seat, card });
  sim.played[card] = true;
  if (suitOf(card) === SPADES) sim.spadesBroken = true;
  if (sim.trick.length < 4) {
    sim.turn = ((seat + 1) % 4) as Seat;
    return;
  }
  const led = suitOf(sim.trick[0].card);
  let best = sim.trick[0];
  for (const p of sim.trick) if (beats(p.card, best.card, led)) best = p;
  sim.won[best.seat]++;
  sim.trick = [];
  sim.tricksDone++;
  sim.turn = best.seat;
}

function simContext(sim: SimState, bids: number[]): PlayContext {
  const seat = sim.turn;
  const hand = sim.hands[seat];
  return {
    seat,
    hand,
    legal: legalFromHand(hand, sim.trick.length ? suitOf(sim.trick[0].card) : null, sim.spadesBroken),
    trick: sim.trick,
    played: sim.played,
    bids,
    won: sim.won,
    tricksLeft: 13 - sim.tricksDone,
    voids: sim.voids
  };
}

function cloneSim(sim: SimState): SimState {
  return {
    hands: sim.hands.map((h) => [...h]),
    trick: [...sim.trick],
    tricksDone: sim.tricksDone,
    spadesBroken: sim.spadesBroken,
    played: [...sim.played],
    won: [...sim.won],
    voids: sim.voids.map((v) => [...v]),
    turn: sim.turn
  };
}

/** Hand score difference (my team minus theirs), counting bags and the bag penalty exactly. */
function simUtility(view: PlayerView, won: number[], bids: number[]): number {
  const team = teamOf(view.seat);
  const mine = scoreTeam(team, bids, view.blind, won, view.bags[team]).result.points;
  const theirs = scoreTeam(otherTeam(team), bids, view.blind, won, view.bags[otherTeam(team)]).result.points;
  return mine - theirs;
}

export function monteCarloPlay(view: PlayerView, rng: Rng, samples: number): Card {
  const legal = view.legal;
  if (legal.length === 1) return legal[0];
  const ctx = contextFromView(view);
  const bids = ctx.bids as number[];
  const played = new Set<Card>();
  for (let c = 0; c < 52; c++) if (ctx.played[c]) played.add(c);
  const voids = ctx.voids as boolean[][];
  const totals = new Map<Card, number>();
  for (const c of legal) totals.set(c, 0);

  for (let i = 0; i < samples; i++) {
    const hands = sampleDeal(view, rng, voids, played);
    const base: SimState = {
      hands,
      trick: [...view.trick],
      tricksDone: view.tricks.length,
      spadesBroken: view.spadesBroken,
      played: [...(ctx.played as boolean[])],
      won: [...view.won],
      voids: voids.map((v) => [...v]),
      turn: view.turn
    };
    for (const card of legal) {
      const sim = cloneSim(base);
      simPlay(sim, card);
      while (sim.tricksDone < 13) simPlay(sim, heuristicPlay(simContext(sim, bids)));
      totals.set(card, totals.get(card)! + simUtility(view, sim.won, bids));
    }
  }

  // Ties go to the heuristic's choice, so equal-valued lines are played the natural way.
  const preferred = heuristicPlay(ctx);
  let best = preferred;
  let bestValue = totals.get(preferred)!;
  for (const card of legal) {
    const v = totals.get(card)!;
    if (v > bestValue + 1e-9) {
      bestValue = v;
      best = card;
    }
  }
  return best;
}

// ---------------------------------------------------------------- driver

/** Perform whatever action `seat` owes in `state`. Bids are forced at the deal, so only plays remain. */
export function botAct(state: GameState, seat: Seat, difficulty: Difficulty, options: BotOptions = {}): GameState {
  if (state.phase === "playing" && state.turn === seat) return playCard(state, seat, botPlay(viewFor(state, seat), difficulty, options));
  return state;
}
