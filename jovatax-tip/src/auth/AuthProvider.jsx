// @ts-check
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getSupabase, isSupabaseConfigured } from "../lib/supabase.js";
import { getPasswordRecoveryRedirectTo } from "../lib/authRedirect.js";

/** @typedef {{ id: string, email?: string }} AuthUser */

const AuthContext = createContext(null);

/**
 * Auth réel uniquement — jamais de succès simulé / compte fantôme.
 * Sans Supabase configuré : `persistence=false` et signIn/signUp lèvent une erreur.
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(!isSupabaseConfigured());
  const [authError, setAuthError] = useState(null);
  /** True after PASSWORD_RECOVERY until updatePassword succeeds or user signs out. */
  const [passwordRecovery, setPasswordRecovery] = useState(false);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      setReady(true);
      return;
    }
    sb.auth.getSession().then(({ data, error }) => {
      if (error) {
        setAuthError(error.message);
        setSession(null);
      } else {
        setSession(data.session);
      }
      setReady(true);
    });
    const { data: sub } = sb.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setReady(true);
      if (event === "PASSWORD_RECOVERY") {
        setPasswordRecovery(true);
        setAuthError(null);
      }
      if (event === "TOKEN_REFRESHED" || event === "SIGNED_IN") {
        setAuthError(null);
      }
      if (event === "SIGNED_OUT") {
        setSession(null);
        setPasswordRecovery(false);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const requireClient = useCallback(() => {
    const sb = getSupabase();
    if (!sb) {
      const err = new Error("AUTH_UNAVAILABLE: Supabase non configuré — aucun compte réel ne peut être créé ou ouvert.");
      setAuthError(err.message);
      throw err;
    }
    return sb;
  }, []);

  const signUp = useCallback(
    async (email, password, meta = {}) => {
      setAuthError(null);
      const sb = requireClient();
      const { data, error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { display_name: meta.displayName || email.split("@")[0] } },
      });
      if (error) {
        setAuthError(error.message);
        throw error;
      }
      // Succès Auth uniquement si user id réel (session peut être absente si confirm email).
      if (!data?.user?.id) {
        const err = new Error("AUTH_FAILED: inscription sans identifiant utilisateur — refus de succès simulé.");
        setAuthError(err.message);
        throw err;
      }
      return data;
    },
    [requireClient]
  );

  const signIn = useCallback(
    async (email, password) => {
      setAuthError(null);
      const sb = requireClient();
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) {
        setAuthError(error.message);
        throw error;
      }
      if (!data?.session?.user?.id) {
        const err = new Error("AUTH_FAILED: connexion sans session — refus de succès simulé.");
        setAuthError(err.message);
        throw err;
      }
      setSession(data.session);
      setPasswordRecovery(false);
      return data;
    },
    [requireClient]
  );

  /**
   * Envoie l’email de récupération. Ne prouve pas l’existence du compte (anti-énumération côté UI).
   * Les erreurs transport (réseau, rate limit, allowlist) restent visibles.
   */
  const requestPasswordReset = useCallback(
    async (email) => {
      setAuthError(null);
      const sb = requireClient();
      const trimmed = String(email || "").trim();
      if (!trimmed) {
        const err = new Error("Email requis pour la réinitialisation.");
        setAuthError(err.message);
        throw err;
      }
      const redirectTo = getPasswordRecoveryRedirectTo();
      const { error } = await sb.auth.resetPasswordForEmail(trimmed, { redirectTo });
      if (error) {
        setAuthError(error.message);
        throw error;
      }
      return { redirectTo };
    },
    [requireClient]
  );

  /**
   * Définit un nouveau mot de passe uniquement après session recovery réelle.
   * Ne jamais afficher « mot de passe changé » tant que cette promesse n’a pas réussi.
   */
  const updatePassword = useCallback(
    async (password) => {
      setAuthError(null);
      const sb = requireClient();
      if (!password || String(password).length < 6) {
        const err = new Error("Mot de passe trop court (6 caractères minimum).");
        setAuthError(err.message);
        throw err;
      }
      const { data, error } = await sb.auth.updateUser({ password: String(password) });
      if (error) {
        setAuthError(error.message);
        throw error;
      }
      if (!data?.user?.id) {
        const err = new Error("AUTH_FAILED: mise à jour sans utilisateur — refus de succès simulé.");
        setAuthError(err.message);
        throw err;
      }
      setPasswordRecovery(false);
      return data;
    },
    [requireClient]
  );

  const signOut = useCallback(async () => {
    const sb = getSupabase();
    if (sb) {
      const { error } = await sb.auth.signOut();
      if (error) setAuthError(error.message);
    }
    setSession(null);
    setPasswordRecovery(false);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const user = useMemo(() => {
    if (!session?.user) return null;
    const u = session.user;
    const name = u.user_metadata?.display_name || u.email?.split("@")[0] || "Toi";
    return { id: u.id, email: u.email, nom: name };
  }, [session]);

  const value = useMemo(
    () => ({
      user,
      session,
      ready,
      /** true seulement si URL+clé publishable présentes — jamais un faux « connecté ». */
      persistence: isSupabaseConfigured(),
      authError,
      passwordRecovery,
      signUp,
      signIn,
      signOut,
      requestPasswordReset,
      updatePassword,
      clearAuthError,
    }),
    [
      user,
      session,
      ready,
      authError,
      passwordRecovery,
      signUp,
      signIn,
      signOut,
      requestPasswordReset,
      updatePassword,
      clearAuthError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth hors AuthProvider");
  return ctx;
}
