import { getSharedSupabaseClient } from "./supabase-client.js";

/** B 前端帳號功能，沿用 A 建立的唯一 Supabase Client。 */
export function getAuthService() {
  const supabase = getSharedSupabaseClient();
  return {
    onAuthStateChange(callback) {
      return supabase.auth.onAuthStateChange(callback);
    },

    async signUp(email, password) {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth-preview.html`,
        },
      });
      if (error) throw error;
      return data;
    },

    async signIn(email, password) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      return data;
    },

    async signOut() {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    },

    async getUser() {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      return data.user;
    },

    async resetPassword(email) {
      const { data, error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/auth-preview.html?mode=recovery`,
        },
      );
      if (error) throw error;
      return data;
    },

    async updatePassword(password) {
      const { data, error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      return data;
    },

    /** 暫時使用 Auth metadata；正式會員 profiles 資料表待 D 提供 schema。 */
    async updateProfile({ nickname, timezone }) {
      const { data, error } = await supabase.auth.updateUser({
        data: { nickname, timezone },
      });
      if (error) throw error;
      return data;
    },
  };
}
