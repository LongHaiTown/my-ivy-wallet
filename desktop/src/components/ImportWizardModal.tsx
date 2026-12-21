import { useMemo, useState, type DragEvent } from "react";
import {
  UploadCloud,
  FileArchive,
  FileJson,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  ChevronDown,
  ChevronUp,
  ArrowRight,
} from "lucide-react";
import type { Tables } from "@/types/database.types";
import type { CloudTableCounts } from "@/lib/queries";
import { useSettings } from "@/lib/settings";
import { useI18n, type TranslationKey } from "@/lib/i18n";
import { formatDateTimeVi, formatDisplayAmount } from "@/lib/format";
import { exportBackupJson } from "@/lib/export";
import {
  executeImport,
  parseAndPrepareImport,
  pickAndReadImportFile,
  readImportFileObject,
  type ImportExecutionResult,
  type ImportFormat,
  type ImportMode,
  type ImportProgress,
} from "@/lib/import";
import { Button } from "@/components/ui/button";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  existingAccounts: Tables<"accounts">[];
  existingCategories: Tables<"categories">[];
  existingTags: Tables<"tags">[];
  onClose: () => void;
  onImported: () => Promise<void>;
}

const FORMAT_BADGE: Record<
  ImportFormat,
  { label?: string; labelKey?: TranslationKey; variant: BadgeProps["variant"] }
> = {
  ANDROID_BACKUP_JSON: {
    label: "Ivy Android Backup (.zip / .json)",
    variant: "income",
  },
  DESKTOP_CLOUD_JSON: {
    label: "Desktop Cloud Backup (.json)",
    variant: "default",
  },
  CSV_IVY_ANDROID: {
    labelKey: "import.formatCsvAndroid",
    variant: "transfer",
  },
  CSV_DESKTOP: {
    labelKey: "import.formatCsvDesktop",
    variant: "warning",
  },
};

const COUNT_LABELS: { key: keyof CloudTableCounts; labelKey: TranslationKey }[] = [
  { key: "transactions", labelKey: "table.transactions" },
  { key: "accounts", labelKey: "table.accounts" },
  { key: "categories", labelKey: "table.categories" },
  { key: "budgets", labelKey: "table.budgets" },
  { key: "tags", labelKey: "table.tags" },
  { key: "tags_association", labelKey: "table.tags_association" },
  { key: "planned_payment_rules", labelKey: "table.planned_payment_rules" },
  { key: "loans", labelKey: "table.loans" },
  { key: "loan_records", labelKey: "table.loan_records" },
  { key: "exchange_rates", labelKey: "table.exchange_rates" },
];

