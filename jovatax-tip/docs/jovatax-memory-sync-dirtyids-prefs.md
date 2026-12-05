# Memory sync — dirtyIds scoped clear & preferences patches

Tip-only technical notes for PR #29 corrective engineering (audit defects #1–#3).

## Dirty IDs (multi-collection)

**Problem (pre-fix):** after `syncInvoices` / `syncExpenses` / `syncDocuments` confirmed, the UI called `dirtyIdsRef.current.clear()`, wiping pending dirty marks of *other* collections. Realtime could then overwrite local edits that had not yet synced.

**Fix:** `src/data/dirtyIds.js`

| Helper | Role |
|--------|------|
| `markCollectionDirty(dirtySet, generations, items)` | Marks IDs dirty and returns a per-id generation snapshot for this sync |
| `clearConfirmedDirtyIds(dirtySet, generations, snapshot)` | Removes only IDs whose generation still matches the snapshot |

Wired in `jovatax-app.jsx` Independance debounce syncs. Guarantees:

1. Confirming invoices does not clear expense/document dirty.
2. Local edit during in-flight sync bumps generation → id stays dirty.
3. Failed sync (`confirmed: false`) does not clear.
4. Concurrent collection syncs only clear their own snapshots.

Realtime continues to use the shared `dirtyIdsRef` via `useWorkspaceRealtime` → `mergeRemoteEntity` (dirty local wins).

## Preferences (no stale `workspaceBoot` spread)

**Problem (pre-fix):** biens/clients debounce did `{ ...workspaceBoot.preferences, realEstate, clients }`. Stale boot prefs (e.g. `pendingAppointment: null`) could overwrite a newer RDV write after `upsertProfile` server merge. Billing `persistBillingChoice` / reconcile had the same anti-pattern (`{ ...workspaceBoot.preferences, billing }`).

**Fix:** `src/data/prefsPatch.js`

- Debounce sends **minimal** `{ realEstate, clients }` via `buildBiensClientsPrefsPatch`.
- RDV uses `buildPendingAppointmentPrefsPatch`.
- Billing uses `buildBillingPrefsPatch` / `persistBillingPreferences` (Independance persist + reconcile, Simplifie persist).
- Server merge in `upsertProfile` remains `{ ...base.preferences, ...patch }`.

Independent keys (What’s New, billing, theme, RDV) no longer clobber each other through stale boot spreads on the biens/clients **or billing** paths. Same minimal pattern applied to Simplifie biens debounce.

### JSONB read-modify-write race (not eliminated tip-side)

`upsertProfile` still: **select** preferences → merge in JS → **upsert** whole column. Two concurrent writers that read the same base can drop each other’s patch-only keys (last write wins). Minimal patches shrink the blast radius of *stale boot spreads* but **do not** make concurrent merges atomic.

Safe server approaches (tip docs only — **no SQL applied in this PR**):

1. Atomic SQL merge: `preferences = COALESCE(preferences, '{}'::jsonb) || $patch::jsonb`
2. SECURITY DEFINER RPC / trigger that merges jsonb in one statement
3. Optimistic concurrency on `updated_at` with client retry

`demonstratePreferencesRmwRace` in `prefsPatch.js` models the loss for tests. Do **not** claim the race is gone until the server guarantees atomic merge.

## Demo load / empty clear

**Problem (pre-fix):** `chargerExemples` passed `allowEmptyClear: true`, and a non-empty demo set still soft-archived remotes absent from the demo IDs (collateral archive of real rows).

**Fix:** `src/data/demoSyncPolicy.js` + `upsertOnly` on `planEntitySync` / `syncEntityCollection`

| Action | Policy |
|--------|--------|
| `chargerExemples` | `upsertOnly: true`, `allowEmptyClear: false` — upsert demo rows only; never archive remotes |
| `viderExemples` | requires `confirmDemoClear()` then `allowEmptyClear: true` — intentional empty sync |

Normal debounce syncs stay `allowEmptyClear: false` / non-upsertOnly (soft-archive of user-deleted local items unchanged).

## Tests

- Original memory suite + `dirtyIds` / `prefsPatch` / `prefsWiring` / `demoSyncPolicy` / `upsertOnly` regressions.
- `prefsWiring.test.js` source-contracts `jovatax-app.jsx` (billing / biens / RDV / demo) so a JSX revert fails even if helpers stay green.
- Unit + wiring — **not** live Realtime / Supabase Beta proof.

## Limits

- JWT / Site URL / refresh TTL → human Dashboard (**C**).
- Live Realtime publication / dual-device e2e → **GO T/β**.
- PR #30 (L0 G1) remains a separate stacked branch; this tip doc does not cover G1 scripts.
