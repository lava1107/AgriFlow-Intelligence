import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Leaf, LogIn } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { extractErrorMessage } from "../services/api";

const DEMO_ACCOUNTS = [
  { label: "Supply Chain Admin", username: "admin", password: "admin123" },
  { label: "Farmer (Ravi - Madurai)", username: "ravi.farmer", password: "farmer123" },
  { label: "Buyer (Farm2Plate)", username: "buyer.demo", password: "buyer123" },
];

export default function LoginPage() {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [loading, setLoading] = useState(false);
  const { signIn } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const u = await signIn(username, password);
      showToast(`Signed in as ${u.full_name} (${u.role}).`, "success");
      navigate("/");
    } catch (err) {
      showToast(extractErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FFFDF8] p-4">
      <div className="agri-card w-full max-w-md p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2E7D4F] text-white">
            <Leaf className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-heading text-xl font-bold text-[#174D35]">AgriFlow Intelligence</h1>
            <p className="text-xs text-[#66736B]">Hackathon Demo Access Portal</p>
          </div>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#25332B]">Username</label>
            <input
              required
              className="agri-input"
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
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" disabled={loading} className="agri-btn-primary w-full">
            <LogIn className="h-4 w-4" /> {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="mt-6 border-t border-[#EEF3EF] pt-4">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-[#66736B]">
            Quick-Fill Demo Accounts
          </p>
          <div className="space-y-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.username}
                type="button"
                onClick={() => {
                  setUsername(acc.username);
                  setPassword(acc.password);
                }}
                className="flex w-full items-center justify-between rounded-xl border border-[#E5ECE6] bg-[#FAFDFB] px-3 py-2 text-left text-xs hover:bg-[#E8F3E9]"
              >
                <span className="font-semibold text-[#174D35]">{acc.label}</span>
                <span className="text-[#66736B]">
                  {acc.username} / {acc.password}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
