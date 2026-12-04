const KEY = "multi_progress_planner_mock_user_v1";

export const mockAuth = {
  currentUser() {
    try { return JSON.parse(localStorage.getItem(KEY) || "null"); }
    catch { return null; }
  },
  async signIn() {
    await new Promise(resolve => setTimeout(resolve, 350));
    const user = { uid: "demo-user", displayName: "示範學習者", email: "demo@example.com" };
    localStorage.setItem(KEY, JSON.stringify(user));
    return user;
  },
  async signOut() {
    localStorage.removeItem(KEY);
    return true;
  }
};
