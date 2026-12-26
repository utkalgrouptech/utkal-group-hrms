
import { useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Leaf from "../components/ui/Leaf";
import Notice from "../components/ui/Notice";
import Logo from "../components/ui/Logo";
import coverArt from "../assets/brochure-cover.webp";
import logo from "../assets/utkal-group-logo.png";

export default function Login() {
  const { user, login, loading } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading Utkal Group HRMS...
      </div>
    );
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    const result = await login(email, password);

    if (!result.ok) {
      setError(result.error);
    }

    setSubmitting(false);
  };

  return (
    <div className="grid min-h-screen bg-white dark:bg-ink-950 lg:grid-cols-2">
      {/* Brochure cover */}
      <div className="relative hidden flex-col overflow-hidden bg-white lg:flex">
        <div className="relative z-10 px-10 pt-12 text-center">
          <img src={logo} alt="Utkal Group" className="mx-auto h-14 w-auto" />
          <p className="mt-4 text-xs uppercase tracking-[0.35em] text-brand-600">
            One Roof Every Solution
          </p>
        </div>
        <div className="relative -mt-6 min-h-0 flex-1">
          <img
            src={coverArt}
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-bottom [mask-image:linear-gradient(to_bottom,transparent,black_22%)]"
          />
        </div>
      </div>

      <div className="relative flex items-center justify-center overflow-hidden bg-ink-50 px-4 py-10 dark:bg-ink-950">
        <Leaf className="absolute right-6 top-6 hidden h-12 w-auto lg:block" />
        <Leaf mono className="pointer-events-none absolute -bottom-24 -right-16 h-[460px] w-auto text-brand-600 opacity-[0.04] dark:text-white" />

        <div className="relative w-full max-w-sm">
          <div className="mb-8">
            <div className="mb-10 text-center lg:hidden">
              <Logo className="mx-auto h-12 w-auto" />
              <p className="mt-3 text-[11px] uppercase tracking-[0.3em] text-ink-500 dark:text-ink-300">
                One Roof Every Solution
              </p>
            </div>

            <h1 className="font-display text-3xl font-bold tracking-tight text-brand-700 dark:text-white">
              Sign in to HRMS
            </h1>
            <div className="mt-3 flex gap-1" aria-hidden="true">
              <span className="h-1 w-12 rounded-full bg-brand-gradient dark:bg-none dark:bg-brand-400" />
              <span className="h-1 w-3 rounded-full bg-accent-orange" />
            </div>
            <p className="mt-3 text-sm text-ink-500 dark:text-ink-300">
              Your employee management system
            </p>
          </div>

          <form onSubmit={handleSubmit} className="card space-y-5 p-6">
            <div>
              <label className="label" htmlFor="login-name">Email or employee ID</label>

              <input
                id="login-name"
                className="input"
                type="text"
                autoCapitalize="none"
                spellCheck={false}
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email or employee ID"
                required
              />
            </div>

            <div>
              <label className="label" htmlFor="login-password">Password</label>

              <div className="relative">
                <input
                  id="login-password"
                  className="input pr-16"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-xs font-medium text-brand-600 hover:text-brand-500 dark:text-brand-300"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            <Notice>{error}</Notice>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full !py-2.5 disabled:opacity-60"
            >
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-ink-400">
            Employees: your Site HR gives you the ID and password. HR, HQ and Accounts: use your email.
          </p>
        </div>
      </div>
    </div>
  );
}
