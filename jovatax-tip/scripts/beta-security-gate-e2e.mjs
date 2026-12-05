#!/usr/bin/env node
/**
 * E2E contrôlé (1 exécution) : utilisateur sans invitation ne peut pas écrire/lire métier.
 * Prérequis : .env avec VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY
 * Usage: node scripts/beta-security-gate-e2e.mjs
 * Ne logue aucun secret.
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.VITE_SUPABASE_URL;
const anon = process.env.VITE_SUPABASE_ANON_KEY;
if (!url || !anon) {
  console.log(JSON.stringify({ result: "BLOCKED", reason: "env_supabase_missing" }));
  process.exit(0);
}

const sb = createClient(url, anon);
const stamp = Date.now();
const email = `jovatax-gate-e2e-${stamp}@example.com`;
const password = `GateE2e!${String(stamp).slice(-6)}`;

const out = { email_domain: "example.com", steps: {} };

const { data: signUpData, error: signUpErr } = await sb.auth.signUp({ email, password });
if (signUpErr) {
  out.steps.signup = signUpErr.message.includes("rate limit") ? "BLOCKED_RATE_LIMIT" : `FAIL:${signUpErr.message}`;
  console.log(JSON.stringify(out));
  process.exit(0);
}
out.steps.signup = signUpData?.session ? "PASS_SESSION" : "PASS_AWAIT_CONFIRM";

const { data: sessionData } = await sb.auth.getSession();
if (!sessionData.session) {
  out.steps.session = "BLOCKED_NO_SESSION";
  console.log(JSON.stringify(out));
  process.exit(0);
}
out.steps.session = "PASS";
const uid = sessionData.session.user.id;

await sb.from("jovatax_legal_consents").upsert([
  { user_id: uid, doc_type: "cgu", version: "0.1", accepted_at: new Date().toISOString() },
  { user_id: uid, doc_type: "privacy", version: "stub-0.1", accepted_at: new Date().toISOString() },
]);
await sb.from("jovatax_beta_consents").upsert({
  user_id: uid,
  consent_type: "private_beta_nda",
  version: "beta-nda-stub-0.1",
  revoked_at: null,
  accepted_at: new Date().toISOString(),
});

const { data: status } = await sb.rpc("jovatax_compliance_status");
out.steps.compliance_without_invite = status?.dataWriteAllowed === false && status?.betaMember === false ? "PASS" : `FAIL:${JSON.stringify(status)}`;

const { data: prof, error: profileReadErr } = await sb.from("jovatax_profiles").select("user_id").eq("user_id", uid).maybeSingle();
out.steps.bypass_read_profile = prof ? "FAIL_READ" : profileReadErr ? "PASS_DENIED" : "PASS_EMPTY";

const { error: invWriteErr } = await sb.from("jovatax_invoices").insert({
  user_id: uid,
  id: `e2e-${stamp}`,
  payload: { test: true },
});
out.steps.bypass_write_invoice = invWriteErr ? "PASS_DENIED" : "FAIL_INSERTED";

const { error: probeRpc } = await sb.rpc("jovatax_legal_compliant", { p_uid: uid });
out.steps.bypass_probe_other = probeRpc ? "PASS_RPC_REVOKED" : "FAIL_RPC_OPEN";

const { data: gate } = await sb.rpc("jovatax_assert_business_gate");
out.steps.assert_gate = gate === false ? "PASS" : `UNEXPECTED:${gate}`;

console.log(JSON.stringify(out));
