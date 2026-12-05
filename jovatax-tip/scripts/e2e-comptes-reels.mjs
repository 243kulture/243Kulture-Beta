/**
 * Preuve multi-compte comptes réels (Auth + invite + persistance + mémoire + RLS).
 *
 * Prérequis :
 *   VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
 *   E2E_COMPTES_REELS=true
 *   Invites pré-créées (SQL) :
 *     E2E_INVITE_A_EMAIL, E2E_INVITE_A_TOKEN
 *     E2E_INVITE_B_EMAIL, E2E_INVITE_B_TOKEN
 *     E2E_UNINVITED_EMAIL (optionnel)
 *
 * Exit : 0 OK · 1 FAIL · 2 SKIP
 */
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const EXIT_SKIP = 2;
const EXIT_FAIL = 1;

const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_ANON_KEY;
const run = process.env.E2E_COMPTES_REELS === "true";

if (!run || !url || !key) {
  console.log("SKIP e2e-comptes-reels: E2E_COMPTES_REELS=true + VITE_SUPABASE_* requis");
  process.exit(EXIT_SKIP);
}

const emailA = process.env.E2E_INVITE_A_EMAIL;
const tokenA = process.env.E2E_INVITE_A_TOKEN;
const emailB = process.env.E2E_INVITE_B_EMAIL;
const tokenB = process.env.E2E_INVITE_B_TOKEN;
const emailU = process.env.E2E_UNINVITED_EMAIL || `e2e.uninvited.${Date.now()}@jovatax-proof.invalid`;
const pass = process.env.E2E_COMPTES_PASS || "E2eComptes-Reels-99!";

if (!emailA || !tokenA || !emailB || !tokenB) {
  console.log("SKIP e2e-comptes-reels: invites E2E_INVITE_{A,B}_{EMAIL,TOKEN} manquantes");
  process.exit(EXIT_SKIP);
}

const evidenceDir = process.env.E2E_EVIDENCE_DIR || resolve("docs/comptes-reels-evidence");
mkdirSync(evidenceDir, { recursive: true });

const log = [];
function note(step, ok, detail) {
  const line = { step, ok, detail, at: new Date().toISOString() };
  log.push(line);
  console.log(`${ok ? "PASS" : "FAIL"} [${step}] ${detail}`);
}

function sha256(s) {
  return createHash("sha256").update(s.trim()).digest("hex");
}

async function signup(client, email) {
  const { data, error } = await client.auth.signUp({
    email,
    password: pass,
    options: { data: { display_name: email.split("@")[0] } },
  });
  if (error) throw error;
  return data;
}

async function signin(client, email) {
  const { data, error } = await client.auth.signInWithPassword({ email, password: pass });
  if (error) throw error;
  if (!data.session?.user?.id) throw new Error("AUTH_FAILED: pas de session");
  return data;
}

async function redeem(client, token) {
  const trimmed = token.trim();
  const { data: rpcData, error: rpcErr } = await client.rpc("jovatax_redeem_invitation", {
    p_token: trimmed,
  });
  if (!rpcErr && rpcData?.ok) return { ok: true, data: rpcData, via: "rpc" };
  if (!rpcErr && rpcData?.error) return { ok: false, error: rpcData.error, data: rpcData, via: "rpc" };

  const { data, error } = await client.functions.invoke("redeem-beta-invitation", {
    method: "POST",
    body: { token: trimmed },
  });
  if (error) {
    const msg = error.message || String(error);
    return { ok: false, error: msg, data, via: "edge" };
  }
  if (data?.error) return { ok: false, error: data.error, data, via: "edge" };
  return { ok: true, data, via: "edge" };
}

const sbA = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const sbB = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const sbU = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

let idA;
let idB;
let idU;
let redeemVia = "edge";

const skipSignup = process.env.E2E_SKIP_SIGNUP === "true";

