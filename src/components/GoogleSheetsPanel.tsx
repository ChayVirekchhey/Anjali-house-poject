import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  clearWorkspaceAccessToken,
  connectGoogleWorkspace,
  getWorkspaceAccessToken,
} from '../firebase';
import {
  createSpreadsheetWithValues,
  deleteSpreadsheetFile,
  getSpreadsheetMetadata,
  listUserSpreadsheets,
  overwriteSheetValues,
  readSheetValues,
  type DriveSpreadsheetFile,
  type SpreadsheetMetadata,
} from '../services/googleSheets';
import type { AttendanceItem, GradeItem, StudentItem } from '../types';
import { apiRequest } from '../utils/api';
import {
  buildReportSheetValues,
  parseSpreadsheetIdFromInput,
  type ReportDatasetType,
  type SheetCellValue,
} from '../utils/sheetsHelpers';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleSheetsPanelProps {
  dataset: ReportDatasetType;
}

interface PendingActionState {
  type: 'overwrite' | 'delete';
  spreadsheetId: string;
  spreadsheetTitle: string;
  tabTitle?: string;
  values?: SheetCellValue[][];
}

export const GoogleSheetsPanel: React.FC<GoogleSheetsPanelProps> = ({ dataset }) => {
  const { lang, tr, user } = useApp();
  const isStaffOrAdmin = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [accessToken, setAccessToken] = useState<string | null>(() => getWorkspaceAccessToken());
  const [connecting, setConnecting] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [files, setFiles] = useState<DriveSpreadsheetFile[]>([]);
  const [urlInput, setUrlInput] = useState('');
  const [selectedMeta, setSelectedMeta] = useState<SpreadsheetMetadata | null>(null);
  const [selectedTab, setSelectedTab] = useState('');
  const [previewRows, setPreviewRows] = useState<string[][]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingActionState | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadFiles = useCallback(async (token: string) => {
    setLoadingFiles(true);
    setError('');
    try {
      const list = await listUserSpreadsheets(token);
      setFiles(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to list spreadsheets';
      if (msg.includes('401') || msg.toLowerCase().includes('invalid credentials')) {
        clearWorkspaceAccessToken();
        setAccessToken(null);
      }
      setError(msg);
    } finally {
      setLoadingFiles(false);
    }
  }, []);

  useEffect(() => {
    if (accessToken) {
      void loadFiles(accessToken);
    }
  }, [accessToken, loadFiles]);

  const loadSpreadsheetPreview = useCallback(
    async (token: string, spreadsheetId: string, preferredTab?: string) => {
      setLoadingPreview(true);
      setError('');
      try {
        const meta = await getSpreadsheetMetadata(token, spreadsheetId);
        setSelectedMeta(meta);
        const firstTab = preferredTab && meta.sheets.some((s) => s.title === preferredTab)
          ? preferredTab
          : meta.sheets[0]?.title || '';
        setSelectedTab(firstTab);
        if (firstTab) {
          const rows = await readSheetValues(token, meta.spreadsheetId, firstTab);
          setPreviewRows(rows);
        } else {
          setPreviewRows([]);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load spreadsheet');
      } finally {
        setLoadingPreview(false);
      }
    },
    []
  );

  const handleConnect = async () => {
    setConnecting(true);
    setError('');
    setNotice('');
    try {
      const res = await connectGoogleWorkspace();
      setAccessToken(res.accessToken);
      setNotice(
        lang === 'km'
          ? 'បានភ្ជាប់គណនី Google Sheets ដោយជោគជ័យ។'
          : 'Connected to Google Sheets & Drive.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Workspace sign-in failed');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearWorkspaceAccessToken();
    setAccessToken(null);
    setFiles([]);
    setSelectedMeta(null);
    setSelectedTab('');
    setPreviewRows([]);
    setNotice('');
  };

  const fetchDatasetRows = async (): Promise<SheetCellValue[][]> => {
    if (dataset === 'students') {
      const res = await apiRequest<{ items: StudentItem[] }>('/students?limit=200');
      return buildReportSheetValues('students', res.items, lang);
    }
    if (dataset === 'grades') {
      const res = await apiRequest<{ items: GradeItem[] }>('/grades');
      return buildReportSheetValues('grades', res.items, lang);
    }
    const res = await apiRequest<{ items: AttendanceItem[] }>('/attendance');
    return buildReportSheetValues('attendance', res.items, lang);
  };

  const handleCreateSpreadsheet = async () => {
    if (!accessToken || !isStaffOrAdmin) return;
    setBusyAction(true);
    setError('');
    setNotice('');
    try {
      const values = await fetchDatasetRows();
      const dateStr = new Date().toISOString().slice(0, 10);
      const title = `Anjali House - ${dataset.toUpperCase()} (${dateStr})`;
      const tabTitle = dataset === 'students' ? 'Students' : dataset === 'grades' ? 'Results' : 'Attendance';
      const created = await createSpreadsheetWithValues(accessToken, title, tabTitle, values);
      setSelectedMeta(created);
      setSelectedTab(tabTitle);
      setPreviewRows(values.slice(0, 20).map((row) => row.map((cell) => String(cell))));
      setNotice(
        lang === 'km'
          ? `បានបង្កើត "${created.title}" ជាមួយទិន្នន័យ ${values.length - 1} ជួរ។`
          : `Created "${created.title}" with ${Math.max(0, values.length - 1)} record rows.`
      );
      await loadFiles(accessToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create Google Sheet');
    } finally {
      setBusyAction(false);
    }
  };

  const requestOverwriteConfirmation = async () => {
    if (!accessToken || !selectedMeta || !selectedTab || !isStaffOrAdmin) return;
    setBusyAction(true);
    setError('');
    try {
      const values = await fetchDatasetRows();
      setPendingAction({
        type: 'overwrite',
        spreadsheetId: selectedMeta.spreadsheetId,
        spreadsheetTitle: selectedMeta.title,
        tabTitle: selectedTab,
        values,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to prepare report data');
    } finally {
      setBusyAction(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!accessToken || !pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    setBusyAction(true);
    setError('');
    setNotice('');
    try {
      if (action.type === 'overwrite' && action.tabTitle && action.values) {
        await overwriteSheetValues(
          accessToken,
          action.spreadsheetId,
          action.tabTitle,
          action.values
        );
        setPreviewRows(action.values.slice(0, 20).map((row) => row.map((cell) => String(cell))));
        setNotice(
          lang === 'km'
            ? `បានធ្វើបច្ចុប្បន្នភាពផ្ទាំង "${action.tabTitle}" ដោយជោគជ័យ។`
            : `Updated tab "${action.tabTitle}" in "${action.spreadsheetTitle}".`
        );
      } else if (action.type === 'delete') {
        await deleteSpreadsheetFile(accessToken, action.spreadsheetId);
        if (selectedMeta?.spreadsheetId === action.spreadsheetId) {
          setSelectedMeta(null);
          setSelectedTab('');
          setPreviewRows([]);
        }
        setNotice(
          lang === 'km'
            ? `បានលុប "${action.spreadsheetTitle}" ចេញពី Google Drive។`
            : `Deleted "${action.spreadsheetTitle}" from Google Drive.`
        );
        await loadFiles(accessToken);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sheets operation failed');
    } finally {
      setBusyAction(false);
    }
  };

  const handleLoadByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    const id = parseSpreadsheetIdFromInput(urlInput);
    if (!id) {
      setError(
        lang === 'km'
          ? 'សូមបញ្ចូលតំណ Google Sheet ឬលេខសម្គាល់ត្រឹមត្រូវ។'
          : 'Enter a valid Google Sheets URL or Spreadsheet ID.'
      );
      return;
    }
    await loadSpreadsheetPreview(accessToken, id);
  };

  if (!isStaffOrAdmin) {
    return null;
  }

  return (
    <section className="rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#087A50]/12 dark:bg-[#087A50]/25 text-[#087A50] dark:text-[#34D399] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#1A1F1C] dark:text-[#F1F5F2]">
              {tr('googleSheetsTitle')}
            </h3>
            <p className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] mt-0.5 leading-relaxed">
              {tr('googleSheetsDesc')}
            </p>
          </div>
        </div>

        {!accessToken ? (
          <GoogleSignInButton
            label={tr('signInWithGoogleOfficial')}
            onClick={() => void handleConnect()}
            disabled={connecting}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleCreateSpreadsheet()}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 rounded-full bg-[#1A1F1C] dark:bg-[#D6F545] text-white dark:text-[#1A1F1C] text-xs font-semibold hover:opacity-90 disabled:opacity-60"
            >
              {busyAction ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{tr('createNewSheet')}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadFiles(accessToken)}
              disabled={loadingFiles}
              aria-label={tr('refreshSheets')}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-full bg-white dark:bg-[#1E2823] border border-black/10 dark:border-white/12 text-xs font-semibold"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#087A50] ${loadingFiles ? 'animate-spin' : ''}`} />
              <span>{tr('refreshSheets')}</span>
            </button>
            <button
              type="button"
              onClick={handleDisconnect}
              className="min-h-[44px] px-4 rounded-full border border-black/10 dark:border-white/12 text-xs font-semibold text-[#5E6B64] dark:text-[#9BA8A1] hover:text-[#B93A25]"
            >
              {tr('disconnectGoogle')}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-[#B93A25] dark:text-red-300"
        >
          {error}
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-[#087A50] dark:text-emerald-300">
          {notice}
        </div>
      )}

      {accessToken && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Drive Spreadsheets List & URL Loader */}
          <div className="lg:col-span-5 space-y-3">
            <form onSubmit={(e) => void handleLoadByUrl(e)} className="flex items-center gap-2">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder={tr('loadByUrlPlaceholder')}
                aria-label={tr('loadByUrlPlaceholder')}
                className="flex-1 min-h-[44px] px-4 rounded-full bg-white dark:bg-[#0E1411] border border-black/10 dark:border-white/12 text-xs"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-full bg-[#087A50] text-white text-xs font-semibold shrink-0"
              >
                {tr('loadSheetBtn')}
              </button>
            </form>

            <div className="rounded-2xl bg-white dark:bg-[#0E1411] border border-black/8 dark:border-white/10 divide-y divide-black/6 dark:divide-white/8 max-h-72 overflow-y-auto">
              {loadingFiles ? (
                <div className="p-6 text-center text-xs text-[#5E6B64] flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#087A50]" />
                  <span>{tr('loading')}</span>
                </div>
              ) : files.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#5E6B64] space-y-1">
                  <FolderOpen className="w-5 h-5 mx-auto text-[#5E6B64]" />
                  <p>{tr('noRecords')}</p>
                </div>
              ) : (
                files.map((file) => {
                  const isActive = selectedMeta?.spreadsheetId === file.id;
                  return (
                    <div
                      key={file.id}
                      className={`p-3 flex items-center justify-between gap-2 ${
                        isActive ? 'bg-[#087A50]/8 dark:bg-[#087A50]/18' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void loadSpreadsheetPreview(accessToken, file.id)}
                        className="flex-1 text-left min-w-0"
                      >
                        <div className="text-xs font-semibold text-[#1A1F1C] dark:text-[#F1F5F2] truncate">
                          {file.name}
                        </div>
                        {file.modifiedTime && (
                          <div className="text-[11px] text-[#5E6B64] dark:text-[#9BA8A1] tabular-nums mt-0.5">
                            {file.modifiedTime.slice(0, 10)}
                          </div>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAction({
                            type: 'delete',
                            spreadsheetId: file.id,
                            spreadsheetTitle: file.name,
                          })
                        }
                        aria-label={`${tr('deleteSheet')} ${file.name}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-[#5E6B64] hover:text-[#B93A25] hover:bg-red-500/10 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Selected Spreadsheet Tabs & Preview */}
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0E1411] border border-black/8 dark:border-white/10 p-4 space-y-4 min-h-[260px]">
            {!selectedMeta ? (
              <div className="h-52 flex flex-col items-center justify-center text-center text-xs text-[#5E6B64] dark:text-[#9BA8A1] space-y-2">
                <FileSpreadsheet className="w-7 h-7 text-[#087A50]" />
                <p>
                  {lang === 'km'
                    ? 'ជ្រើសរើស Google Sheet ពីបញ្ជីខាងឆ្វេង ឬបង្កើតតារាងថ្មីពីទិន្នន័យសាលា។'
                    : 'Select a Google Sheet on the left or create a new one from live school records.'}
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-black/6 dark:border-white/8">
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-[#1A1F1C] dark:text-[#F1F5F2] truncate">
                      {selectedMeta.title}
                    </h4>
                    <div className="flex items-center gap-2 mt-1">
                      <label htmlFor="sheet-tab-select" className="text-[11px] text-[#5E6B64]">
                        {tr('selectTabLabel')}:
                      </label>
                      <select
                        id="sheet-tab-select"
                        value={selectedTab}
                        onChange={(e) => {
                          const nextTab = e.target.value;
                          setSelectedTab(nextTab);
                          void loadSpreadsheetPreview(accessToken, selectedMeta.spreadsheetId, nextTab);
                        }}
                        className="px-2.5 py-1 rounded-full bg-[#EEF1EF] dark:bg-[#161E1A] text-xs font-semibold"
                      >
                        {selectedMeta.sheets.map((s) => (
                          <option key={s.sheetId} value={s.title}>
                            {s.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction || !selectedTab}
                      onClick={() => void requestOverwriteConfirmation()}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-full bg-[#087A50] text-white text-xs font-semibold hover:bg-[#065E3D] disabled:opacity-60"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{tr('updateSelectedSheet')}</span>
                    </button>
                    <a
                      href={selectedMeta.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-full border border-black/10 dark:border-white/12 text-xs font-semibold"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#087A50]" />
                      <span>{tr('openSpreadsheet')}</span>
                    </a>
                  </div>
                </div>

                {loadingPreview ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#5E6B64]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#087A50]" />
                    <span>{tr('loading')}</span>
                  </div>
                ) : previewRows.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#5E6B64]">{tr('noRecords')}</div>
                ) : (
                  <div className="overflow-x-auto max-h-64">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-black/8 dark:border-white/10 text-[#5E6B64] dark:text-[#9BA8A1]">
                          {previewRows[0].map((col, idx) => (
                            <th key={idx} className="py-2 px-3 font-semibold whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/5 dark:divide-white/8">
                        {previewRows.slice(1, 15).map((row, rIdx) => (
                          <tr key={rIdx}>
                            {previewRows[0].map((_, cIdx) => (
                              <td key={cIdx} className="py-2 px-3 whitespace-nowrap text-[#1A1F1C] dark:text-[#F1F5F2]">
                                {row[cIdx] ?? ''}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for Destructive / Mutating Google Sheets Operations */}
      {pendingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sheets-confirm-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/10 dark:border-white/12 p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 id="sheets-confirm-title" className="text-sm font-bold text-[#1A1F1C] dark:text-[#F1F5F2]">
                  {pendingAction.type === 'delete'
                    ? lang === 'km'
                      ? 'បញ្ជាក់ការលុបឯកសារ Google Sheet'
                      : 'Confirm Spreadsheet Deletion'
                    : lang === 'km'
                      ? 'បញ្ជាក់ការធ្វើបច្ចុប្បន្នភាព Google Sheet'
                      : 'Confirm Spreadsheet Update'}
                </h4>
                <p className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] mt-1 leading-relaxed">
                  {pendingAction.type === 'delete'
                    ? lang === 'km'
                      ? `តើអ្នកប្រាកដថាចង់លុប "${pendingAction.spreadsheetTitle}" ចេញពី Google Drive ឬទេ? សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។`
                      : `Delete "${pendingAction.spreadsheetTitle}" from Google Drive? This action cannot be undone.`
                    : lang === 'km'
                      ? `ជំនួសទិន្នន័យក្នុងផ្ទាំង "${pendingAction.tabTitle}" នៃឯកសារ "${pendingAction.spreadsheetTitle}" ដោយទិន្នន័យថ្មីចំនួន ${Math.max(0, (pendingAction.values?.length ?? 1) - 1)} ជួរមែនទេ?`
                      : `Overwrite tab "${pendingAction.tabTitle}" in "${pendingAction.spreadsheetTitle}" with ${Math.max(0, (pendingAction.values?.length ?? 1) - 1)} rows of Anjali House ${dataset} data?`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="min-h-[44px] px-4 rounded-full bg-white dark:bg-[#1E2823] border border-black/10 dark:border-white/12 text-xs font-semibold"
              >
                {tr('cancel')}
              </button>
              <button
                type="button"
                onClick={() => void executeConfirmedAction()}
                className={`min-h-[44px] px-5 rounded-full text-xs font-semibold text-white ${
                  pendingAction.type === 'delete'
                    ? 'bg-[#B93A25] hover:bg-red-700'
                    : 'bg-[#087A50] hover:bg-[#065E3D]'
                }`}
              >
                {pendingAction.type === 'delete' ? tr('delete') : tr('submit')}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
