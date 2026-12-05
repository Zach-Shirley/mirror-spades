import { useEffect, useMemo, useState } from "react";
import type { Difficulty } from "./bots/bots";
import { DEFAULT_RULES, TARGET_OPTIONS, normalizeRules, type HouseRules, type Seat } from "./engine/game";
import { CardDefs, PlayingCard, SuitIcon } from "./ui/Card";
import type { TableModel } from "./ui/model";
import { Dialog } from "./ui/panels";
import { RecordDialog, useRecord } from "./ui/stats";
import { load, save } from "./ui/storage";
import { Table } from "./ui/Table";
import { resetTips } from "./ui/coach";
import { getVolume, isMuted, onSoundChange, setMuted, setVolume, sfx } from "./ui/sound";
import { clearSoloGame, savedSoloGame, useLocalGame, type SoloSettings } from "./ui/useLocalGame";

type Screen = { name: "home" } | { name: "solo"; resume: boolean };

const SETTINGS_KEY = "mirror-spades.settings";
const SOLO_FLAG = "mirror-spades.inSolo";
const DEFAULT_SETTINGS: SoloSettings = { difficulty: "normal", rules: DEFAULT_RULES, playerName: "", pace: 1 };

function loadSettings(): SoloSettings {
  const s = load<Partial<SoloSettings>>(SETTINGS_KEY, {});
  return {
    difficulty: s.difficulty === "easy" || s.difficulty === "hard" ? s.difficulty : "normal",
    rules: normalizeRules(s.rules),
    playerName: typeof s.playerName === "string" ? s.playerName.slice(0, 16) : "",
    pace: s.pace === 0.5 ? 0.5 : 1
  };
}

function initialScreen(): Screen {
  // A refresh during a solo game goes straight back to the table.
  if (sessionStorage.getItem(SOLO_FLAG) === "1" && savedSoloGame()) return { name: "solo", resume: true };
  return { name: "home" };
}

