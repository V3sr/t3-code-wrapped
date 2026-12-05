# Design System, Spotify Story Architecture & X Virality Spec

## 1. Spotify-Style 12-Chapter Interactive Story (Default View)
- **Interaction Mechanics**:
  - **12 auto-filling top progress pips** (`6.5s–7.6s` per chapter via `requestAnimationFrame`)
  - **Tap Left 28% / Right 72%** navigation, **Touch Swipe**, and **Keyboard (`←`/`→`/`Enter`, `Space` play/pause, `M` sound)**
  - **Hold-to-Pause** (`pointerdown > 180ms`): freezes progress bar + ambient canvas + ducks audio + fades chrome out cleanly for screenshots
  - **Instant Frame-0 Paint + Choreographed Transitions**: initial mount paints immediately at full opacity; navigating between chapters fires snappy 3-beat directional entrances + odometer number roll-ups
- **12 Distinct Visual Worlds** (each backed by a dedicated 60fps HTML5 `<canvas>` ambient engine):
  1. `01 · Opening` — Obsidian Rose aurora + `Begin Story (with Sound)` CTA
  2. `02 · Monthly Surge` — Electric Indigo rising monthly token bar chart
  3. `03 · Token Furnace` — Molten Ember drifting sparks + odometer count-up & novel scale metaphor
  4. `04 · Busiest Day` — Acid Crimson shockwave pulse rings + 24-hour peak climax
  5. `05 · #1 Model Crush` — Emerald spotlight spinning vinyl disc (Spotify Top Artist reveal)
  6. `06 · Top 5 Tracklist` — Warm Archival Paper Zine light-mode pattern interrupt (numbered cassette tracklist)
  7. `07 · Multi-Model Arena` — Prismatic 4-lab split across Claude, Codex, Gemini & Grok
  8. `08 · Agent Army` — Deep Ultraviolet live particle constellation network representing deployed subagents
  9. `09 · Golden Hour` — Twilight Amber 24-hour glowing radial clock SVG + longest continuous streak
  10. `10 · Signature Words` — Electric Acid Lime coding-word spotlight + YOLO & politeness DNA
  11. `11 · Coding Aura` — Mouse-reactive 3D-tilt holographic foil Archetype card + live Roast shuffler
  12. `12 · Finale` — Celebratory launchpad into the 16:9 X Card, 9:16 Receipt, 10s X Reel, or Replay
- **Procedural Web Audio API Soundtrack**:
  - Zero external audio files — D-major / B-minor pentatonic triangle/sine synth through a warm lowpass filter whose brightness, sub-bass, kick pulse, and bell arpeggio dynamically build across the 12-chapter arc.

## 2. X Share Card (`2400×1350` · `16:9`) & Agent Receipt (`1080×1920` · `9:16`)
- **4 Curated Themes**: `obsidian-rose`, `solar-eclipse`, `editorial-zine`, and `chromatic-glass`.
- **Viral Growth Loop**: Shuffleable data-backed roasts, inline `@handle` chip, privacy-safe redaction by default, and monospace `npx skills add V3sr/t3-code-wrapped` badge.
- **10-Second 60fps Animated X Reel (`1280×720` WebM)**: Pure client-side Canvas2D + `MediaRecorder` (`canvas.captureStream(60)`).
