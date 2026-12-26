# INVENTORY.md - Buch der Begierde Project Inventory

## Project Goal
Complete, full rebuild (0 to 100) of the "Buch der Begierde" web application. The result must be a clean, secure, database-driven, and modular web application, including all 7 user pages and their components. The rebuild must strictly adhere to the **Grünflächen-Grundsatz** (no legacy code/logic preservation) and the **Ehrlichkeitsklausel** (no simulated/faked results).

## Core Components & Requirements
*   **User Flow:** 7 defined pages (Siegel $\to$ Intro $\to$ Access Code $\to$ Mood Selection $\to$ Story Reader $\to$ Farewell $\to$ Submission).
*   **Data Persistence:** Permanent progress saving, strictly separated from user sessions.
*   **Security:** High-level security mandate (e.g., HttpOnly cookies, restricted access, strong token management).
*   **Story Mechanics:** Deterministic variant assignment (exactly 6 mood concepts required), rate limiting for access codes, 3-story unlock/reward system.
*   **Submission:** Protected editorial review, time-stamped consent logging, idempotent reward system.
*   **Literary Data:** Literary source material must be stored as raw material and remain unchanged.

## Database Models (The 19 Logical Models)
The system requires 19 core models to enforce data integrity and function logic:
1.  `readers` (Reader Identity)
2.  `sessions` (Transient Session Data)
3.  `stories` (Story Metadata)
4.  `story_variants` (Specific Narrative Versions)
5.  `story_sections` (Raw Literary Content Source)
6.  `access_codes` (Code Generation)
7.  `code_redemptions` (Successful Redemption Logging)
8.  `code_attempts` (Failed Redemption/Rate Limiting)
9.  `reader_story_access` (User's Stories/Permissions)
10. `mood_words` (Vocabulary List)
11. `selection_rules` (Mood Selection Logic: `exact_set`, `contains_all`, `priority`)
12. `mood_selections` (User's Chosen Moods for a Story)
13. `reading_progress` (Reader's current position in a Story)
14. `audio_variants` (Audio/MP3 link per Variant)
15. `submissions` (User-Submitted Stories & Consent)
16. `unlocks` (System-triggered access grants/rewards)
17. `editorial_reviews` (Administrative review queue)
18. `technical_events` (System logging for Auditing)
19. `recovery_tokens` (Secure Access Recovery)

## Key Functional Processes to Implement
*   **Access Code Redemption:** Atomic transaction, rate-limited (5 attempts/session), checks validity, limits, and logs securely.
*   **Mood Selection:** Must enforce an exact set of 6 terms based on `selection_rules`, sorted by priority.
*   **Session Management:** Sliding expiration (30 days inactivity), absolute maximum lifespan (90 days), secure, hashed tokens.
*   **Progress Tracking:** `reading_progress` must be decoupled from the active `sessions` record.

## Dependencies
*   **Next Steps:** Finalize the architectural decision on the Authentication/Session layer in `ARCHITECTURE.md`.

## Component Classification (Phase 1 → ongoing, updated 2026-12-25)

| Component | Classification | Note |
|---|---|---|
| `INVENTORY.md` | Behalten | Living document, extended by status section |
| `ARCHITECTURE.md` | Anpassen | Binding decision Option A (Supabase Auth) recorded 2026-12-25 |
| `PROGRESS.md` | Neu entwickeln | Phase tracking per Master Prompt Kap. 23 |
| `BLOCKED_ITEMS.md` | Neu entwickeln | Missing credentials/content per Kap. 0.3 |
| `migrations/001_initial_schema.sql` | Ersetzen | Not executable as-is (FK ordering: sessions→story_variants→audio_variants circular); access_codes stored plaintext codes; reading_progress lacked revision. DB-Agent restructures into ordered migration set. |
| `stories/Storynew.txt` | Behalten (unverändert) | Original; must stay unchanged per Master Prompt 10.1. Story-Agent secures hash + backup. |
| `stories/Story 1 - 1..5.txt` | Anpassen | All five are byte-identical copies of Storynew.txt (verified via MD5). They represent ONE source text, not five variants. Missing variants must be documented, never auto-generated (10.3). |
| Legacy story engine / weighting / QR functions | Entfernen (N/A) | Repository is a clean rebuild; no legacy code exists in the working tree. Finding documented in PROGRESS.md Phase 3. |
| Frontend (7 pages) | Neu entwickeln | Entwicklungs-Agent builds static ES6-module skeleton (Phases 6–12). |
| Intro video, MP3 audio | Fehlend | Documented in BLOCKED_ITEMS.md (B-003, B-004); substitutes used per 5.2, audio out of scope per Kap. 13. |

## Open Blockers
See `BLOCKED_ITEMS.md`. Most significant: no Supabase credentials (B-001) → local mode with PGlite until provided; only one real story source text exists (B-002).