export default function App() {
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const [settings, setSettings] = useState<SoloSettings>(loadSettings);
  const [showRules, setShowRules] = useState(false);
  useEffect(() => save(SETTINGS_KEY, settings), [settings]);
  useEffect(() => {
    try {
      sessionStorage.setItem(SOLO_FLAG, screen.name === "solo" ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  }, [screen.name]);

  const goHome = () => {
    window.history.replaceState(null, "", window.location.pathname);
    setScreen({ name: "home" });
  };

  return (
    <>
      <CardDefs />
      {screen.name === "home" && (
        <Home
          settings={settings}
          setSettings={setSettings}
          onSolo={(resume) => setScreen({ name: "solo", resume })}
          onRules={() => setShowRules(true)}
        />
      )}
      {screen.name === "solo" && <SoloGame settings={settings} resume={screen.resume} onExit={goHome} />}
      {showRules && <RulesDialog onClose={() => setShowRules(false)} />}
    </>
  );
}

// ------------------------------------------------------------------ home

function Home(props: { settings: SoloSettings; setSettings: (s: SoloSettings) => void; onSolo: (resume: boolean) => void; onRules: () => void }) {
  const { settings, setSettings } = props;
  const saved = useMemo(() => savedSoloGame(), []);
  const record = useRecord();
  const [showRecord, setShowRecord] = useState(false);
  return (
    <div className="home">
      <div className="home-hero">
        <div className="hero-fan" aria-hidden="true">
          {[12, 25, 38, 51].map((c, i) => (
            <PlayingCard key={c} card={c} className="hero-card" style={{ "--i": i } as React.CSSProperties} />
          ))}
        </div>
        <h1>
          Mirror Spades<span className="title-mark"><SuitIcon suit={3} size={30} /></span>
        </h1>
        <p className="tagline">Partnership Spades where your bid is your spade count. No guessing: just make it, and watch your bags.</p>
      </div>

      <div className="home-panels two">
        <section className="panel">
          <h2>Play the bots</h2>
          {saved && (
            <button className="primary-btn wide" onClick={() => props.onSolo(true)}>
              Resume game <small>hand {saved.state.handNumber + 1} · {saved.difficulty}</small>
            </button>
          )}
          <DifficultyPicker value={settings.difficulty} onChange={(difficulty) => setSettings({ ...settings, difficulty })} />
          <label className="field">
            <span>Your name</span>
            <input value={settings.playerName} maxLength={16} placeholder="You" onChange={(e) => setSettings({ ...settings, playerName: e.target.value })} />
          </label>
          <label className="toggle">
            <input type="checkbox" checked={settings.pace === 0.5} onChange={(e) => setSettings({ ...settings, pace: e.target.checked ? 0.5 : 1 })} />
            <span>Fast bots</span>
          </label>
          <button
            className={saved ? "secondary-btn wide" : "primary-btn wide"}
            onClick={() => {
              clearSoloGame();
              props.onSolo(false);
            }}
          >
            New game
          </button>
          <button className="link-btn record-link" onClick={() => setShowRecord(true)}>
            Your record{record.games > 0 ? ` · ${record.wins} win${record.wins === 1 ? "" : "s"} in ${record.games}` : ""}
          </button>
        </section>

        <section className="panel">
          <h2>House rules</h2>
          <RulesEditor rules={settings.rules} onChange={(rules) => setSettings({ ...settings, rules })} />
          <button className="link-btn" onClick={props.onRules}>How to play</button>
        </section>
      </div>
      {showRecord && <RecordDialog onClose={() => setShowRecord(false)} />}
      <footer className="home-foot">
        <span>All rights reserved; source is public to read.</span>
        <a href="https://github.com/Zach-Shirley/mirror-spades" target="_blank" rel="noreferrer">GitHub</a>
      </footer>
    </div>
  );
}

const DIFFICULTY_INFO: Record<Difficulty, string> = {
  easy: "Takes tricks when it can and ignores its partner.",
  normal: "Plays to its contract, covers a nil partner and dodges bags.",
  hard: "Knows every player's spade count from the bids, and plays out dozens of possible deals before every card."
};

function DifficultyPicker({ value, onChange, label = "Bot difficulty" }: { value: Difficulty; onChange: (d: Difficulty) => void; label?: string }) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="segmented" role="radiogroup" aria-label="Bot difficulty">
        {(["easy", "normal", "hard"] as const).map((d) => (
          <button key={d} role="radio" aria-checked={value === d} className={value === d ? "is-on" : ""} onClick={() => onChange(d)}>
            {d[0].toUpperCase() + d.slice(1)}
          </button>
        ))}
      </div>
      <small className="muted">{DIFFICULTY_INFO[value]}</small>
    </div>
  );
}

