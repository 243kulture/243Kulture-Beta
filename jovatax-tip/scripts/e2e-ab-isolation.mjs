/**
 * E2E isolation utilisateurs A/B via API Supabase (anon).
 * Requiert : VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, E2E_RUN_AB=true
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_ANON_KEY;

const EXIT_SKIP = 2;
const EXIT_FAIL = 1;

if (process.env.E2E_RUN_AB !== "true" || !url || !key) {
  console.log("SKIP e2e-ab: E2E_RUN_AB=true et variables Supabase requises");
  process.exit(EXIT_SKIP);
}

const ts = Date.now();
const pass = "TestPass-Ab12!";
const emailA = `jovatax.a.${ts}@example.com`;
const emailB = `jovatax.b.${ts}@example.com`;

const sbA = createClient(url, key);
const sbB = createClient(url, key);

async function signUp(client, email) {
  const { data, error } = await client.auth.signUp({ email, password: pass });
  if (error) {
    if (error.status === 429 || error.message?.includes("rate limit")) {
      console.log("SKIP e2e-ab: limite envoi email Supabase (429)");
      process.exit(EXIT_SKIP);
    }
    throw error;
  }
  return data.user?.id;
}

const idA = await signUp(sbA, emailA);
const idB = await signUp(sbB, emailB);
if (!idA || !idB) {
  console.error("Échec inscription (confirmation email activée ?)");
  process.exit(1);
}

const { error: insErr } = await sbA.from("jovatax_invoices").insert({
  user_id: idA,
  id: "F-E2E-A",
  payload: { id: "F-E2E-A", client: "Client A", ht: 100, dataset: "user" },
});
if (insErr) throw insErr;

const { data: leak, error: leakErr } = await sbB.from("jovatax_invoices").select("id").eq("id", "F-E2E-A");
if (leakErr) throw leakErr;
if (leak?.length) {
  console.error("FAIL: utilisateur B voit la facture de A");
  process.exit(1);
}

const { data: own, error: ownErr } = await sbA.from("jovatax_invoices").select("id").eq("id", "F-E2E-A");
if (ownErr) throw ownErr;
if (!own?.length) {
  console.error("FAIL: utilisateur A ne voit pas sa facture");
  process.exit(1);
}

await sbA.from("jovatax_invoices").delete().eq("user_id", idA).eq("id", "F-E2E-A");
console.log("E2E A/B isolation OK");
process.exit(0);
