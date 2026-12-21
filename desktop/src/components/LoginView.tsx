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
import { toast } from "sonner";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { SUPPORTED_CURRENCIES } from "@/lib/settings";
import { SUPPORTED_LANGUAGES, useI18n } from "@/lib/i18n";
import { IvyIcon } from "@/components/IvyIcon";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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
  const { lang, setLanguage, t } = useI18n();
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
      const msg =
        err instanceof Error
          ? err.message
          : t("login.offlineInitError");
      setError(msg);
      toast.error(msg);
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
        toast.error(authError.message);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("login.signInError");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoadingCloud(false);
    }
  }

  const busy = startingOffline !== null || loadingCloud;

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-background text-foreground">
      <Card className="w-full max-w-lg rounded-3xl shadow-2xl animate-in fade-in-0 zoom-in-95 duration-200">
        <CardContent className="p-8 space-y-6">
          {/* Quick Language Switcher */}
          <div className="flex justify-end">
            <div className="inline-flex rounded-xl border border-border bg-secondary/60 p-0.5">
              {SUPPORTED_LANGUAGES.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLanguage(item.code)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                    lang === item.code
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {item.code.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* Brand Header (matches Android OnboardingSplashLogin) */}
          <div className="flex flex-col items-center text-center">
            <div className="size-16 rounded-2xl flex items-center justify-center bg-gradient-to-br from-primary to-income text-primary-foreground shadow-lg mb-4">
              <IvyIcon name="account" className="size-9" fallback="account" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">My Ivy Wallet</h1>
            <p className="text-xs text-muted-foreground mt-1">
              {t("login.tagline")}
            </p>
          </div>

          {/* Primary Card: Offline Account */}
          <div className="rounded-2xl border border-border bg-secondary/40 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="size-9 rounded-xl bg-primary/15 flex items-center justify-center text-primary shrink-0">
                <HardDrive className="size-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  {t("login.offlineTitle")}
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                  {t("login.offlineDesc")}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="onboard-name">{t("login.displayName")}</Label>
                <Input
                  id="onboard-name"
                  type="text"
                  disabled={busy}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t("login.displayNamePlaceholder")}
                />
              </div>

              <div className="space-y-1">
                <Label>{t("login.defaultCurrency")}</Label>
                <Select
                  disabled={busy}
                  value={defaultCurrency}
                  onValueChange={setDefaultCurrency}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.code} ({c.symbol})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-muted-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={busy}
                checked={seedStarterData}
                onChange={(e) => setSeedStarterData(e.target.checked)}
                className="size-4 accent-primary"
              />
              <span>{t("login.seedStarter")}</span>
            </label>

            <div className="space-y-2.5 pt-1">
              <Button
                type="button"
                size="lg"
                disabled={busy}
                onClick={() => void handleStartOffline(false)}
                className="w-full"
              >
                {startingOffline === "fresh" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ArrowRight className="size-4" />
                )}
                {t("login.startOffline")}
              </Button>

              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => void handleStartOffline(true)}
                className="w-full border-income/50 bg-income/10 text-income hover:bg-income/20 hover:text-income text-xs"
              >
                {startingOffline === "import" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <UploadCloud className="size-4" />
                )}
                {t("login.importBackup")}
              </Button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
              {error}
            </div>
          )}

          {/* Secondary Collapsible: Optional Supabase Cloud Login */}
          <div className="space-y-4">
            <Separator />
            <button
              type="button"
              disabled={busy}
              onClick={() => setCloudExpanded((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Cloud className="size-4 text-income" />
                {t("login.orCloudLogin")}
              </span>
              {cloudExpanded ? (
                <ChevronUp className="size-4" />
              ) : (
                <ChevronDown className="size-4" />
              )}
            </button>

            {cloudExpanded && (
              <div className="space-y-3 animate-in fade-in-0 duration-150">
                {!isSupabaseConfigured ? (
                  <div className="rounded-xl border border-border bg-secondary/40 px-3.5 py-3 text-xs text-muted-foreground">
                    {t("login.supabaseNotConfigured")}
                  </div>
                ) : (
                  <form onSubmit={handleCloudSubmit} className="space-y-3">
                    <div className="space-y-1">
                      <Label htmlFor="login-email">{t("login.emailLabel")}</Label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                        <Input
                          id="login-email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="pl-10"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="login-password">{t("login.passwordLabel")}</Label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                        <Input
                          id="login-password"
                          type="password"
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="pl-10"
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      className="w-full border-primary/40 bg-primary/15 text-primary hover:bg-primary/25 hover:text-primary"
                    >
                      {loadingCloud && (
                        <Loader2 className="size-3.5 animate-spin" />
                      )}
                      {t("login.signInCloud")}
                    </Button>
                  </form>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
