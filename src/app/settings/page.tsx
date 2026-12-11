"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { Card, Expander, LoadingState } from "@/components/ui";
import ConfirmDialog from "@/components/ConfirmDialog";

type SettingStatus = {
  key: string;
  label: string;
  hint: string;
  secret: boolean;
  multiline: boolean;
  configured: boolean;
  fromEnv: boolean;
  updatedAt: string | null;
};

const SETTING_GROUPS: { id: string; label: string; keys: string[] }[] = [
  { id: "ai", label: "AI", keys: ["MEGAHAI_API_KEY", "MEGAHAI_MODEL", "VISION_MODEL"] },
  { id: "email", label: "Email", keys: ["RESEND_API_KEY", "RESEND_FROM"] },
  { id: "github", label: "GitHub", keys: ["GITHUB_OAUTH_CLIENT_ID", "GITHUB_OAUTH_SECRET", "GITHUB_TOKEN"] },
  { id: "cron", label: "Cron", keys: ["CRON_PUBLIC_KEY", "JARVIS_API_KEY"] },
  { id: "dev", label: "Dev", keys: ["DEV_NO_AUTH_UNTIL"] },
];

function UsageCard() {
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  useEffect(() => {
    apiFetch("/api/usage")
      .then((r) => r.json())
      .then((d) => {
        if (typeof d.used === "number" && typeof d.quota === "number") {
          setUsage({ used: d.used, quota: d.quota });
        }
      })
      .catch(() => {});
  }, []);
  if (!usage) return null;
  const pct = Math.min(100, Math.round((usage.used / usage.quota) * 100));
  const left = usage.quota - usage.used;
  return (
    <Card>
      <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
        <span className="label-caps text-muted-foreground">AI Usage Telemetry</span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-score-high" />
          <span className="label-caps text-score-high">Live</span>
        </span>
      </div>
      <div className="mt-5">
        <p className="flex items-baseline gap-1.5">
          <span className="font-mono text-3xl font-semibold leading-none text-foreground">
            {usage.used}
          </span>
          <span className="font-mono text-sm text-muted-foreground">
            / {usage.quota}
          </span>
        </p>
        <p className="label-caps mt-2 text-muted-foreground">
          AI calls used · last 24 hours
        </p>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-2 font-mono text-xs text-muted-foreground">
          {pct}% used · {left} calls remaining
        </p>
      </div>
    </Card>
  );
}

