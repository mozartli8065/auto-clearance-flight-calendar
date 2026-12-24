import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  KeyRound,
  RefreshCw,
  X,
  XCircle,
} from 'lucide-react';
import type { DataSourceMode } from '../services/api';
import { triggerManualSync } from '../services/api';
import type { SourceHealth } from '../types/flight';
import { formatDateTimeZh, formatRelativeTimeZh } from '../utils/flightHelpers';

interface SourceStatusDrawerProps {
  open: boolean;
  onClose: () => void;
  lastSyncedAt: string;
  dataSourceMode: DataSourceMode;
  totalDeals: number;
  sources: SourceHealth[];
  onRefreshData: () => Promise<void>;
}

const DATA_MODE_LABEL: Record<DataSourceMode, string> = {
  api: 'Cloudflare KV 即時 API (/api/flights)',
  local_json: '本機快照檔案 (/data/flights.json)',
  mock: '內建備援示範資料',
};

export function SourceStatusDrawer({
  open,
  onClose,
  lastSyncedAt,
  dataSourceMode,
  totalDeals,
  sources,
  onRefreshData,
}: SourceStatusDrawerProps) {
  const [showPinInput, setShowPinInput] = useState(false);
  const [pin, setPin] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'info' | 'error'; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleReload = async () => {
    setReloading(true);
    setFeedback(null);
    try {
      await onRefreshData();
      setFeedback({ tone: 'success', text: '已重新載入最新機票快照資料。' });
    } catch {
      setFeedback({ tone: 'error', text: '重新載入失敗，請稍後再試。' });
    } finally {
      setReloading(false);
    }
  };

  const handleTriggerSync = async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      const result = await triggerManualSync(pin);
      if (result.ok) {
        setFeedback({ tone: 'success', text: result.message });
      } else if (result.isLocalMode) {
        await onRefreshData();
        setFeedback({ tone: 'info', text: result.message });
      } else {
        setFeedback({ tone: 'error', text: result.message });
      }
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="來源爬蟲健康狀態"
    >
      <div
        className="animate-drawer-in flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">來源健康監控與同步</h2>
            <p className="text-xs text-slate-500">檢視各旅行社自動蒐集狀態與手動觸發更新</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="關閉狀態抽屜"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* 總覽卡片 */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">全站最後更新</span>
              <span className="font-semibold text-slate-900">
                {formatRelativeTimeZh(lastSyncedAt)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">同步時間戳記</span>
              <span className="font-medium text-slate-700 tabular-nums">
                {formatDateTimeZh(lastSyncedAt)}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">目前有效機票</span>
              <span className="font-bold text-sky-700 tabular-nums">{totalDeals} 筆</span>
            </div>
            <div className="flex items-start justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-500">
              <span className="inline-flex shrink-0 items-center gap-1">
                <Database className="h-3.5 w-3.5" />
                資料來源
              </span>
              <span className="text-right font-medium text-slate-700">
                {DATA_MODE_LABEL[dataSourceMode]}
              </span>
            </div>
          </div>

          {/* 立即同步控制 */}
          <div className="space-y-2.5">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleTriggerSync}
                disabled={syncing}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-sky-500 disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? '同步觸發中…' : '立即手動觸發更新'}</span>
              </button>
              <button
                type="button"
                onClick={handleReload}
                disabled={reloading}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                title="重新讀取目前快照"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${reloading ? 'animate-spin' : ''}`} />
                <span>重讀</span>
              </button>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowPinInput((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
              >
                <KeyRound className="h-3 w-3" />
                <span>{showPinInput ? '隱藏驗證碼 PIN 欄位' : '輸入觸發驗證碼 PIN（雲端部署選填）'}</span>
              </button>
              {showPinInput && (
                <input
                  type="password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="輸入 X-Trigger-Pin"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                />
              )}
            </div>

            {feedback && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                  feedback.tone === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : feedback.tone === 'info'
                      ? 'border-sky-200 bg-sky-50 text-sky-900'
                      : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {feedback.text}
              </div>
            )}
          </div>

          {/* 各來源狀態清單 */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              監控來源清單 ({sources.length})
            </h3>

            {sources.map((src) => {
              const statusBadge =
                src.status === 'ok'
                  ? {
                      label: '正常',
                      cls: 'bg-emerald-100 text-emerald-700',
                      icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />,
                    }
                  : src.status === 'partial'
                    ? {
                        label: '部分異常',
                        cls: 'bg-amber-100 text-amber-800',
                        icon: <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />,
                      }
                    : {
                        label: '錯誤',
                        cls: 'bg-rose-100 text-rose-700',
                        icon: <XCircle className="h-3.5 w-3.5 text-rose-600" />,
                      };

              return (
                <div
                  key={src.sourceId}
                  className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {statusBadge.icon}
                        <span className="truncate text-sm font-bold text-slate-900">
                          {src.sourceName}
                        </span>
                      </div>
                      <a
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-sky-600 hover:underline"
                      >
                        <span className="max-w-[230px] truncate">{src.sourceId}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusBadge.cls}`}
                    >
                      {statusBadge.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                    <div>
                      <span className="text-slate-400">擷取筆數：</span>
                      <strong className="text-slate-900 tabular-nums">{src.dealCount} 筆</strong>
                    </div>
                    <div className="text-right tabular-nums">
                      <span className="text-slate-400">執行：</span>
                      <span>{formatDateTimeZh(src.lastRunAt).slice(5)}</span>
                    </div>
                  </div>

                  {src.errorMessage && (
                    <div className="rounded-lg border border-amber-200/80 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
                      {src.errorMessage}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
