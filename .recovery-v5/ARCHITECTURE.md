# ARCHITECTURE.md - Buch der Begierde Project Architecture

## 0. Binding Principles (Master Prompt V5.7)
This document establishes the **binding and final** architecture decisions for the application. All subsequent development, data modeling, and security implementations must adhere to the decisions documented here.

**Core Philosophy:** Static Frontend + Centralized, Secured Backend API Layer.
**Key Constraint:** Security must be paramount. Privileged keys (`service_role`) are strictly forbidden in the Frontend.

## 1. Authentication and Session Management (Section 2.1)
The application requires a binding decision on its identity and session management strategy. Only one option is permitted.

### ➡️ Option A: Supabase Auth (Recommended for faster initial security setup)
*   **Mechanism:** Utilize Supabase's built-in authentication flow.
*   **Identity Check:** Server-side identity verification relying on Supabase JWTs.
*   **Authorization:** Controlled entirely by Row-Level Security (RLS) policies within PostgreSQL.
*   **Token Lifecycle:** Token validation, revocation, and lifetime management must be strictly controlled and reflected in the data models (`sessions`, `readers`). Token rotation and limiting must align with security requirements.
*   **Pros:** Faster secure setup; leverages robust cloud infrastructure.
*   **Cons:** Dependency on Supabase ecosystem; requires deep RLS expertise.

### ➡️ Option B: Custom Server-Side Session Management
*   **Mechanism:** Implement a dedicated, secured HTTP/API layer (potentially Edge Functions/RPCs) with custom cookie handling.
*   **Identity Check:** Server reads and validates a secure session ID stored in a `HttpOnly` cookie.
*   **Session Flow:** Custom logic for session creation, renewal, and revocation, managed via the `sessions` model.
*   **Cookie Security:** Cookies must enforce `HttpOnly`, `SameSite=Lax`, and `Secure` (under HTTPS). Server must validate Origin for all write endpoints.
*   **Pros:** Full control over implementation details and dependency stack.
*   **Cons:** Significantly more complex to build and test securely from scratch; requires robust custom anti-CSRF and rate-limiting logic.

## 2. Data Flow and Integrity
*   **Frontend Responsibility:** Purely presentation, input, navigation, user feedback.
*   **Backend Responsibility:** All security-critical functions (Session, Authorization, Code verification, Redaction, Counters, Progress save).
*   **Database:** PostgreSQL. All critical business logic must be enforced via Constraints, Indexes, and secure `SECURITY DEFINER` RPC functions.

## 3. Deployment Modes (Section 0.2)
*   **Full Mode:** Use real Supabase/GitHub credentials. Migrations run, Edge Functions/RPCs deployed, E2E tests run, pushes made.
*   **Local Mode:** Use a local Supabase Dev environment. Identical migrations/constraints/RLS applied. Local commits and `BLOCKED_ITEMS.md` documentation for missing remote credentials. The core business logic must remain identical between the two modes.

## 🔒 BINDING DECISION (2026-12-25, coordinating agent): **Option A — Supabase Auth**

**Decision:** The project adopts **Option A (Supabase Auth)**. This decision is binding for all subsequent phases.

**Rationale:**
1. Matches the core philosophy "Static Frontend + Centralized, Secured Backend API Layer" (Section 0).
2. The `readers` table already references `auth.users(id)` — identity comes from Supabase Auth. No competing second session architecture arises (Master Prompt 2.2: "Es darf keine konkurrierende zweite Sitzungsarchitektur entstehen").
3. Significantly less complexity and security risk than building custom session/cookie/CSRF infrastructure from scratch (Option B).
4. Row-Level Security (RLS) in PostgreSQL becomes the primary authorization layer; the frontend never sees privileged keys.

**Consequences for the implementation:**
- Readers authenticate via Supabase Auth (anonymous sign-in for first-time visitors; identity persists through the Supabase client).
- The `sessions` table is retained **only** for the documented technical purpose of device information and activity tracking (Master Prompt 5.1, 12.2). It is **not** an authentication authority and stores **no** session token hashes.
- Inactivity (30 days) / absolute maximum lifespan (90 days) map onto Supabase Auth's token lifecycle and must be documented in the security report.
- Security-critical operations (code redemption, mood selection, progress saving, completion counting, unlocks, recovery) execute exclusively as PostgreSQL RPC functions (`SECURITY DEFINER`, secure `search_path`, restricted to `anon`/`authenticated` roles).
- Cross-device recovery runs via `recovery_tokens` (hashed storage, single use, rotation on redemption).
- The client-side guards on the seven pages are UX convenience only; the real enforcement boundary is RLS + RPC.