import { getSharedSupabaseClient } from "./supabase-client.js";

const profileColumns = "id,nickname,friend_code,timezone";

/** B 前端帳號功能，沿用 A 建立的唯一 Supabase Client。 */
export function getAuthService() {
  const supabase = getSharedSupabaseClient();

  async function getUser() {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    return data.user;
  }

  async function profileOwner(expectedId) {
    const user = await getUser();
    if (!user?.id || (expectedId !== undefined && user.id !== expectedId)) {
      throw Object.assign(new Error("Profile session changed"), {
        code: "PROFILE_SESSION_CHANGED",
      });
    }
    return user;
  }

  function profileResult({ data, error }, user) {
    if (error) throw error;
    if (data?.id !== user.id)
      throw new Error("Expected one profile for the current user");
    return { ...data, email: user.email };
  }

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

    getUser,

    async getProfile(expectedId) {
      const user = await profileOwner(expectedId);
      const result = await supabase
        .from("profiles")
        .select(profileColumns)
        .eq("id", user.id)
        .single();
      return profileResult(result, user);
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

    async updateProfile({ nickname, timezone }, { expectedId } = {}) {
      const user = await profileOwner(expectedId);
      const result = await supabase
        .from("profiles")
        .update({ nickname, timezone })
        .eq("id", user.id)
        .select(profileColumns)
        .single();
      return profileResult(result, user);
    },
  };
}