function AdminPasswordReset() {
  const [users, setUsers] = useState<{ id: string; email: string; isAdmin: boolean }[]>([]);
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch("/api/admin/reset-password")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.users)) setUsers(d.users);
      })
      .catch(() => {});
  }, []);

  // Not an admin (or endpoint unavailable) — hide the section.
  if (users.length === 0) return null;

  async function reset() {
    if (!email || newPassword.length < 10) {
      setStatus("Select a user and enter a password (min 10 characters).");
      return;
    }
    setSaving(true);
    setStatus("");
    try {
      const r = await apiFetch("/api/admin/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, newPassword }),
      });
      const d = await r.json();
      if (d.ok) {
        setStatus(`Password reset for ${d.email}.`);
        setNewPassword("");
      } else {
        setStatus(d.error || "Reset failed.");
      }
    } catch {
      setStatus("Reset failed — try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <span className="label-caps text-muted-foreground">Admin</span>
        <span className="label-caps text-score-high">Role: root admin</span>
      </div>
      <h3 className="mt-2 font-serif text-xl font-medium text-foreground">
        Reset user password
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        Admin only. Use this if someone (including you) is locked out — no email needed.
      </p>
      <div className="mt-4 grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="label-caps mb-1.5 block text-muted-foreground">
            Select user
          </label>
          <select
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input-paper min-h-[44px] flex-1"
          >
            <option value="">Select user…</option>
            {users.map((u) => (
              <option key={u.id} value={u.email}>
                {u.email}{u.isAdmin ? " (admin)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label-caps mb-1.5 block text-muted-foreground">
            New password
          </label>
          <div className="relative flex-1">
            <input
              type={showPassword ? "text" : "password"}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 10 chars)"
              className="input-paper min-h-[44px] w-full pr-11"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <span className="material-symbols text-[20px]">
                {showPassword ? "visibility_off" : "visibility"}
              </span>
            </button>
          </div>
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <button onClick={reset} disabled={saving} className="btn-primary min-h-[44px] shrink-0">
          {saving ? "Resetting…" : "Reset"}
        </button>
      </div>
      {status && <p className="mt-3 text-sm text-muted-foreground">{status}</p>}
    </Card>
  );
}

function EmailTest() {
  const [to, setTo] = useState("");
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);

  async function send() {
    if (!to.trim()) {
      setStatus("Enter an email address.");
      return;
    }
    setSending(true);
    setStatus("");
    try {
      const r = await apiFetch("/api/admin/test-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: to.trim() }),
      });
      const d = await r.json();
      if (d.ok) {
        setStatus("Test email sent — check the inbox (and spam).");
      } else {
        setStatus(`Failed: ${d.error || "unknown error"}`);
      }
    } catch {
      setStatus("Failed — try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-3">
        <span className="label-caps text-muted-foreground">Admin</span>
        <span className="label-caps text-muted-foreground">Email delivery</span>
      </div>
      <h3 className="mt-2 font-serif text-xl font-medium text-foreground">
        Test email delivery
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        Verify your Resend setup. Note: the default sender only delivers to your
        Resend account&apos;s own email — use a verified domain for anything else.
      </p>
      <div className="mt-4 flex flex-1 flex-col gap-3 sm:flex-row">
        <div className="flex-1">
          <label className="label-caps mb-1.5 block text-muted-foreground">
            Recipient
          </label>
          <input
            type="email"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="you@example.com"
            className="input-paper min-h-[44px] flex-1"
          />
        </div>
        <div className="flex items-end">
          <button onClick={send} disabled={sending} className="btn-primary min-h-[44px] shrink-0">
            {sending ? "Sending…" : "Send test"}
          </button>
        </div>
      </div>
      {status && <p className="mt-3 text-sm text-muted-foreground">{status}</p>}
    </Card>
  );
}

export default function SettingsPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<SettingStatus[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [deleteKey, setDeleteKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await apiFetch("/api/settings");
      const data = await res.json();
      if (!res.ok) {
        setLoadError(data.error || "Could not load settings.");
        setSettings([]);
      } else {
        setLoadError("");
        setSettings(data.settings ?? []);
      }
    } catch {
      setLoadError("Could not load settings. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const modelSetting = settings.find((s) => s.key === "MEGAHAI_MODEL");
  const modelMissing =
    !!modelSetting && !modelSetting.configured && !modelSetting.fromEnv;

  async function save(key: string, explicit?: string) {
    setSaving(key);
    try {
      const res = await apiFetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, value: explicit ?? values[key] ?? "" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed.");
      setSettings(data.settings ?? []);
      setValues((v) => ({ ...v, [key]: "" }));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(null);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-[1280px] px-4 py-8 md:px-8">
        <LoadingState label="Loading settings…" />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1280px] px-4 py-8 md:px-8">
      {/* Eyebrow row + return control */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="label-caps text-primary">SYS_CONFIG</span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-score-high" />
            <span className="label-caps text-score-high">Encrypted at rest</span>
          </span>
        </div>
        <button
          onClick={() => {
            // Back to wherever settings was opened from (Refine, Design, …),
            // so in-progress work isn't lost. Falls back to Hunter.
            let target = "/";
            try {
              const last = sessionStorage.getItem("lastAppPath");
              if (last && last.startsWith("/") && !last.startsWith("//")) target = last;
            } catch {
              /* ignore */
            }
            router.push(target);
          }}
          aria-label="Close settings"
          title="Close settings"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <span className="material-symbols text-[22px]">close</span>
        </button>
      </div>

      {/* Hero: title + intro + tour, beside the usage telemetry panel */}
      <div className="mt-4 grid items-start gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <h1 className="font-serif text-4xl font-medium tracking-tight text-foreground md:text-5xl">
            System Settings &amp; Encryption Vault
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
            API keys and secrets for the app. Values are encrypted before they touch
            the database — they&apos;re never shown back. A value saved here
            overrides the matching environment variable; an empty field falls
            back to it.
          </p>
        </div>
        <div className="lg:col-span-2">
          <UsageCard />
        </div>
      </div>

      {/* 01 — Key vault */}
      <div className="mt-10 flex items-baseline justify-between gap-3 border-b border-border pb-3">
        <h2 className="font-serif text-2xl font-medium text-foreground">
          <span className="mr-2 font-mono text-sm text-primary">01 //</span>
          Cryptographic Key Vault
        </h2>
      </div>

      {modelMissing && (
        <div className="mt-5 flex items-start gap-2 rounded-md border border-score-medium/40 bg-score-medium/10 px-4 py-3 text-sm text-score-medium">
          <span className="material-symbols mt-0.5 text-[18px]">warning</span>
          <span>
            MegahAI Model is empty — auto routing picks the best available
            model. Pin one in the AI section below if you want a specific model.
          </span>
        </div>
      )}

      {loadError && (
        <div className="mt-5 rounded-md border border-score-low/40 bg-score-low/10 p-4 text-sm text-foreground">
          <p className="font-medium">Could not load settings</p>
          <p className="mt-1 text-muted-foreground">{loadError}</p>
        </div>
      )}

      {SETTING_GROUPS.map((g) => {
        const rows = settings.filter((s) => g.keys.includes(s.key));
        if (rows.length === 0) return null;
        return (
          <div key={g.id} className="mt-8 first:mt-5">
            <Expander
              title={
                <span className="label-caps text-muted-foreground">
                  {g.label} · {rows.length} key{rows.length === 1 ? "" : "s"}
                </span>
              }
              defaultOpen={g.id === "ai"}
            >
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {rows.map((s) => (
                  <Card key={s.key} className="flex flex-col">
            <div className="flex items-start justify-between gap-3">
              <span className="label-caps break-all text-muted-foreground">{s.key}</span>
              {s.fromEnv ? (
                <span className="pill shrink-0 bg-score-high/15 text-score-high">
                  From env
                </span>
              ) : s.configured ? (
                <span className="pill shrink-0 bg-score-high/15 text-score-high">
                  Set
                </span>
              ) : (
                <span className="pill shrink-0 bg-score-medium/15 text-score-medium">
                  Not set
                </span>
              )}
            </div>
            <h3 className="mt-2 font-serif text-xl font-medium text-foreground">
              {s.label}
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.hint}</p>

            <div className="mt-4 flex-1">
              {s.fromEnv && !s.configured && (
                <p className="mb-2 text-xs text-muted-foreground">
                  Currently from env var — save a value here to override it.
                </p>
              )}
              <div className="relative">
                {s.multiline ? (
                  <textarea
                    value={values[s.key] ?? ""}
                    onChange={(e) =>
                      setValues((v) => ({ ...v, [s.key]: e.target.value }))
                    }
                    placeholder={
                      s.configured ? "•••••••• (enter new value)" : `Enter ${s.label.toLowerCase()}`
                    }
                    className="input-paper min-h-[120px] font-mono text-[13px]"
                    autoComplete="off"
                    spellCheck={false}
                    rows={5}
                  />
                ) : (
                  <input
                    type={s.secret && !show[s.key] ? "password" : "text"}
                    value={values[s.key] ?? ""}
                    onChange={(e) =>
                      setValues((v) => ({ ...v, [s.key]: e.target.value }))
                    }
                    placeholder={
                      s.configured ? "•••••••• (enter new value)" : `Enter ${s.label.toLowerCase()}`
                    }
                    className="input-paper pr-11 font-mono text-[13px]"
                    autoComplete="off"
                    spellCheck={false}
                  />
                )}
                {s.secret && (
                  <button
                    type="button"
                    onClick={() => setShow((p) => ({ ...p, [s.key]: !p[s.key] }))}
                    aria-label={show[s.key] ? "Hide" : "Show"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  >
                    <span className="material-symbols text-[20px]">
                      {show[s.key] ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => save(s.key)}
                disabled={saving === s.key || !(values[s.key] ?? "").trim()}
                className="btn-secondary shrink-0"
              >
                {saving === s.key ? "Saving…" : s.configured ? "Replace" : "Save"}
              </button>
              {s.configured && (
                <button
                  onClick={() => setDeleteKey(s.key)}
                  disabled={saving === s.key}
                  className="btn-ghost shrink-0"
                  title="Remove this key"
                >
                  <span className="material-symbols text-[18px]">delete</span>
                </button>
              )}
            </div>
            {s.fromEnv && !s.configured && (
              <p className="mt-3 font-mono text-xs text-muted-foreground">
                Managed via environment variable — save a value above to override it.
              </p>
            )}
                  </Card>
                ))}
              </div>
            </Expander>
          </div>
        );
      })}

      {deleteKey && (
        <ConfirmDialog
          title={`Remove ${settings.find((s) => s.key === deleteKey)?.label ?? deleteKey}?`}
          message="The app will fall back to the environment variable."
          confirmLabel="Remove key"
          onConfirm={() => {
            const key = deleteKey;
            setDeleteKey(null);
            setValues((v) => ({ ...v, [key]: "" }));
            void save(key, "");
          }}
          onCancel={() => setDeleteKey(null)}
        />
      )}

      <p className="mt-6 text-xs text-muted-foreground">
        Values are AES-256-GCM encrypted in the database. The database value wins over the environment variable.
      </p>

      {/* 02 — Security administration & diagnostics */}
      <div className="mt-10 flex items-baseline justify-between gap-3 border-b border-border pb-3">
        <h2 className="font-serif text-2xl font-medium text-foreground">
          <span className="mr-2 font-mono text-sm text-primary">02 //</span>
          Security Administration &amp; Diagnostics
        </h2>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AdminPasswordReset />
        <EmailTest />
      </div>
    </main>
  );
}
