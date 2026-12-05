/**
 * Smoke deny-all tables sensibles (A4 — écriture sous GO B ; run sous GO T/β seulement).
 *
 * Tables :
 *   - jovatax_app_config, jovatax_beta_invitations, jovatax_legal_required_versions
 *     (mig 20261130121000 + revokes antérieurs)
 *   - jovatax_app_version_policy (mig 20261130120000) + rpc jovatax_get_app_version_policy
 *
 * Requiert : VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, E2E_RUN_DENY_ALL=true
 * Session : E2E_DENY_EMAIL + E2E_DENY_PASSWORD (user authenticated quelconque)
 * Beta : E2E_ALLOW_BETA=true obligatoire si URL contient kvmzriikfefgbhqsihwj
 *
 * Exit : 0 PASS · 1 FAIL · 2 SKIP
 */
import { createClient } from "@supabase/supabase-js";
import { EXIT_FAIL, EXIT_PASS, EXIT_SKIP } from "./e2e-exit-codes.mjs";

const BETA_REF = "kvmzriikfefgbhqsihwj";
const url = process.env.VITE_SUPABASE_URL || "";
const key = process.env.VITE_SUPABASE_ANON_KEY || "";

if (process.env.E2E_RUN_DENY_ALL !== "true" || !url || !key) {
  console.log("SKIP e2e-deny-all: E2E_RUN_DENY_ALL=true + VITE_SUPABASE_* requis");
  process.exit(EXIT_SKIP);
}

if (url.includes(BETA_REF) && process.env.E2E_ALLOW_BETA !== "true") {
  console.error("REFUS e2e-deny-all: URL Beta sans E2E_ALLOW_BETA=true (besoin GO β)");
  process.exit(EXIT_FAIL);
}

const email = process.env.E2E_DENY_EMAIL;
const password = process.env.E2E_DENY_PASSWORD;
if (!email || !password) {
  console.log("SKIP e2e-deny-all: E2E_DENY_EMAIL + E2E_DENY_PASSWORD requis");
  process.exit(EXIT_SKIP);
}

const DENY_TABLES = [
  "jovatax_app_config",
  "jovatax_beta_invitations",
  "jovatax_legal_required_versions",
  "jovatax_app_version_policy",
];

const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: authData, error: authErr } = await sb.auth.signInWithPassword({ email, password });
if (authErr || !authData.session) {
  console.error(`FAIL auth: ${authErr?.message || "no session"}`);
  process.exit(EXIT_FAIL);
}

let failed = false;

for (const table of DENY_TABLES) {
  const { data, error } = await sb.from(table).select("*").limit(1);
  if (error) {
    console.log(`PASS deny ${table}: ${error.message}`);
    continue;
  }
  if (Array.isArray(data) && data.length === 0) {
    // Empty without error can mean RLS filtered all — acceptable deny-all outcome
    console.log(`PASS deny ${table}: empty result (0 rows)`);
    continue;
  }
  console.error(`FAIL deny ${table}: client returned rows ${JSON.stringify(data)}`);
  failed = true;
}

const { data: policy, error: rpcErr } = await sb.rpc("jovatax_get_app_version_policy");
if (rpcErr) {
  console.error(`FAIL rpc jovatax_get_app_version_policy: ${rpcErr.message}`);
  failed = true;
} else if (!policy) {
  console.error("FAIL rpc jovatax_get_app_version_policy: empty");
  failed = true;
} else {
  console.log("PASS rpc jovatax_get_app_version_policy");
}

console.log(failed ? "E2E deny-all FAIL" : "E2E deny-all OK");
process.exit(failed ? EXIT_FAIL : EXIT_PASS);