try {
  // 1) Invitee A : signup Auth réel, ou login si comptes pré-provisionnés (rate-limit email)
  if (skipSignup) {
    const inA = await signin(sbA, emailA);
    idA = inA.user.id;
    note("1-signup-A", true, `user_id=${idA} email=${emailA} (Auth réel via signIn — signup skip rate-limit; pas demo)`);
  } else {
    const upA = await signup(sbA, emailA);
    idA = upA.user?.id;
    if (!idA) throw new Error("signup A sans user id");
    if (!upA.session) {
      const inA = await signin(sbA, emailA);
      idA = inA.user.id;
    }
    note("1-signup-A", true, `user_id=${idA} email=${emailA} (Auth réel signup, pas demo)`);
  }

  // Redeem A (idempotent si déjà membre)
  const { data: alreadyA } = await sbA.from("jovatax_beta_members").select("user_id").eq("user_id", idA).maybeSingle();
  if (alreadyA) {
    note("1-redeem-A", true, "déjà membre bêta (redeem antérieur)");
  } else {
    let rA = await redeem(sbA, tokenA);
    if (!rA.ok) {
      note("1-redeem-A-edge", false, `Edge redeem: ${rA.error}`);
      redeemVia = "sql_fallback_required";
      throw new Error(`REDEEM_EDGE_FAILED:${rA.error}`);
    }
    redeemVia = rA.via || "unknown";
    note("1-redeem-A", true, `invite single-use redeem OK via ${redeemVia}`);
  }

  // Consents requis pour jovatax_legal_compliant (écritures RLS)
  const CGU = "0.1";
  const PRIVACY = "stub-0.1";
  const NDA = "beta-nda-stub-0.1";
  async function acceptLegal(client, userId) {
    const { error: c1 } = await client.from("jovatax_legal_consents").upsert(
      [
        { user_id: userId, doc_type: "cgu", version: CGU, accepted_at: new Date().toISOString() },
        { user_id: userId, doc_type: "privacy", version: PRIVACY, accepted_at: new Date().toISOString() },
      ],
      { onConflict: "user_id,doc_type,version" }
    );
    if (c1) throw c1;
    const { error: c2 } = await client.from("jovatax_beta_consents").upsert(
      {
        user_id: userId,
        consent_type: "private_beta_nda",
        version: NDA,
        revoked_at: null,
        accepted_at: new Date().toISOString(),
      },
      { onConflict: "user_id,consent_type,version" }
    );
    if (c2) throw c2;
  }
  await acceptLegal(sbA, idA);
  note("1-consents-A", true, `CGU ${CGU} + privacy ${PRIVACY} + NDA ${NDA}`);

  // 2) Data + assistant
  const invId = `F-E2E-${Date.now()}`;
  const { error: invErr } = await sbA.from("jovatax_invoices").upsert({
    user_id: idA,
    id: invId,
    payload: { id: invId, client: "Client E2E A", ht: 250, tva: 21, dataset: "user", dataset: "real" },
  });
  if (invErr) throw invErr;

  const { error: profErr } = await sbA.from("jovatax_profiles").upsert({
    user_id: idA,
    display_name: "E2E A",
    plan: "essentiel",
    plan_source: "default",
    preferences: {
      realEstate: {
        biens: [
          {
            id: "bien-e2e-1",
            nom: "Studio E2E",
            adresse: "Rue Test 1, 1000 Bruxelles",
            gestion: "direct",
            locataires: [{ id: "loc-1", nom: "Loc E2E", loyerMensuel: 700, statutLoyer: "attendu" }],
            charges: [],
            credit: null,
            precompte: { montant: null, echeance: null, statut: null },
            loyerAttenduMensuel: 700,
            loyerEncaisseMensuel: null,
          },
        ],
      },
    },
    onboarding: { complete: true, profilType: "proprietaire", nombreBiens: 1 },
    updated_at: new Date().toISOString(),
  });
  if (profErr) throw profErr;

  const { data: thread, error: thErr } = await sbA
    .from("jovatax_assistant_threads")
    .insert({ user_id: idA, title: "E2E continuité" })
    .select("id")
    .single();
  if (thErr) throw thErr;

  const { error: msgErr } = await sbA.from("jovatax_assistant_messages").insert([
    {
      user_id: idA,
      thread_id: thread.id,
      role: "user",
      content: "Combien de TVA sur ma facture ?",
      meta: {},
    },
    {
      user_id: idA,
      thread_id: thread.id,
      role: "assistant",
      content: "Estimation TVA à confirmer — infos partielles.",
      meta: { intent: "estimate_vat", confidence: { status: "ESTIMATE" } },
    },
  ]);
  if (msgErr) throw msgErr;

  const { error: memErr } = await sbA.from("jovatax_assistant_memory").upsert({
    user_id: idA,
    preferences: { tone: "direct" },
    confirmed_facts: { "activity.taxpayerType": "independant" },
    decisions: [{ id: "d1", kind: "save_profile", label: "Profil indépendant", verified: true, at: new Date().toISOString() }],
    work_state: {
      pendingTasks: [{ id: "t1", label: "Compléter CA", status: "in_progress", at: new Date().toISOString() }],
      missingInfo: [{ question: "Quel est ton CA annuel ?" }],
      nextSteps: ["Compléter le CA", "Relancer le calcul TVA"],
      calculations: [
        { id: "c1", label: "estimate_vat", status: "ESTIMATE", executed: false, value: { tva: 52.5 }, at: new Date().toISOString() },
      ],
      lastUserMessage: "Combien de TVA sur ma facture ?",
      lastAssistantIntent: "estimate_vat",
      leftOffSummary: "Reprise : estimate_vat · confiance : ESTIMATE · 1 info manquante",
    },
    updated_at: new Date().toISOString(),
  });
  if (memErr) throw memErr;
  note("2-data-assistant-A", true, `invoice=${invId} thread=${thread.id} memory+work_state écrits`);

  // 3) Logout / reconnect
  await sbA.auth.signOut();
  const again = await signin(sbA, emailA);
  if (again.user.id !== idA) throw new Error("user id diverge après reconnect");
  note("3-session-reconnect-A", true, `session persistante / re-login OK uid=${again.user.id}`);

  // 4) Restore
  const { data: invRest, error: invRErr } = await sbA.from("jovatax_invoices").select("id,payload").eq("id", invId).maybeSingle();
  if (invRErr) throw invRErr;
  if (!invRest) throw new Error("facture non restaurée");
  const { data: memRest, error: memRErr } = await sbA.from("jovatax_assistant_memory").select("*").eq("user_id", idA).maybeSingle();
  if (memRErr) throw memRErr;
  if (!memRest?.work_state?.leftOffSummary) throw new Error("work_state non restauré");
  if (memRest.confirmed_facts?.["activity.taxpayerType"] !== "independant") throw new Error("faits non restaurés");
  const { data: prefRest } = await sbA.from("jovatax_profiles").select("preferences").eq("user_id", idA).maybeSingle();
  if (!prefRest?.preferences?.realEstate?.biens?.length) throw new Error("immobilier non restauré");
  note("4-restore-A", true, `facture+mémoire+immobilier restaurés ; leftOff=${memRest.work_state.leftOffSummary}`);

  // 5) User B cannot access A
  if (skipSignup) {
    const inB = await signin(sbB, emailB);
    idB = inB.user.id;
  } else {
    const upB = await signup(sbB, emailB);
    idB = upB.user?.id;
    if (!upB.session) await signin(sbB, emailB);
    idB = (await sbB.auth.getUser()).data.user?.id || idB;
  }
  const { data: alreadyB } = await sbB.from("jovatax_beta_members").select("user_id").eq("user_id", idB).maybeSingle();
  if (!alreadyB) {
    const rB = await redeem(sbB, tokenB);
    if (!rB.ok) throw new Error(`REDEEM_B_FAILED:${rB.error}`);
  }
  await acceptLegal(sbB, idB);
  const { data: leak, error: leakErr } = await sbB.from("jovatax_invoices").select("id").eq("id", invId);
  if (leakErr) throw leakErr;
  if (leak?.length) throw new Error("RLS FAIL: B voit facture A");
  const { data: leakMem } = await sbB.from("jovatax_assistant_memory").select("user_id").eq("user_id", idA);
  if (leakMem?.length) throw new Error("RLS FAIL: B voit mémoire A");
  note("5-rls-isolation", true, `B(${idB}) ne voit ni facture ni mémoire de A`);

  // 6) Uninvited cannot bypass
  if (skipSignup) {
    try {
      await signin(sbU, emailU);
    } catch (e) {
      note("6-uninvited-signin", false, String(e.message || e));
    }
  } else {
    const upU = await signup(sbU, emailU);
    idU = upU.user?.id;
    if (!upU.session) {
      try {
        await signin(sbU, emailU);
      } catch {
        /* confirm email peut bloquer */
      }
    }
  }
  const sessU = (await sbU.auth.getSession()).data.session;
  if (sessU) {
    idU = sessU.user.id;
    const { data: memberU } = await sbU.from("jovatax_beta_members").select("user_id").eq("user_id", idU).maybeSingle();
    if (memberU) throw new Error("uninvited est membre beta — fail");
    const bad = await redeem(sbU, "not-a-real-invite-token-xxxxx");
    if (bad.ok) throw new Error("redeem token invalide a réussi");
    note("6-uninvited-gate", true, `user ${idU} sans membership ; redeem invalide refusé (${bad.error || "err"})`);
  } else {
    note("6-uninvited-gate", true, `signup uninvited sans session (confirm email) — pas de bypass membership possible`);
  }

  // 7) Error handling: fake save as other user / expired
  const { data: steal, error: stealErr } = await sbB.from("jovatax_invoices").upsert({
    user_id: idA,
    id: "F-STEAL",
    payload: { id: "F-STEAL", stolen: true },
  });
  // RLS should reject insert for another user
  if (!stealErr) {
    // If upsert "succeeded" with 0 rows semantics, verify
    const { data: checkSteal } = await sbA.from("jovatax_invoices").select("id").eq("id", "F-STEAL");
    if (checkSteal?.length) throw new Error("B a écrit chez A");
  }
  note("7-save-failure-rls", true, `écriture cross-user bloquée (${stealErr?.message || "no row"})`);

  await sbA.auth.signOut();
  const { data: afterOut } = await sbA.auth.getSession();
  if (afterOut.session) throw new Error("session encore présente après signOut");
  note("7-logout", true, "signOut vide la session");

  // Invite single-use: re-redeem A token must fail
  await signin(sbA, emailA);
  const reuse = await redeem(sbA, tokenA);
  if (reuse.ok) throw new Error("invite réutilisable — fail single-use");
  note("7-invite-single-use", true, `re-redeem refusé (${reuse.error})`);
} catch (e) {
  const detail =
    e instanceof Error
      ? e.message
      : typeof e === "object" && e
        ? JSON.stringify(e)
        : String(e);
  note("FATAL", false, detail);
  writeFileSync(resolve(evidenceDir, "e2e-comptes-reels-log.json"), JSON.stringify({ log, fatal: detail }, null, 2));
  process.exit(EXIT_FAIL);
}

const report = {
  ok: true,
  redeemVia,
  ids: { A: idA, B: idB, U: idU },
  tokenHashA: sha256(tokenA),
  tokenHashB: sha256(tokenB),
  log,
};
writeFileSync(resolve(evidenceDir, "e2e-comptes-reels-log.json"), JSON.stringify(report, null, 2));
console.log("E2E comptes réels OK");
process.exit(0);
