/**
 * E2E isolation utilisateurs A/B via API Supabase (anon).
 *
 * GO B (A1.i) : ce fichier peut être écrit/revu sans run.
 * GO T (A1.ii) : run contre local ou projet dédié (URL ≠ Beta).
 * GO β (A1.iii) : run Beta uniquement si E2E_ALLOW_BETA=true + GO β écrit.
 *
 * Requiert : VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, E2E_RUN_AB=true
 * Gate métier : CGU/privacy/NDA (+ invite si jovatax_beta_invite_required).
 * Invites optionnelles : E2E_INVITE_A_TOKEN, E2E_INVITE_B_TOKEN
 *
 * Exit : 0 PASS · 1 FAIL · 2 SKIP (≠ succès CI)
 */
import { createClient } from "@supabase/supabase-js";
import { EXIT_FAIL, EXIT_PASS, EXIT_SKIP } from "./e2e-exit-codes.mjs";
import {
  BETA_NDA_VERSION,
  CGU_VERSION,
  PRIVACY_DOC_VERSION,
} from "../src/legal/legalVersions.js";

const BETA_REF = "kvmzriikfefgbhqsihwj";
const url = process.env.VITE_SUPABASE_URL || "";
const key = process.env.VITE_SUPABASE_ANON_KEY || "";

if (process.env.E2E_RUN_AB !== "true" || !url || !key) {
  console.log("SKIP e2e-ab: E2E_RUN_AB=true et variables Supabase requises");
  process.exit(EXIT_SKIP);
}

const isBetaUrl = url.includes(BETA_REF);
if (isBetaUrl && process.env.E2E_ALLOW_BETA !== "true") {
  console.error(
    "REFUS e2e-ab: URL Beta détectée sans E2E_ALLOW_BETA=true (GO B n'autorise jamais Beta ; besoin GO β)"
  );
  process.exit(EXIT_FAIL);
}

const ts = Date.now();
const pass = "TestPass-Ab12!";
const emailA = process.env.E2E_AB_EMAIL_A || `jovatax.a.${ts}@example.com`;
const emailB = process.env.E2E_AB_EMAIL_B || `jovatax.b.${ts}@example.com`;
const tokenA = process.env.E2E_INVITE_A_TOKEN || "";
const tokenB = process.env.E2E_INVITE_B_TOKEN || "";

const sbA = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const sbB = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const INV_ID = "F-E2E-A";
const EXP_ID = "E-E2E-A";
const DOC_ID = "D-E2E-A";

/** @type {string | null} */
let idA = null;
/** @type {string | null} */
let idB = null;
/** @type {string[]} */
const orphanAuthEmails = [];
let exitCode = EXIT_PASS;
/** @type {string | null} */
let failReason = null;

function fail(msg) {
  failReason = msg;
  exitCode = EXIT_FAIL;
  throw new Error(msg);
}

async function signUp(client, email) {
  const { data, error } = await client.auth.signUp({ email, password: pass });
  if (error) {
    if (error.status === 429 || error.message?.includes("rate limit")) {
      const e = new Error("SKIP_RATE_LIMIT");
      // @ts-ignore
      e.skip = true;
      throw e;
    }
    throw error;
  }
  if (!data.session && data.user?.id) {
    const { data: inData, error: inErr } = await client.auth.signInWithPassword({
      email,
      password: pass,
    });
    if (inErr || !inData.session) {
      const e = new Error("SKIP_EMAIL_CONFIRM");
      // @ts-ignore
      e.skip = true;
      throw e;
    }
    return inData.user.id;
  }
  return data.user?.id || null;
}

async function redeemIfToken(client, token, label) {
  if (!token) return { skipped: true };
  const { data, error } = await client.rpc("jovatax_redeem_invitation", { p_token: token.trim() });
  if (error) throw new Error(`redeem ${label}: ${error.message}`);
  if (data?.ok === false || data?.error) {
    throw new Error(`redeem ${label}: ${data?.error || JSON.stringify(data)}`);
  }
  return { ok: true, data };
}