function RulesEditor({ rules, onChange, disabled }: { rules: HouseRules; onChange: (r: HouseRules) => void; disabled?: boolean }) {
  return (
    <div className="rules-editor">
      <div className="field">
        <span>Game ends at</span>
        <div className="segmented" role="radiogroup" aria-label="Target score">
          {TARGET_OPTIONS.map((t) => (
            <button key={t} role="radio" aria-checked={rules.targetScore === t} className={rules.targetScore === t ? "is-on" : ""} disabled={disabled} onClick={() => onChange({ ...rules, targetScore: t })}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <label className="toggle">
        <input type="checkbox" checked={rules.mercy} disabled={disabled} onChange={(e) => onChange({ ...rules, mercy: e.target.checked })} />
        <span>A team at −200 loses</span>
      </label>
      <p className="muted small rules-note">
        Nil is automatic: a hand with no spades bids nil (±100). There is no blind nil, because your bid is your spade count and you have to look to count them.
      </p>
    </div>
  );
}

function RulesDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="How to play" onClose={onClose} wide>
      <div className="rules-text">
        <p><strong>Teams:</strong> four players in two partnerships. You sit across from your partner. Your team's tricks and points are shared.</p>
        <p><strong>Mirror bidding:</strong> nobody chooses a bid. Each player bids exactly the number of spades in their hand, so the bids are set the moment the cards are dealt. A player with no spades bids <em>nil</em>. A team's two bids add up to its contract.</p>
        <p><strong>Play:</strong> the player left of the dealer leads. Follow the led suit if you can; otherwise play anything. Spades are trumps: the highest spade wins, else the highest card of the suit led.</p>
        <p><strong>Breaking spades:</strong> you can't lead a spade until one has been played on another suit, unless you hold nothing but spades.</p>
        <p><strong>Scoring:</strong> make your contract and score 10 per trick bid, plus 1 per extra trick (a <em>bag</em>). Fall short and lose 10 per trick bid.</p>
        <p><strong>Bags:</strong> every time a team collects 10 bags it loses 100 points. Overbidding sets you; underbidding piles up bags.</p>
        <p><strong>Nil:</strong> with no spades you must take no tricks at all: +100 if you manage it, −100 if you take even one. A nil bidder's tricks never count toward the partner's contract; they count as bags. Your partner can cover you by winning tricks you might take.</p>
        <p><strong>No nil choice, no blind nil:</strong> nobody chooses to bid nil here; it happens on its own when a hand has no spades, roughly one hand in twenty for some player at the table. Blind nil doesn't exist in Mirror Spades: your bid is your spade count, so you always have to look.</p>
        <p><strong>Winning:</strong> the first team to 500 (or the target you pick) wins; if both pass it, the higher score wins, and a tie plays on. With the mercy rule, a team at −200 loses.</p>
        <p><strong>Tips:</strong> every bid tells you how many spades that player holds, so you always know where the trumps are. Tap a dimmed card to see why it can't be played.</p>
      </div>
    </Dialog>
  );
}

// ------------------------------------------------------------------ solo

function SoloGame({ settings, resume, onExit }: { settings: SoloSettings; resume: boolean; onExit: () => void }) {
  const model = useLocalGame(settings, resume, onExit);
  const [menu, setMenu] = useState(false);
  const [rules, setRules] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [tipsReset, setTipsReset] = useState(false);
  const r = model.view.rules;
  const rulesText = [
    `game to ${r.targetScore}`,
    "nil automatic with no spades",
    r.mercy ? "−200 loses" : null
  ].filter(Boolean).join(" · ");
  const closeMenu = () => {
    setMenu(false);
    setConfirmRestart(false);
    setTipsReset(false);
  };
  return (
    <>
      <Table
        model={model}
        onMenu={() => {
          setTipsReset(false);
          setMenu(true);
        }}
      />
      {menu && (
        <Dialog title="Menu" onClose={closeMenu}>
          <p className="muted">
            Rules: {rulesText}{settings.pace < 1 ? " · fast bots" : ""}. Your game is saved in this browser.
          </p>
          {model.setDifficulty && <DifficultyPicker value={model.difficulty} onChange={model.setDifficulty} label="Bot level for this game" />}
          <VolumeControl />
          <div className="dialog-actions column">
            <button className="secondary-btn" onClick={closeMenu}>Keep playing</button>
            <button className="secondary-btn" onClick={() => { setRules(true); setMenu(false); }}>How to play</button>
            <button className="secondary-btn" disabled={tipsReset} onClick={() => { resetTips(); setTipsReset(true); }}>
              {tipsReset ? "Tips will show again" : "Show the beginner tips again"}
            </button>
            {confirmRestart ? (
              <button
                className="secondary-btn danger"
                onClick={() => {
                  model.newGame();
                  closeMenu();
                }}
              >
                Yes, throw this game away and restart
              </button>
            ) : (
              <button className="secondary-btn" onClick={() => setConfirmRestart(true)}>
                Restart (same rules)
              </button>
            )}
            <button className="primary-btn" onClick={onExit}>Main menu</button>
          </div>
        </Dialog>
      )}
      {rules && <RulesDialog onClose={() => setRules(false)} />}
    </>
  );
}

function VolumeControl() {
  const [vol, setVol] = useState(() => (isMuted() ? 0 : getVolume()));
  // Follow changes made elsewhere (the top-bar speaker button).
  useEffect(() => onSoundChange(() => setVol(isMuted() ? 0 : getVolume())), []);
  return (
    <div className="field menu-section">
      <span>Sound volume</span>
      <div className="volume-row">
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(vol * 100)}
          aria-label="Sound volume"
          onChange={(e) => {
            const v = Number(e.target.value) / 100;
            setVol(v);
            setVolume(v);
            if (v === 0) setMuted(true);
          }}
          onPointerUp={() => sfx.preview()}
          onKeyUp={() => sfx.preview()}
        />
        <output>{vol === 0 ? "Off" : `${Math.round(vol * 100)}%`}</output>
      </div>
    </div>
  );
}
