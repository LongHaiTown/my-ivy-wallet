import { useState, type FormEvent } from "react";
import {
  Loader2,
  Lock,
  Mail,
  HardDrive,
  UploadCloud,
  Cloud,
  ChevronDown,
  ChevronUp,
  ArrowRight,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { SUPPORTED_CURRENCIES } from "@/lib/settings";
import { IvyIcon } from "@/components/IvyIcon";

export interface OfflineOnboardingOptions {
  displayName: string;
  defaultCurrency: string;
  seedStarterData: boolean;
  openImportImmediately: boolean;
}

interface Props {
  onContinueOffline: (options: OfflineOnboardingOptions) => Promise<void>;
}

export function LoginView({ onContinueOffline }: Props) {
  const [displayName, setDisplayName] = useState("");
  const [defaultCurrency, setDefaultCurrency] = useState("VND");
  const [seedStarterData, setSeedStarterData] = useState(true);
  const [startingOffline, setStartingOffline] = useState<
    "fresh" | "import" | null
  >(null);

  const [cloudExpanded, setCloudExpanded] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStartOffline(openImportImmediately: boolean) {
    setError(null);
    setStartingOffline(openImportImmediately ? "import" : "fresh");
    try {
      await onContinueOffline({
        displayName: displayName.trim(),
        defaultCurrency,
        seedStarterData: openImportImmediately ? false : seedStarterData,
        openImportImmediately,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể khởi tạo dữ liệu Offline trên PC."
      );
      setStartingOffline(null);
    }
  }

  async function handleCloudSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isSupabaseConfigured) return;
    setError(null);
    setLoadingCloud(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) {
        setError(authError.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đăng nhập thất bại.");
    } finally {
      setLoadingCloud(false);
    }
  }

  const busy = startingOffline !== null || loadingCloud;

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-app)] text-[var(--text-primary)]">
      <div className="w-full max-w-lg rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-2xl space-y-6">
        {/* Brand Header (matches Android OnboardingSplashLogin) */}
        <div className="flex flex-col items-center text-center">
          <div
            className="h-16 w-16 rounded-2xl flex items-center justify-center text-white shadow-lg mb-4"
            style={{
              background: "linear-gradient(135deg, #5C3DF5 0%, #12B880 100%)",
            }}
          >
            <IvyIcon name="account" className="h-9 w-9" fallback="account" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">My Ivy Wallet</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Trình quản lý tài chính cá nhân Offline-First • Tùy chọn đồng bộ Supabase
          </p>
        </div>

        {/* Primary Card: Offline Account (like Android Onboarding) */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#5C3DF5]/15 flex items-center justify-center text-[#5C3DF5] dark:text-[#9987F5] shrink-0">
              <HardDrive className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Tài khoản Offline (Mặc định)
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                Dữ liệu của bạn được lưu cục bộ ngay trên PC (IndexedDB) — không bắt buộc đăng nhập hay kết nối mạng. Bạn có thể kết nối Supabase Sync bất kỳ lúc nào trong <strong>Cài đặt</strong>.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Tên hiển thị (tùy chọn)
              </label>
              <input
                type="text"
                disabled={busy}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ví dụ: LongHaiTown"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[#5C3DF5] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Tiền tệ mặc định
              </label>
              <select
                disabled={busy}
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[#5C3DF5] focus:outline-none"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              disabled={busy}
              checked={seedStarterData}
              onChange={(e) => setSeedStarterData(e.target.checked)}
              className="h-4 w-4 accent-[#5C3DF5]"
            />
            <span>
              Tạo sẵn tài khoản &amp; danh mục mẫu cơ bản (Tiền mặt, Ngân hàng, Ăn uống...)
            </span>
          </label>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartOffline(false)}
              className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 px-4 text-sm font-bold text-white transition cursor-pointer disabled:opacity-60 shadow-md"
              style={{
                background: "linear-gradient(135deg, #5C3DF5 0%, #7B62F5 100%)",
              }}
            >
              {startingOffline === "fresh" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowRight className="h-4 w-4" />
              )}
              Bắt đầu với Tài khoản Offline
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartOffline(true)}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#12B880]/50 bg-[#12B880]/10 hover:bg-[#12B880]/20 py-2.5 px-4 text-xs font-bold text-[#12B880] transition cursor-pointer disabled:opacity-60"
            >
              {startingOffline === "import" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UploadCloud className="h-4 w-4" />
              )}
              Nhập file Backup (.zip, .json, .csv)
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-[#F53D3D]/30 bg-[#F53D3D]/10 px-3.5 py-2.5 text-xs text-[#F56262]">
            {error}
          </div>
        )}

        {/* Secondary Collapsible: Optional Supabase Cloud Login */}
        <div className="border-t border-[var(--border-subtle)] pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={() => setCloudExpanded((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Cloud className="h-4 w-4 text-[#12B880]" />
              Hoặc đăng nhập Supabase Cloud (Tùy chọn)
            </span>
            {cloudExpanded ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>

          {cloudExpanded && (
            <div className="mt-4 space-y-3">
              {!isSupabaseConfigured ? (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-3 text-xs text-[var(--text-muted)]">
                  Chưa cấu hình <code>VITE_SUPABASE_URL</code> và{" "}
                  <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> trong file{" "}
                  <code>desktop/.env</code>. Bạn vẫn sử dụng bình thường ở chế độ Offline.
                </div>
              ) : (
                <form onSubmit={handleCloudSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      Email tài khoản Supabase
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] pl-10 pr-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-[#5C3DF5] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      Mật khẩu
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] pl-10 pr-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-[#5C3DF5] focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#5C3DF5]/40 bg-[#5C3DF5]/15 hover:bg-[#5C3DF5]/25 py-2 text-xs font-bold text-[#7B62F5] dark:text-[#9987F5] transition cursor-pointer disabled:opacity-60"
                  >
                    {loadingCloud && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Đăng nhập &amp; Đồng bộ Cloud
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