async function acceptLegal(client, userId) {
  const now = new Date().toISOString();
  const { error: c1 } = await client.from("jovatax_legal_consents").upsert(
    [
      { user_id: userId, doc_type: "cgu", version: CGU_VERSION, accepted_at: now },
      { user_id: userId, doc_type: "privacy", version: PRIVACY_DOC_VERSION, accepted_at: now },
    ],
    { onConflict: "user_id,doc_type,version" }
  );
  if (c1) throw c1;
  const { error: c2 } = await client.from("jovatax_beta_consents").upsert(
    {
      user_id: userId,
      consent_type: "private_beta_nda",
      version: BETA_NDA_VERSION,
      accepted_at: now,
      revoked_at: null,
    },
    { onConflict: "user_id,consent_type,version" }
  );
  if (c2) throw c2;
}

/**
 * Empty rows = isolation OK. PostgREST error ≠ leak success.
 * @param {import("@supabase/supabase-js").SupabaseClient} client
 * @param {string} table
 * @param {Record<string, string>} filters
 */
async function expectNoLeak(client, table, filters) {
  let q = client.from(table).select("*");
  for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);
  const { data, error } = await q;
  if (error) {
    // Permission/RLS hard deny is acceptable as non-leak
    console.log(`OK leak-check ${table}: query error (treated non-leak): ${error.message}`);
    return;
  }
  if (data?.length) fail(`FAIL: B voit rows A sur ${table}: ${JSON.stringify(data)}`);
}

async function expectOwn(client, table, filters) {
  let q = client.from(table).select("*");
  for (const [k, v] of Object.entries(filters)) q = q.eq(k, v);
  const { data, error } = await q;
  if (error) fail(`FAIL: A ne peut pas lire ${table}: ${error.message}`);
  if (!data?.length) fail(`FAIL: A ne voit pas sa row ${table}`);
}

async function cleanup() {
  const notes = [];
  async function del(client, table, userId) {
    if (!userId) return;
    const { error } = await client.from(table).delete().eq("user_id", userId);
    if (error) notes.push(`${table}/${userId}: ${error.message}`);
  }
  // Owner session deletes (gate may still apply on delete for métier tables)
  await del(sbA, "jovatax_invoices", idA);
  await del(sbA, "jovatax_expenses", idA);
  await del(sbA, "jovatax_documents", idA);
  await del(sbA, "jovatax_assistant_memory", idA);
  await del(sbA, "jovatax_profiles", idA);
  await del(sbA, "jovatax_legal_consents", idA);
  await del(sbA, "jovatax_beta_consents", idA);

  await del(sbB, "jovatax_invoices", idB);
  await del(sbB, "jovatax_expenses", idB);
  await del(sbB, "jovatax_documents", idB);
  await del(sbB, "jovatax_assistant_memory", idB);
  await del(sbB, "jovatax_profiles", idB);
  await del(sbB, "jovatax_legal_consents", idB);
  await del(sbB, "jovatax_beta_consents", idB);

  if (idA) orphanAuthEmails.push(emailA);
  if (idB) orphanAuthEmails.push(emailB);
  console.log(
    JSON.stringify({
      cleanup: notes.length ? "partial" : "rows_attempted",
      cleanupNotes: notes,
      orphanAuthEmails,
      orphanAuthNote:
        "Auth user delete requires service_role (hors GO B). Lister orphelins pour ops.",
    })
  );
}

