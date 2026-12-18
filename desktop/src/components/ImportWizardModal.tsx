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
  X,
  ChevronDown,
  ChevronUp,
  ArrowRight,
} from "lucide-react";
import type { Tables } from "@/types/database.types";
import type { CloudTableCounts } from "@/lib/queries";
import { useSettings } from "@/lib/settings";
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

interface Props {
  open: boolean;
  existingAccounts: Tables<"accounts">[];
  existingCategories: Tables<"categories">[];
  existingTags: Tables<"tags">[];
  onClose: () => void;
  onImported: () => Promise<void>;
}

const FORMAT_BADGE: Record<ImportFormat, { label: string; color: string }> = {
  ANDROID_BACKUP_JSON: {
    label: "Ivy Android Backup (.zip / .json)",
    color: "#12B880",
  },
  DESKTOP_CLOUD_JSON: {
    label: "Desktop Cloud Backup (.json)",
    color: "#5C3DF5",
  },
  CSV_IVY_ANDROID: {
    label: "CSV Ivy Android (15 cột)",
    color: "#3193F5",
  },
  CSV_DESKTOP: {
    label: "CSV Desktop (11 cột)",
    color: "#F57A3D",
  },
};

const COUNT_LABELS: { key: keyof CloudTableCounts; label: string }[] = [
  { key: "transactions", label: "Giao dịch" },
  { key: "accounts", label: "Tài khoản" },
  { key: "categories", label: "Danh mục" },
  { key: "budgets", label: "Ngân sách" },
  { key: "tags", label: "Thẻ (Tags)" },
  { key: "tags_association", label: "Liên kết Tag" },
  { key: "planned_payment_rules", label: "Định kỳ" },
  { key: "loans", label: "Khoản vay" },
  { key: "loan_records", label: "Lịch sử vay" },
  { key: "exchange_rates", label: "Tỷ giá" },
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
    stage: "Đang chuẩn bị...",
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
          err instanceof Error
            ? err.message
            : "Không thể phân tích file sao lưu.",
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
  ]);

  if (!open) return null;

  function resetWizard() {
    setStep(1);
    setRawFile(null);
    setParseError(null);
    setMode("merge");
    setMergeByName(true);
    setReplaceConfirmed(false);
    setShowSkippedDetails(false);
    setResult(null);
    setProgress({ percent: 0, stage: "Đang chuẩn bị..." });
  }

  function handleClose() {
    if (step === 3 || finishing) return;
    resetWizard();
    onClose();
  }

  function processLoadedFile(loaded: { fileName: string; content: string }) {
    try {
      // Validate immediately on load so invalid files stay on step 1 with an error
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
        err instanceof Error
          ? err.message
          : "Không thể phân tích file được chọn."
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
        err instanceof Error ? err.message : "Không thể đọc file được chọn."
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
        err instanceof Error ? err.message : "Không thể đọc file kéo thả."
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
    setProgress({ percent: 2, stage: "Đang bắt đầu nhập dữ liệu..." });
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-3xl rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              Nhập &amp; Khôi phục dữ liệu
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Bước {step}/4 —{" "}
              {step === 1
                ? "Chọn file sao lưu hoặc CSV"
                : step === 2
                  ? "Xem trước & Kiểm tra khóa ngoại (Dry-run)"
                  : step === 3
                    ? "Đang ghi dữ liệu lên Supabase"
                    : "Kết quả nhập dữ liệu"}
            </p>
          </div>
          <button
            type="button"
            disabled={step === 3 || finishing}
            onClick={handleClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-variant)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Stepper Bar */}
        <div className="grid grid-cols-4 gap-2">
          {[
            { n: 1, label: "1. Chọn file" },
            { n: 2, label: "2. Xem trước" },
            { n: 3, label: "3. Thực thi" },
            { n: 4, label: "4. Kết quả" },
          ].map((s) => (
            <div
              key={s.n}
              className={`rounded-xl px-3 py-1.5 text-center text-[11px] font-bold border ${
                step === s.n
                  ? "border-[#5C3DF5] bg-[#5C3DF5]/15 text-[#7B62F5] dark:text-[#9987F5]"
                  : step > s.n
                    ? "border-[#12B880]/40 bg-[#12B880]/10 text-[#12B880]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-muted)]"
              }`}
            >
              {s.label}
            </div>
          ))}
        </div>

        {/* STEP 1: Pick or Drop File */}
        {step === 1 && (
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => void handleDrop(e)}
              className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${
                dragging
                  ? "border-[#5C3DF5] bg-[#5C3DF5]/10"
                  : "border-[var(--border-strong)] bg-[var(--bg-input)]/60"
              }`}
            >
              <UploadCloud className="h-10 w-10 mx-auto text-[#5C3DF5] dark:text-[#9987F5] mb-3" />
              <div className="text-sm font-bold text-[var(--text-primary)]">
                Kéo thả file vào đây hoặc chọn từ máy tính
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1 mb-4">
                Hỗ trợ tự động nhận diện <code>.zip</code> (UTF-16 Android),{" "}
                <code>.json</code> (Android &amp; Desktop) và <code>.csv</code>{" "}
                (Ivy 15 cột &amp; Desktop 11 cột)
              </p>
              <button
                type="button"
                disabled={readingFile}
                onClick={() => void handlePickFile()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#5C3DF5] hover:bg-[#4B2EE0] px-5 py-2.5 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
              >
                {readingFile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UploadCloud className="h-4 w-4" />
                )}
                Chọn file (.zip, .json, .csv)
              </button>
            </div>

            {activeError && (
              <div className="rounded-xl border border-[#F53D3D]/35 bg-[#F53D3D]/10 px-4 py-3 text-xs text-[#F56262]">
                {activeError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40 p-3.5 space-y-1">
                <div className="flex items-center gap-2 font-bold text-[#12B880]">
                  <FileArchive className="h-4 w-4" />
                  <span>Backup Android (.zip)</span>
                </div>
                <p className="text-[var(--text-muted)]">
                  Tự giải nén <code>data*.json</code> mã hóa UTF-16 từ app Ivy Wallet Android.
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40 p-3.5 space-y-1">
                <div className="flex items-center gap-2 font-bold text-[#7B62F5] dark:text-[#9987F5]">
                  <FileJson className="h-4 w-4" />
                  <span>Backup JSON (.json)</span>
                </div>
                <p className="text-[var(--text-muted)]">
                  Đọc cả schema Android (camelCase) và schema Desktop 10 bảng (snake_case).
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40 p-3.5 space-y-1">
                <div className="flex items-center gap-2 font-bold text-[#3193F5]">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>CSV Ivy Wallet (.csv)</span>
                </div>
                <p className="text-[var(--text-muted)]">
                  Hỗ trợ CSV Android 15 cột và CSV Desktop 11 cột (tự tạo tài khoản/danh mục mới).
                </p>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Dry-run Preview & Mode Configuration */}
        {step === 2 && preview && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40 px-4 py-3">
              <div className="text-xs">
                <span className="text-[var(--text-muted)]">File: </span>
                <strong className="text-[var(--text-primary)]">
                  {preview.fileName}
                </strong>
              </div>
              <span
                className="rounded-full px-3 py-1 text-[11px] font-bold text-white"
                style={{
                  backgroundColor: FORMAT_BADGE[preview.detectedFormat].color,
                }}
              >
                {FORMAT_BADGE[preview.detectedFormat].label}
              </span>
            </div>

            {/* Table counts */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {COUNT_LABELS.map(({ key, label }) => (
                <div
                  key={key}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2"
                >
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {label}
                  </div>
                  <div className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
                    {preview.counts[key].toLocaleString("vi-VN")}
                  </div>
                </div>
              ))}
            </div>

            {(preview.newEntities.accounts > 0 ||
              preview.newEntities.categories > 0 ||
              preview.newEntities.tags > 0) && (
              <div className="rounded-xl border border-[#3193F5]/35 bg-[#3193F5]/10 px-4 py-2.5 text-xs text-[#3193F5]">
                CSV sẽ tự tạo mới:{" "}
                <strong>{preview.newEntities.accounts}</strong> tài khoản,{" "}
                <strong>{preview.newEntities.categories}</strong> danh mục,{" "}
                <strong>{preview.newEntities.tags}</strong> thẻ (tags) chưa có.
              </div>
            )}

            {/* Warnings */}
            {preview.warnings.length > 0 && (
              <div className="rounded-xl border border-[#F57A3D]/40 bg-[#F57A3D]/10 p-3.5 space-y-1.5">
                {preview.warnings.map((w) => (
                  <div
                    key={w.code}
                    className="flex items-start gap-2 text-xs text-[#F57A3D]"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{w.message}</span>
                  </div>
                ))}
                {preview.skippedRows.length > 0 && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowSkippedDetails((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--text-primary)] hover:underline cursor-pointer"
                    >
                      {showSkippedDetails ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      {showSkippedDetails
                        ? "Ẩn chi tiết dòng bỏ qua"
                        : `Xem ${preview.skippedRows.length} dòng bỏ qua`}
                    </button>
                    {showSkippedDetails && (
                      <div className="mt-2 max-h-32 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[11px] space-y-1">
                        {preview.skippedRows.slice(0, 50).map((sr, idx) => (
                          <div
                            key={`${sr.table}-${idx}`}
                            className="text-[var(--text-secondary)]"
                          >
                            <code>{sr.table}</code> ({sr.identifier}):{" "}
                            {sr.reason}
                          </div>
                        ))}
                        {preview.skippedRows.length > 50 && (
                          <div className="text-[var(--text-muted)]">
                            ... và {preview.skippedRows.length - 50} dòng khác.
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
                className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                  mode === "merge"
                    ? "border-[#12B880] bg-[#12B880]/10"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    Gộp / Cập nhật (Khuyến nghị)
                  </span>
                  <span className="rounded-full bg-[#12B880]/20 px-2 py-0.5 text-[10px] font-bold text-[#12B880]">
                    An toàn
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  Giữ dữ liệu hiện có, cập nhật bản ghi trùng UUID và thêm bản ghi mới.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode("replace")}
                className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                  mode === "replace"
                    ? "border-[#F53D3D] bg-[#F53D3D]/10"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface-variant)]/40"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    Thay thế toàn bộ (Replace)
                  </span>
                  <span className="rounded-full bg-[#F53D3D]/20 px-2 py-0.5 text-[10px] font-bold text-[#F53D3D]">
                    Cẩn trọng
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  Xóa mềm toàn bộ dữ liệu Cloud hiện tại rồi mới nhập dữ liệu từ file.
                </p>
              </button>
            </div>

            {mode === "merge" &&
              (preview.detectedFormat === "ANDROID_BACKUP_JSON" ||
                preview.detectedFormat === "DESKTOP_CLOUD_JSON") && (
                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mergeByName}
                    onChange={(e) => setMergeByName(e.target.checked)}
                    className="h-4 w-4 accent-[#5C3DF5]"
                  />
                  <span>
                    Gộp Tài khoản / Danh mục / Tag trùng tên với dữ liệu hiện có trên Cloud (tránh tạo trùng lặp)
                  </span>
                </label>
              )}

            {mode === "replace" && (
              <div className="rounded-xl border border-[#F53D3D]/40 bg-[#F53D3D]/10 p-3.5 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs text-[#F56262] font-medium">
                    Nên sao lưu bản Cloud hiện tại trước khi thay thế toàn bộ.
                  </span>
                  <button
                    type="button"
                    disabled={backingUpBeforeReplace}
                    onClick={() => void handleBackupFirst()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#5C3DF5]/40 bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold text-[#7B62F5] dark:text-[#9987F5] cursor-pointer shrink-0"
                  >
                    {backingUpBeforeReplace ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    Sao lưu JSON trước
                  </button>
                </div>
                <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={replaceConfirmed}
                    onChange={(e) => setReplaceConfirmed(e.target.checked)}
                    className="h-4 w-4 accent-[#F53D3D]"
                  />
                  <span>
                    Tôi hiểu dữ liệu Cloud hiện tại sẽ bị đánh dấu xóa mềm trước khi nhập.
                  </span>
                </label>
              </div>
            )}

            {/* Sample 10 Transactions */}
            {preview.sampleTransactions.length > 0 && (
              <div className="rounded-xl border border-[var(--border-subtle)] overflow-hidden">
                <div className="bg-[var(--bg-surface-variant)]/60 px-3 py-2 text-[11px] font-bold text-[var(--text-secondary)]">
                  Xem trước 10 giao dịch mới nhất sẽ nhập
                </div>
                <div className="overflow-x-auto max-h-48">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-left text-[11px] text-[var(--text-muted)]">
                        <th className="py-2 px-3">Thời gian</th>
                        <th className="py-2 px-3">Nội dung</th>
                        <th className="py-2 px-3">Tài khoản</th>
                        <th className="py-2 px-3 text-right">Số tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {preview.sampleTransactions.map((tx, idx) => (
                        <tr key={idx}>
                          <td className="py-1.5 px-3 text-[var(--text-muted)] whitespace-nowrap">
                            {formatDateTimeVi(tx.dateTime)}
                          </td>
                          <td className="py-1.5 px-3 font-medium text-[var(--text-primary)]">
                            {tx.title}
                          </td>
                          <td className="py-1.5 px-3 text-[var(--text-secondary)]">
                            {tx.accountName}
                          </td>
                          <td
                            className={`py-1.5 px-3 text-right font-bold tabular-nums whitespace-nowrap ${
                              tx.type === "INCOME"
                                ? "text-[#12B880]"
                                : tx.type === "EXPENSE"
                                  ? "text-[#F53D3D]"
                                  : "text-[#3193F5]"
                            }`}
                          >
                            {formatDisplayAmount(
                              tx.amount,
                              defaultCurrency,
                              hideBalance
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setRawFile(null);
                  setParseError(null);
                }}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] cursor-pointer"
              >
                Chọn file khác
              </button>
              <button
                type="button"
                disabled={mode === "replace" && !replaceConfirmed}
                onClick={() => void handleStartImport()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#12B880] hover:bg-[#10A372] px-5 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-40"
              >
                Bắt đầu nhập dữ liệu
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Progress */}
        {step === 3 && (
          <div className="py-10 space-y-4 text-center">
            <Loader2 className="h-10 w-10 animate-spin text-[#5C3DF5] mx-auto" />
            <div className="text-sm font-bold text-[var(--text-primary)]">
              {progress.stage}
            </div>
            <div className="mx-auto max-w-md h-3 rounded-full bg-[var(--bg-surface-variant)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${progress.percent}%`,
                  background: "linear-gradient(90deg, #5C3DF5 0%, #12B880 100%)",
                }}
              />
            </div>
            <div className="text-xs font-bold text-[var(--text-muted)] tabular-nums">
              {progress.percent}%
            </div>
          </div>
        )}

        {/* STEP 4: Result */}
        {step === 4 && result && (
          <div className="space-y-4">
            <div
              className={`flex items-center gap-3 rounded-2xl border p-4 ${
                result.ok
                  ? "border-[#12B880]/40 bg-[#12B880]/10 text-[#12B880]"
                  : "border-[#F57A3D]/40 bg-[#F57A3D]/10 text-[#F57A3D]"
              }`}
            >
              {result.ok ? (
                <CheckCircle2 className="h-6 w-6 shrink-0" />
              ) : (
                <AlertTriangle className="h-6 w-6 shrink-0" />
              )}
              <div className="text-xs space-y-0.5">
                <div className="text-sm font-bold">
                  {result.ok
                    ? "Nhập dữ liệu thành công!"
                    : "Nhập dữ liệu hoàn tất kèm một số lỗi"}
                </div>
                <div>
                  Đã ghi lên Supabase theo 4 tầng Dependency Order.{" "}
                  {result.skippedCount > 0 &&
                    `(Đã bỏ qua ${result.skippedCount} dòng không hợp lệ khi kiểm tra trước.)`}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {COUNT_LABELS.map(({ key, label }) => (
                <div
                  key={key}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2"
                >
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {label}
                  </div>
                  <div className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
                    {result.importedCounts[key].toLocaleString("vi-VN")}
                  </div>
                </div>
              ))}
            </div>

            {result.errors.length > 0 && (
              <div className="rounded-xl border border-[#F53D3D]/35 bg-[#F53D3D]/10 p-3 text-xs text-[#F56262] space-y-1 max-h-36 overflow-y-auto">
                {result.errors.map((errMsg, idx) => (
                  <div key={idx}>• {errMsg}</div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                disabled={finishing}
                onClick={() => void handleDone()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#5C3DF5] hover:bg-[#4B2EE0] px-5 py-2.5 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
              >
                {finishing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Hoàn tất &amp; Làm mới dữ liệu
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