export function ImportWizardModal({
  open,
  existingAccounts,
  existingCategories,
  existingTags,
  onClose,
  onImported,
}: Props) {
  const {
    settings: { defaultCurrency, hideBalance },
  } = useSettings();
  const { lang, locale, t } = useI18n();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [dragging, setDragging] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [rawFile, setRawFile] = useState<{
    fileName: string;
    content: string;
  } | null>(null);

  const [mode, setMode] = useState<ImportMode>("merge");
  const [mergeByName, setMergeByName] = useState(true);
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);
  const [backingUpBeforeReplace, setBackingUpBeforeReplace] = useState(false);
  const [showSkippedDetails, setShowSkippedDetails] = useState(false);

  const [progress, setProgress] = useState<ImportProgress>({
    percent: 0,
    stage: t("import.preparing"),
  });
  const [result, setResult] = useState<ImportExecutionResult | null>(null);
  const [finishing, setFinishing] = useState(false);

  const previewState = useMemo(() => {
    if (!rawFile) return { preview: null, error: null as string | null };
    try {
      const preview = parseAndPrepareImport(
        rawFile.fileName,
        rawFile.content,
        {
          accounts: existingAccounts,
          categories: existingCategories,
          tags: existingTags,
        },
        {
          mode,
          mergeByName,
          defaultCurrency,
        }
      );
      return { preview, error: null as string | null };
    } catch (err) {
      return {
        preview: null,
        error:
          err instanceof Error ? err.message : t("import.parseError"),
      };
    }
  }, [
    rawFile,
    existingAccounts,
    existingCategories,
    existingTags,
    mode,
    mergeByName,
    defaultCurrency,
    t,
  ]);

  function resetWizard() {
    setStep(1);
    setRawFile(null);
    setParseError(null);
    setMode("merge");
    setMergeByName(true);
    setReplaceConfirmed(false);
    setShowSkippedDetails(false);
    setResult(null);
    setProgress({ percent: 0, stage: t("import.preparing") });
  }

  function handleClose() {
    if (step === 3 || finishing) return;
    resetWizard();
    onClose();
  }

  function processLoadedFile(loaded: { fileName: string; content: string }) {
    try {
      parseAndPrepareImport(
        loaded.fileName,
        loaded.content,
        {
          accounts: existingAccounts,
          categories: existingCategories,
          tags: existingTags,
        },
        {
          mode: "merge",
          mergeByName: true,
          defaultCurrency,
        }
      );
      setRawFile(loaded);
      setParseError(null);
      setMode("merge");
      setReplaceConfirmed(false);
      setStep(2);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : t("import.parseError")
      );
    }
  }

  async function handlePickFile() {
    setParseError(null);
    setReadingFile(true);
    try {
      const loaded = await pickAndReadImportFile();
      if (!loaded) return;
      processLoadedFile(loaded);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : t("import.readError")
      );
    } finally {
      setReadingFile(false);
    }
  }

  async function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    setParseError(null);
    setReadingFile(true);
    try {
      const loaded = await readImportFileObject(file);
      processLoadedFile(loaded);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : t("import.dropError")
      );
    } finally {
      setReadingFile(false);
    }
  }

  async function handleBackupFirst() {
    setBackingUpBeforeReplace(true);
    try {
      await exportBackupJson();
    } finally {
      setBackingUpBeforeReplace(false);
    }
  }

  async function handleStartImport() {
    if (!previewState.preview) return;
    if (mode === "replace" && !replaceConfirmed) return;
    setStep(3);
    setProgress({ percent: 2, stage: t("import.starting") });
    const execRes = await executeImport(previewState.preview, mode, setProgress);
    setResult(execRes);
    setStep(4);
  }

  async function handleDone() {
    setFinishing(true);
    try {
      await onImported();
    } finally {
      setFinishing(false);
      resetWizard();
      onClose();
    }
  }

  const preview = previewState.preview;
  const activeError = parseError ?? previewState.error;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) handleClose();
      }}
    >
      <DialogContent
        showCloseButton={step !== 3 && !finishing}
        className="max-w-3xl max-h-[90vh] overflow-y-auto space-y-1"
      >
        <DialogHeader>
          <DialogTitle className="text-lg">{t("import.title")}</DialogTitle>
          <DialogDescription>
            {t("import.stepLabel", {
              step,
              desc:
                step === 1
                  ? t("import.step1Desc")
                  : step === 2
                    ? t("import.step2Desc")
                    : step === 3
                      ? t("import.step3Desc")
                      : t("import.step4Desc"),
            })}
          </DialogDescription>
        </DialogHeader>

        {/* Stepper Bar */}
        <div className="grid grid-cols-4 gap-2 pt-1">
          {[
            { n: 1, label: t("import.stepper1") },
            { n: 2, label: t("import.stepper2") },
            { n: 3, label: t("import.stepper3") },
            { n: 4, label: t("import.stepper4") },
          ].map((s) => (
            <div
              key={s.n}
              className={cn(
                "rounded-xl px-3 py-1.5 text-center text-[11px] font-bold border transition-colors",
                step === s.n
                  ? "border-primary bg-primary/15 text-primary"
                  : step > s.n
                    ? "border-income/40 bg-income/10 text-income"
                    : "border-border bg-secondary/40 text-muted-foreground"
              )}
            >
              {s.label}
            </div>
          ))}
        </div>

        {/* STEP 1: Pick or Drop File */}
        {step === 1 && (
          <div className="space-y-4 pt-2">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => void handleDrop(e)}
              className={cn(
                "rounded-2xl border-2 border-dashed p-8 text-center transition-colors",
                dragging
                  ? "border-primary bg-primary/10"
                  : "border-border bg-secondary/30"
              )}
            >
              <UploadCloud className="size-10 mx-auto text-primary mb-3" />
              <div className="text-sm font-bold text-foreground">
                {t("import.dropTitle")}
              </div>
              <p className="text-xs text-muted-foreground mt-1 mb-4">
                {t("import.dropDesc")}
              </p>
              <Button
                type="button"
                disabled={readingFile}
                onClick={() => void handlePickFile()}
              >
                {readingFile ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <UploadCloud className="size-4" />
                )}
                {t("import.pickButton")}
              </Button>
            </div>

            {activeError && (
              <div className="rounded-xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-xs text-destructive">
                {activeError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border border-border bg-secondary/40 p-3.5 space-y-1">
                <div className="flex items-center gap-2 font-bold text-income">
                  <FileArchive className="size-4" />
                  <span>{t("import.cardZipTitle")}</span>
                </div>
                <p className="text-muted-foreground">
                  {t("import.cardZipDesc")}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-secondary/40 p-3.5 space-y-1">
                <div className="flex items-center gap-2 font-bold text-primary">
                  <FileJson className="size-4" />
                  <span>{t("import.cardJsonTitle")}</span>
                </div>
                <p className="text-muted-foreground">
                  {t("import.cardJsonDesc")}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-secondary/40 p-3.5 space-y-1">
                <div className="flex items-center gap-2 font-bold text-transfer">
                  <FileSpreadsheet className="size-4" />
                  <span>{t("import.cardCsvTitle")}</span>
                </div>
                <p className="text-muted-foreground">
                  {t("import.cardCsvDesc")}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Dry-run Preview & Mode Configuration */}
        {step === 2 && preview && (
          <div className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-secondary/40 px-4 py-3">
              <div className="text-xs">
                <span className="text-muted-foreground">
                  {t("import.fileLabel")}{" "}
                </span>
                <strong className="text-foreground">{preview.fileName}</strong>
              </div>
              <Badge variant={FORMAT_BADGE[preview.detectedFormat].variant}>
                {FORMAT_BADGE[preview.detectedFormat].labelKey
                  ? t(FORMAT_BADGE[preview.detectedFormat].labelKey!)
                  : FORMAT_BADGE[preview.detectedFormat].label}
              </Badge>
            </div>

            {/* Table counts */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {COUNT_LABELS.map(({ key, labelKey }) => (
                <div
                  key={key}
                  className="rounded-xl border border-border bg-secondary/30 px-3 py-2"
                >
                  <div className="text-[10px] text-muted-foreground">
                    {t(labelKey)}
                  </div>
                  <div className="font-mono text-sm font-bold tabular-nums text-foreground">
                    {preview.counts[key].toLocaleString(locale)}
                  </div>
                </div>
              ))}
            </div>

            {(preview.newEntities.accounts > 0 ||
              preview.newEntities.categories > 0 ||
              preview.newEntities.tags > 0) && (
              <div className="rounded-xl border border-transfer/35 bg-transfer/10 px-4 py-2.5 text-xs text-transfer">
                {t("import.csvWillCreate", {
                  accounts: preview.newEntities.accounts,
                  categories: preview.newEntities.categories,
                  tags: preview.newEntities.tags,
                })}
              </div>
            )}

            {/* Warnings */}
            {preview.warnings.length > 0 && (
              <div className="rounded-xl border border-warning/40 bg-warning/10 p-3.5 space-y-1.5">
                {preview.warnings.map((w) => (
                  <div
                    key={w.code}
                    className="flex items-start gap-2 text-xs text-warning"
                  >
                    <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                    <span>{w.message}</span>
                  </div>
                ))}
                {preview.skippedRows.length > 0 && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowSkippedDetails((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-foreground hover:underline cursor-pointer"
                    >
                      {showSkippedDetails ? (
                        <ChevronUp className="size-3.5" />
                      ) : (
                        <ChevronDown className="size-3.5" />
                      )}
                      {showSkippedDetails
                        ? t("import.hideSkipped")
                        : t("import.showSkipped", {
                            count: preview.skippedRows.length,
                          })}
                    </button>
                    {showSkippedDetails && (
                      <div className="mt-2 max-h-32 overflow-y-auto rounded-lg border border-border bg-card p-2 text-[11px] space-y-1">
                        {preview.skippedRows.slice(0, 50).map((sr, idx) => (
                          <div
                            key={`${sr.table}-${idx}`}
                            className="text-muted-foreground"
                          >
                            <code>{sr.table}</code> ({sr.identifier}):{" "}
                            {sr.reason}
                          </div>
                        ))}
                        {preview.skippedRows.length > 50 && (
                          <div className="text-muted-foreground">
                            {t("import.moreSkipped", {
                              count: preview.skippedRows.length - 50,
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Mode Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setMode("merge");
                  setReplaceConfirmed(false);
                }}
                className={cn(
                  "rounded-xl border p-3.5 text-left transition-colors cursor-pointer",
                  mode === "merge"
                    ? "border-income bg-income/10"
                    : "border-border bg-secondary/40 hover:border-foreground/30"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-foreground">
                    {t("import.modeMergeTitle")}
                  </span>
                  <Badge variant="income">{t("import.modeMergeBadge")}</Badge>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {t("import.modeMergeDesc")}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode("replace")}
                className={cn(
                  "rounded-xl border p-3.5 text-left transition-colors cursor-pointer",
                  mode === "replace"
                    ? "border-destructive bg-destructive/10"
                    : "border-border bg-secondary/40 hover:border-foreground/30"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-foreground">
                    {t("import.modeReplaceTitle")}
                  </span>
                  <Badge variant="destructive">
                    {t("import.modeReplaceBadge")}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {t("import.modeReplaceDesc")}
                </p>
              </button>
            </div>

            {mode === "merge" &&
              (preview.detectedFormat === "ANDROID_BACKUP_JSON" ||
                preview.detectedFormat === "DESKTOP_CLOUD_JSON") && (
                <label className="flex items-center gap-2.5 rounded-xl border border-border bg-secondary/30 px-3.5 py-2.5 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mergeByName}
                    onChange={(e) => setMergeByName(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  <span>{t("import.mergeByNameLabel")}</span>
                </label>
              )}

            {mode === "replace" && (
              <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs text-destructive font-medium">
                    {t("import.replaceWarn")}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={backingUpBeforeReplace}
                    onClick={() => void handleBackupFirst()}
                    className="border-primary/40 text-primary shrink-0"
                  >
                    {backingUpBeforeReplace ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Download className="size-3.5" />
                    )}
                    {t("import.backupFirstBtn")}
                  </Button>
                </div>
                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replaceConfirmed}
                    onChange={(e) => setReplaceConfirmed(e.target.checked)}
                    className="size-4 accent-destructive"
                  />
                  <span>{t("import.replaceConfirmLabel")}</span>
                </label>
              </div>
            )}

            {/* Sample 10 Transactions */}
            {preview.sampleTransactions.length > 0 && (
              <div className="rounded-xl border border-border overflow-hidden">
                <div className="bg-secondary/60 px-3 py-2 text-[11px] font-bold text-foreground/85">
                  {t("import.sampleHeader")}
                </div>
                <div className="max-h-48 overflow-y-auto">
                  <Table className="text-xs">
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="h-8 text-[11px]">
                          {t("overview.colTime")}
                        </TableHead>
                        <TableHead className="h-8 text-[11px]">
                          {t("overview.colContent")}
                        </TableHead>
                        <TableHead className="h-8 text-[11px]">
                          {t("overview.colAccount")}
                        </TableHead>
                        <TableHead className="h-8 text-[11px] text-right">
                          {t("overview.colAmount")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.sampleTransactions.map((tx, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="py-1.5 text-muted-foreground whitespace-nowrap">
                            {formatDateTimeVi(tx.dateTime, lang)}
                          </TableCell>
                          <TableCell className="py-1.5 font-medium text-foreground">
                            {tx.title}
                          </TableCell>
                          <TableCell className="py-1.5 text-muted-foreground">
                            {tx.accountName}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "py-1.5 text-right font-mono font-bold tabular-nums whitespace-nowrap",
                              tx.type === "INCOME"
                                ? "text-income"
                                : tx.type === "EXPENSE"
                                  ? "text-expense"
                                  : "text-transfer"
                            )}
                          >
                            {formatDisplayAmount(
                              tx.amount,
                              defaultCurrency,
                              hideBalance,
                              lang
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setStep(1);
                  setRawFile(null);
                  setParseError(null);
                }}
              >
                {t("import.chooseAnother")}
              </Button>
              <Button
                type="button"
                variant="income"
                disabled={mode === "replace" && !replaceConfirmed}
                onClick={() => void handleStartImport()}
              >
                {t("import.startImport")}
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3: Progress */}
        {step === 3 && (
          <div className="py-10 space-y-4 text-center">
            <Loader2 className="size-10 animate-spin text-primary mx-auto" />
            <div className="text-sm font-bold text-foreground">
              {progress.stage}
            </div>
            <div className="mx-auto max-w-md h-3 rounded-full bg-secondary overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-income transition-all duration-300"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
            <div className="font-mono text-xs font-bold text-muted-foreground tabular-nums">
              {progress.percent}%
            </div>
          </div>
        )}

        {/* STEP 4: Result */}
        {step === 4 && result && (
          <div className="space-y-4 pt-2">
            <div
              className={cn(
                "flex items-center gap-3 rounded-2xl border p-4",
                result.ok
                  ? "border-income/40 bg-income/10 text-income"
                  : "border-warning/40 bg-warning/10 text-warning"
              )}
            >
              {result.ok ? (
                <CheckCircle2 className="size-6 shrink-0" />
              ) : (
                <AlertTriangle className="size-6 shrink-0" />
              )}
              <div className="text-xs space-y-0.5">
                <div className="text-sm font-bold">
                  {result.ok ? t("import.resultOk") : t("import.resultPartial")}
                </div>
                <div>
                  {t("import.resultSummary")}
                  {result.skippedCount > 0 &&
                    t("import.resultSkipped", { count: result.skippedCount })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {COUNT_LABELS.map(({ key, labelKey }) => (
                <div
                  key={key}
                  className="rounded-xl border border-border bg-secondary/30 px-3 py-2"
                >
                  <div className="text-[10px] text-muted-foreground">
                    {t(labelKey)}
                  </div>
                  <div className="font-mono text-sm font-bold tabular-nums text-foreground">
                    {result.importedCounts[key].toLocaleString(locale)}
                  </div>
                </div>
              ))}
            </div>

            {result.errors.length > 0 && (
              <div className="rounded-xl border border-destructive/35 bg-destructive/10 p-3 text-xs text-destructive space-y-1 max-h-36 overflow-y-auto">
                {result.errors.map((errMsg, idx) => (
                  <div key={idx}>• {errMsg}</div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button
                type="button"
                disabled={finishing}
                onClick={() => void handleDone()}
              >
                {finishing && <Loader2 className="size-3.5 animate-spin" />}
                {t("import.finishButton")}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