try {
  idA = await signUp(sbA, emailA);
  idB = await signUp(sbB, emailB);
  if (!idA || !idB) fail("Échec inscription (pas d'user id)");

  // Legal consents BEFORE métier inserts (tables without business gate)
  await acceptLegal(sbA, idA);
  await acceptLegal(sbB, idB);

  // Optional invite redeem (required when jovatax_beta_invite_required)
  try {
    await redeemIfToken(sbA, tokenA, "A");
    await redeemIfToken(sbB, tokenB, "B");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    fail(`GATE_INVITE: ${msg} (fournir E2E_INVITE_*_TOKEN sous GO T/β — ≠ FAIL isolation)`);
  }

  const { data: gateA, error: gateErr } = await sbA.rpc("jovatax_compliance_status");
  if (gateErr) {
    console.log(`WARN compliance_status: ${gateErr.message}`);
  } else if (gateA && gateA.dataWriteAllowed === false) {
    fail(
      `GATE_COMPLIANCE: dataWriteAllowed=false pour A (${JSON.stringify(gateA)}) — invite/versions ; ≠ FAIL isolation`
    );
  }

  // --- Inserts A (schémas tip) ---
  {
    const { error } = await sbA.from("jovatax_invoices").insert({
      user_id: idA,
      id: INV_ID,
      payload: { id: INV_ID, client: "Client A", ht: 100, source: "user" },
    });
    if (error) fail(`insert invoices: ${error.message}`);
  }
  {
    const { error } = await sbA.from("jovatax_expenses").insert({
      user_id: idA,
      id: EXP_ID,
      payload: { id: EXP_ID, source: "e2e-ab" },
    });
    if (error) fail(`insert expenses: ${error.message}`);
  }
  {
    const { error } = await sbA.from("jovatax_documents").insert({
      user_id: idA,
      id: DOC_ID,
      payload: { id: DOC_ID, source: "e2e-ab" },
    });
    if (error) fail(`insert documents: ${error.message}`);
  }
  {
    const { error } = await sbA.from("jovatax_profiles").upsert(
      { user_id: idA, preferences: { e2eAb: true } },
      { onConflict: "user_id" }
    );
    if (error) fail(`upsert profiles: ${error.message}`);
  }
  {
    const { error } = await sbA.from("jovatax_assistant_memory").upsert(
      { user_id: idA, preferences: { e2e: true } },
      { onConflict: "user_id" }
    );
    if (error) fail(`upsert assistant_memory: ${error.message}`);
  }

  // Own-check A
  await expectOwn(sbA, "jovatax_invoices", { id: INV_ID, user_id: idA });
  await expectOwn(sbA, "jovatax_expenses", { id: EXP_ID, user_id: idA });
  await expectOwn(sbA, "jovatax_documents", { id: DOC_ID, user_id: idA });
  await expectOwn(sbA, "jovatax_profiles", { user_id: idA });
  await expectOwn(sbA, "jovatax_assistant_memory", { user_id: idA });

  // Leak-check B
  await expectNoLeak(sbB, "jovatax_invoices", { id: INV_ID });
  await expectNoLeak(sbB, "jovatax_expenses", { id: EXP_ID });
  await expectNoLeak(sbB, "jovatax_documents", { id: DOC_ID });
  await expectNoLeak(sbB, "jovatax_profiles", { user_id: idA });
  await expectNoLeak(sbB, "jovatax_assistant_memory", { user_id: idA });

  console.log("E2E A/B isolation OK");
} catch (e) {
  // @ts-ignore
  if (e?.skip || (e instanceof Error && e.message.startsWith("SKIP_"))) {
    console.log(`SKIP e2e-ab: ${e instanceof Error ? e.message : e}`);
    exitCode = EXIT_SKIP;
  } else {
    if (exitCode === EXIT_PASS) exitCode = EXIT_FAIL;
    console.error(failReason || (e instanceof Error ? e.message : String(e)));
  }
} finally {
  try {
    await cleanup();
  } catch (ce) {
    console.error("cleanup error:", ce instanceof Error ? ce.message : ce);
    if (exitCode === EXIT_PASS) exitCode = EXIT_FAIL;
  }
}

process.exit(exitCode);
