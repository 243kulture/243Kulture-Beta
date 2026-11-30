import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("Jovatax Beta Security Gate (serveur)", () => {
  const gate = readFileSync(
    path.join(root, "supabase/migrations/20261001170000_jovatax_beta_security_gate.sql"),
    "utf8"
  );
  const compliance = readFileSync(
    path.join(root, "supabase/migrations/20261001160000_beta_invites_legal_compliance.sql"),
    "utf8"
  );
  const privateBeta = readFileSync(
    path.join(root, "supabase/migrations/20261002000000_private_beta_v01.sql"),
    "utf8"
  );
  const opsHardening = readFileSync(
    path.join(root, "supabase/migrations/20261003220000_jovatax_ops_beta_rpc_hardening.sql"),
    "utf8"
  );
  const opsReadiness = readFileSync(
    path.join(root, "supabase/migrations/20261003230000_jovatax_ops_readiness_grants.sql"),
    "utf8"
  );
  const mollie = readFileSync(path.join(root, "supabase/functions/mollie-create-checkout/index.ts"), "utf8");

  it("expose jovatax_assert_business_gate pour le user courant", () => {
    expect(gate).toMatch(/jovatax_assert_business_gate/);
    expect(gate).toMatch(/jovatax_legal_compliant\(auth\.uid\(\)\)/);
  });

  it("révoque jovatax_legal_compliant(uuid) aux clients (pas de sonde cross-user)", () => {
    expect(gate).toMatch(/revoke execute on function public\.jovatax_legal_compliant\(uuid\) from authenticated/);
    expect(opsHardening).toMatch(/revoke all on function public\.jovatax_legal_compliant\(uuid\) from public, anon, authenticated/);
  });

  it("OPS : RLS config + revoke PUBLIC sur RPCs sensibles", () => {
    expect(opsHardening).toMatch(/jovatax_app_config enable row level security/);
    expect(opsHardening).toMatch(/jovatax_legal_required_versions enable row level security/);
    expect(opsHardening).toMatch(/revoke all on table public\.jovatax_beta_invitations from anon, authenticated/);
    expect(opsHardening).toMatch(/grant execute on function public\.jovatax_compliance_status\(\) to authenticated/);
    expect(opsHardening).toMatch(/grant execute on function public\.jovatax_beta_slot_counts\(\) to authenticated/);
  });

  it("OPS READINESS : revoke anon tables + legacy social SECURITY DEFINER", () => {
    expect(opsReadiness).toMatch(/revoke all on table public\.%I from anon, authenticated/);
    expect(opsReadiness).toMatch(/grant select on table public\.jovatax_beta_members to authenticated/);
    expect(opsReadiness).toMatch(/accept_friend_invitation/);
    expect(opsReadiness).toMatch(/revoke all on function %s from public, anon, authenticated/);
    expect(opsReadiness).toMatch(/grant execute on function public\.jovatax_compliance_status\(\) to authenticated/);
  });

  it("verrouille SELECT métier + storage sous legal_compliant", () => {
    expect(gate).toMatch(/jovatax_profiles_select/);
    expect(gate).toMatch(/jovatax_invoices_select/);
    expect(gate).toMatch(/jovatax_storage_insert/);
    expect(gate).toMatch(/jovatax_legal_compliant\(auth\.uid\(\)\)/);
  });

  it("autorise delete_account privacy sans gate complet", () => {
    expect(gate).toMatch(/kind = 'delete_account'/);
  });

  it("mollie-create-checkout appelle jovatax_compliance_status", () => {
    expect(mollie).toMatch(/jovatax_compliance_status/);
    expect(mollie).toMatch(/dataWriteAllowed/);
    expect(mollie).toMatch(/BETA_GATE/);
  });

  it("la conformité inclut invitation membre quand beta_invite requis", () => {
    expect(compliance).toMatch(/jovatax_beta_members/);
    expect(compliance).toMatch(/jovatax_beta_invite_required/);
  });

  it("PRIVATE BETA : slots 10+1, états, feedback owner-readable", () => {
    expect(privateBeta).toMatch(/max_testers": 10/);
    expect(privateBeta).toMatch(/max_admins": 1/);
    expect(privateBeta).toMatch(/INVITED/);
    expect(privateBeta).toMatch(/ACTIVE/);
    expect(privateBeta).toMatch(/DISABLED/);
    expect(privateBeta).toMatch(/jovatax_beta_slot_counts/);
    expect(privateBeta).toMatch(/BETA_SLOTS_FULL/);
    expect(privateBeta).toMatch(/jovatax_beta_feedback/);
    expect(privateBeta).toMatch(/jovatax_is_beta_admin/);
    expect(privateBeta).toMatch(/bug.*suggestion.*comprehension.*missing_feature.*other/s);
  });

  it("RLS feedback : insert auteur conforme, select auteur ou admin", () => {
    expect(privateBeta).toMatch(/jovatax_beta_feedback_insert/);
    expect(privateBeta).toMatch(/jovatax_beta_feedback_select/);
    expect(privateBeta).toMatch(/jovatax_is_beta_admin\(auth\.uid\(\)\)/);
    expect(privateBeta).toMatch(/auth\.uid\(\) = user_id/);
  });

  it("isolation RLS métier inchangée (owner-only + gate)", () => {
    expect(gate).toMatch(/auth\.uid\(\) = user_id and public\.jovatax_legal_compliant\(auth\.uid\(\)\)/);
    expect(compliance).toMatch(/enable row level security/);
  });
});
