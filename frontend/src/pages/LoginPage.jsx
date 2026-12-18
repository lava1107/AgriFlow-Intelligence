import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Leaf, LogIn, UserPlus, ShieldCheck } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { extractErrorMessage } from "../services/api";

const DEV_DEMO_ACCOUNTS = import.meta.env.DEV
  ? [
      { label: "Supply Chain Admin", role: "ADMIN", username: "admin", password: "admin123" },
      { label: "Farmer (Ravi Sundaram - Madurai)", role: "FARMER", username: "ravi.farmer", password: "farmer123" },
      { label: "Buyer (Farm2Plate - Coimbatore)", role: "BUYER", username: "buyer.demo", password: "buyer123" },
    ]
  : [];

export default function LoginPage() {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [regRole, setRegRole] = useState("farmer");
  const [loading, setLoading] = useState(false);
  const { user, signIn, registerAccount } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      navigate("/", { replace: true });
    }
  }, [user, navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const u = await signIn(username.trim(), password);
      showToast(`Signed in as ${u.full_name} (${u.role}).`, "success");
      navigate("/", { replace: true });
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (password.length < 6) {
      showToast("Password must be at least 6 characters.", "error");
      return;
    }
    setLoading(true);
    try {
      const u = await registerAccount({
        username: username.trim(),
        password,
        full_name: fullName.trim(),
        email: email.trim() || undefined,
        role: regRole,
      });
      showToast(`Account created and signed in as ${u.full_name} (${u.role}).`, "success");
      navigate("/", { replace: true });
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FFFDF8] p-4">
      <div className="agri-card w-full max-w-md p-8">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2E7D4F] text-white shadow-sm">
            <Leaf className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold text-[#174D35]">AgriFlow Intelligence</h1>
            <p className="text-xs text-[#66736B]">Role-Based Agricultural Supply Chain Platform</p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-xl bg-[#E8F3E9]/70 p-1">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              mode === "login" ? "bg-[#2E7D4F] text-white shadow-sm" : "text-[#174D35]"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setUsername("");
              setPassword("");
            }}
            className={`rounded-lg py-1.5 text-xs font-semibold transition ${
              mode === "register" ? "bg-[#2E7D4F] text-white shadow-sm" : "text-[#174D35]"
            }`}
          >
            Create Account
          </button>
        </div>

        {mode === "login" ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Username</label>
              <input
                required
                className="agri-input"
                placeholder="Enter username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Password</label>
              <input
                required
                type="password"
                className="agri-input"
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button type="submit" disabled={loading} className="agri-btn-primary w-full">
              <LogIn className="h-4 w-4" /> {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Account Role</label>
              <select
                className="agri-input"
                value={regRole}
                onChange={(e) => setRegRole(e.target.value)}
              >
                <option value="farmer">Farmer (Manage harvest, produce & offers)</option>
                <option value="buyer">Buyer (Create procurement requests & track orders)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Full Name</label>
              <input
                required
                className="agri-input"
                placeholder="e.g. Karthik Velan"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#25332B]">Username</label>
                <input
                  required
                  minLength={3}
                  className="agri-input"
                  placeholder="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#25332B]">Email</label>
                <input
                  type="email"
                  className="agri-input"
                  placeholder="optional"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#25332B]">Password (min 6 chars)</label>
              <input
                required
                minLength={6}
                type="password"
                className="agri-input"
                placeholder="Choose password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button type="submit" disabled={loading} className="agri-btn-primary w-full">
              <UserPlus className="h-4 w-4" /> {loading ? "Creating Account..." : "Register & Sign In"}
            </button>
          </form>
        )}

        {import.meta.env.DEV && DEV_DEMO_ACCOUNTS.length > 0 && (
          <div className="mt-6 border-t border-[#EEF3EF] pt-4">
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#66736B]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#2E7D4F]" />
              <span>Quick-Fill Local Development Accounts</span>
            </div>
            <div className="space-y-2">
              {DEV_DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.username}
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setUsername(acc.username);
                    setPassword(acc.password);
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-[#E5ECE6] bg-[#FAFDFB] px-3 py-2 text-left text-xs transition hover:bg-[#E8F3E9]"
                >
                  <div>
                    <span className="font-semibold text-[#174D35]">{acc.label}</span>
                    <span className="ml-2 rounded bg-[#E8F3E9] px-1.5 py-0.5 text-[10px] font-bold text-[#2E7D4F]">
                      {acc.role}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#66736B]">
                    {acc.username} / {acc.password}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
