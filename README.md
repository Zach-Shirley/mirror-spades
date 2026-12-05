# Mirror Spades

![A Mirror Spades hand: the deal sets your bid, then a few tricks against Normal bots](docs/screenshots/hero.gif)

Partnership Spades with one twist: nobody chooses a bid. Every player bids exactly the number of spades in their hand, so the contracts are set the moment the cards are dealt, and a player with no spades is on nil. You and a partner play against two bots at Easy, Normal or Hard. It installs as an app and plays offline.

**Status: complete, deployed and playable.** Scripted browser runs and an exploratory AI tester have played it through. It has not been tried on a physical phone.

**Play it:** https://zach-shirley.github.io/mirror-spades/ (also https://mirror-spades.vercel.app)

| The deal sets the bids | A trick | Hand summary |
|---|---|---|
| ![Each plate shows the forced bid; the table announces yours](docs/screenshots/desktop-deal.webp) | ![A trick in progress with legal cards lifted](docs/screenshots/desktop-trick.webp) | ![Each team's hand scored line by line](docs/screenshots/desktop-summary.webp) |

<img src="docs/screenshots/phone-deal.webp" alt="Phone layout at the start of a hand, announcing your bid" width="270"> <img src="docs/screenshots/phone-trick.webp" alt="Phone layout during a trick" width="270">

The screenshots come from `node scripts/screenshots.mjs <url>`, and the GIF from `node scripts/hero-gif.mjs <url>`.

## How to play

**Quick start:**

1. Press **New game**. You and the player across from you (your partner) play against the other two.
2. Look at your bid: it is the number of spades you were dealt, and the table tells you. Your bid plus your partner's is your team's contract. With no spades you are on **nil** and must take no tricks.
3. **Play** a card each trick. Follow the suit that was led if you can. Spades beat every other suit, but you can't lead them until one has been played.
4. Make your contract for 10 points a trick bid. Every extra trick is a **bag**, worth 1 point, and every 10 bags cost 100 points. Fall short and you lose 10 points a trick bid. First team to 500 wins.

On a phone, tap a card to lift it and tap it again to play it. You can also slide a finger along your hand to pick a card and flick it up to play.

### Full rules

Standard partnership Spades, with mirror bidding:

- **Teams:** four players in two partnerships. You sit across from your partner, and your team's tricks and score are shared.
- **Mirror bidding:** each player's bid is the number of spades in their hand. Nobody chooses. The four bids always add up to 13, so between the two teams every trick is spoken for, and every bid tells the table exactly how many trumps that player holds.
- **Nil:** a player dealt no spades bids nil: +100 if they take no tricks, −100 if they take any. A nil bidder's tricks never count toward the partner's contract; they count as bags. There is no blind nil, because you have to look at your cards to count your spades.
- **Play:** the player left of the dealer leads. Follow the suit led if you can, otherwise play anything. Spades are trumps: the highest spade wins the trick; with no spade played, the highest card of the suit led wins.
- **Breaking spades:** nobody may lead a spade until a spade has been played on another suit, unless they hold nothing but spades.
- **Contract:** make it and score 10 per trick bid, plus 1 per extra trick (a **bag**). Fall short (be *set*) and lose 10 per trick bid.
- **Bags:** every time a team's running bag count reaches 10, it loses 100 points and the count drops by 10.
- **End:** the first team to 500 (or 200 or 300, chosen on the home screen) wins. If both teams pass the target in the same hand, the higher score wins, and a tie plays another hand. With the mercy rule on (the default), a team that falls to −200 loses.

The strategy is different from ordinary Spades. Bids are no longer a guess, so a hand is decided by side-suit winners and trumping. A long spade suit is a big contract that you must make with those spades, and aces and kings in the side suits are where bags and sets come from.

Tap a dimmed card to see why it can't be played. With a mouse, one click plays a card; on a touch screen the first tap selects it. Your hand is sorted so the suits alternate colour, with spades on the right. Short call-outs mark the big moments, each with its own sound: your bid at the deal, spades breaking, a bid made, a team set, a nil broken. A winning team gets falling suit confetti.

**First game:** three short tips appear when they help: how the forced bids work, your first card and your first finished hand. Skip them, or bring them back from the menu. The in-game **Menu** has the full rules, the bot level for this game (change it any time; the bots switch from their next move) and a volume slider. **Scores** opens a chart of the running totals for two teams, with the target line, above the hand-by-hand table. Every sound goes through one volume control and a gentle compressor, so stacked sounds never clip; card sounds vary a little each time and come from the side of the table the card was played from.

**Your record:** every finished solo game goes into a record kept on this device. Open it with **Your record** on the home screen. It shows games, wins and win rate at each bot level, your current and best win streak, best final score, best single hand, your team's contracts made, nils. The game-over screen shows your record at that bot level and flags a new best score, best hand or win streak. You can reset the record from the same screen.

## Bots

- **Easy** takes a trick whenever it can, pays no attention to its partner, and plays a random legal card one time in four.
- **Normal** decides each trick whether the team still needs tricks or should duck to avoid bags. Once its bid is made it only keeps fighting to set the opponents when they need nearly every trick left. It does not overtake a partner whose card will hold, wins cheaply as last to play, and trumps in with its lowest winning spade. As a nil bidder it sheds its highest card that still loses. With a nil partner it cashes winners and plays high in front of them. Against a nil opponent it leads low and lets them win tricks.
- **Hard** chooses every card by simulation, and Mirror Spades hands it extra information: every bid is a spade count. For each decision it deals the unseen cards 128 times. Each seat gets exactly the spades its bid says it still holds, and side cards respect the suits each player has shown out of. It plays each legal card out to the end of the hand with the Normal policy for all four seats. Then it picks the card with the best average result, scored exactly: contract, nils, bags and the bag penalty, for its team against the other.

### Simulation

`npm run sim -- <games> <samples>` plays full games (to 500) of one team of bots against another. The teams swap seats every game, so the first lead favours nobody. Measured on 2026-12-04:

| Match | Games | Win rate | Points per hand | Contracts made | Bags per hand |
|---|---|---|---|---|---|
| Normal vs Easy | 200 | Normal **97%** | 32.7 vs −14.1 | 78% vs 43% | 0.91 vs 0.35 |
| Hard (128 samples) vs Normal | 30 | Hard **93%** | 29.9 vs −7.4 | 76% vs 46% | 0.89 vs 0.36 |

Contracts are made far less often than in ordinary Spades, because nobody gets to shade a bid down.

## How it works

| Part | Where | Notes |
|---|---|---|
| Rules engine | `src/engine/` | Pure functions over immutable state: deal (seeded PRNG), forced mirror bids (`mirrorBid`), legal plays, tricks, scoring (`scoreTeam`), bags, game end. `viewFor` builds what one seat may see. |
| Bots | `src/bots/` | `heuristic.ts` is the Normal play policy (and the rollout policy). `bots.ts` holds Easy and Hard's Monte Carlo search with spade-count-exact sampling. `simulate.ts` runs team-against-team matches. |
| Client | `src/App.tsx`, `src/ui/` | React + Vite. Card faces, suit shapes and card backs are SVG drawn for the project; sounds are synthesised with the Web Audio API. |
| PWA | `vite.config.ts`, `public/manifest.webmanifest` | The build writes `sw.js`, which precaches every file so the game plays offline. Cache names carry the scope. |

### Base path (Foundry Arcade)

The same build works at a domain root and under a sub-path. Routing, the manifest, the icons and the service worker are all relative to the base:

```powershell
npx vite build --base=/play/mirror-spades/
$env:BASE_PATH="/play/mirror-spades/"; npm run build
```

Under Git Bash, prefix the command with `MSYS_NO_PATHCONV=1`.

### Hosting

GitHub Pages, built and deployed by `.github/workflows/pages.yml` on every push to `main` with base path `/mirror-spades/`. The repo is also connected to Vercel (`mirror-spades.vercel.app`, built at the domain root). There is no server: everything runs in the browser.

## Run locally

```bash
npm install
npm run dev               # http://127.0.0.1:4296
npm test                  # unit, invariant and bot tests
npm run build             # type-check and build (with the service worker)
npm run sim -- 40 32      # bot simulation (games, samples per Hard move)
```

## Verification

Automated (`npm test`, 34 tests, Vitest):

- **Engine:** the deal; every bid equals that seat's spade count and the four bids total 13; a spadeless hand bids nil; any other bid is refused; blind nil is impossible; the lead and the dealer rotate. Spades can't be led before they break, except from an all-spade hand. Follow suit; trick winners with and without trumps. Scoring: an exact contract, overtricks, a set, the 10-bag penalty (including landing exactly on 10, and two penalties in one hand), nil made and broken, double nil. Plus a full hand's bookkeeping, game end, a tie past the target playing on, and the mercy rule.
- **Random-play invariants:** 100 random games across five rule sets, checking card conservation, the mirror bids at the start of every hand, follow suit, spades never led early, 13 tricks per hand, bags always 0–9, every hand's score recomputed independently, that no view shows another seat's cards, and a winner with the higher score at the end.
- **Bots:** every difficulty plays complete legal games. They duck as a nil bidder, cover a nil partner, don't overtake a winning partner, win cheaply as last to play, and stop chasing a set the opponents will make anyway. Hard's sampled deals respect voids and give every seat exactly the spades its bid says it still holds. Normal beats Easy.

Browser checks:

- `node scripts/e2e.mjs solo <url> desktop|phone [difficulty]` plays a full game to the end by clicking like a player and fails on any console error. At phone size it plays with touch, including one card flicked up with real touch events.
- An exploratory AI tester (Claude Haiku) played the live site at desktop and phone size on 2026-12-04. It checked that every forced bid matched the spade count, hand-checked each hand's scoring and the illegal-play hints, and played a full hand by touch. It found no bugs and no console errors. It did not reach a nil hand or the 10-bag penalty; unit tests cover those.

Never tested: a physical phone or tablet, Safari or Firefox, and how the sounds actually sound on different devices.

## Known limitations

- Bots only: there is no online play.
- Hard runs on the main thread. It takes tens of milliseconds per card on a laptop; a slow phone may pause briefly.
- At phone width all 13 cards fit in one row, so each card shows only a narrow strip until the hand thins out. Tap-to-select and sliding along the hand make the strips easy to pick.

## Story

Mirror Spades is a long-standing house variant of Spades. This version is a copy of Zach's [Spades](https://github.com/Zach-Shirley/spades), with the bidding replaced by the mirror rule and online play removed. The Hard bot was changed to use what mirror bids reveal: with every spade count known, its imagined deals put every trump in the right hand. It was built in one session as part of Foundry's batch of card and board games for the Foundry Arcade.

## AI assistance and Zach's role

This was built by Claude Code (Anthropic's Claude Opus 5.5) working in Zach's environment: the rule change, the bots, the client changes, the tests, the simulation, browser testing and deployment, starting from the Spades project that the same tools built earlier. Zach chose to make Mirror Spades, set the scope (bots only, offline install, hosting in the Foundry Arcade) and decided how it is published. As of publication Zach has not yet play-tested this version; problems found in that play-test will be fixed in later commits.

## Attribution

- Spades and its mirror variant are traditional card games; their rules are not owned by anyone.
- Fonts: [Fraunces](https://github.com/undercasetype/Fraunces) and [Inter](https://github.com/rsms/inter), both under the SIL Open Font License 1.1, bundled through the Fontsource packages.
- Libraries: React, Vite, TypeScript, Vitest, Playwright and tsx, each under its own license (MIT or Apache-2.0).
- The card faces, suit shapes, card backs, court emblems, icons and all sounds were made for this project and its Spades and Hearts predecessors. No third-party art or audio is used.

## License

No license has been chosen yet. All rights reserved; source is public to read.
