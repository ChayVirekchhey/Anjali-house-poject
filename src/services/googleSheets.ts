import { buildA1Range, type SheetCellValue } from '../utils/sheetsHelpers';

export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SpreadsheetTabInfo {
  sheetId: number;
  title: string;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: SpreadsheetTabInfo[];
}

async function workspaceFetch<T>(url: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  if (res.status === 204) {
    return {} as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      (data as { error?: { message?: string } })?.error?.message ||
      `Google Workspace API error (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export async function listUserSpreadsheets(accessToken: string): Promise<DriveSpreadsheetFile[]> {
  const params = new URLSearchParams({
    q: "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false",
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '20',
  });
  const data = await workspaceFetch<{ files?: DriveSpreadsheetFile[] }>(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    accessToken
  );
  return data.files || [];
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const params = new URLSearchParams({
    fields: 'spreadsheetId,properties.title,spreadsheetUrl,sheets(properties(sheetId,title))',
  });
  const data = await workspaceFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?${params.toString()}`,
    accessToken
  );

  return {
    spreadsheetId: data.spreadsheetId || spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}`,
    sheets: (data.sheets || [])
      .map((s) => ({
        sheetId: s.properties?.sheetId ?? 0,
        title: s.properties?.title || 'Sheet1',
      }))
      .filter((s) => s.title.length > 0),
  };
}

export async function readSheetValues(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  maxColumns = 12,
  maxRows = 50
): Promise<string[][]> {
  const range = buildA1Range(sheetTitle, maxColumns, maxRows);
  const data = await workspaceFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`,
    accessToken
  );
  return data.values || [];
}

export async function createSpreadsheetWithValues(
  accessToken: string,
  spreadsheetTitle: string,
  tabTitle: string,
  values: SheetCellValue[][]
): Promise<SpreadsheetMetadata> {
  const created = await workspaceFetch<{
    spreadsheetId: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>('https://sheets.googleapis.com/v4/spreadsheets', accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: spreadsheetTitle },
      sheets: [{ properties: { title: tabTitle } }],
    }),
  });

  const spreadsheetId = created.spreadsheetId;
  const colCount = Math.max(1, values[0]?.length ?? 1);
  const range = buildA1Range(tabTitle, colCount, Math.max(1, values.length));

  await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values }),
    }
  );

  return {
    spreadsheetId,
    title: created.properties?.title || spreadsheetTitle,
    spreadsheetUrl:
      created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}`,
    sheets: (created.sheets || []).map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || tabTitle,
    })),
  };
}

export async function overwriteSheetValues(
  accessToken: string,
  spreadsheetId: string,
  tabTitle: string,
  values: SheetCellValue[][]
): Promise<void> {
  const clearRange = `'${tabTitle.replace(/'/g, "''")}'!A1:Z2000`;
  await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(clearRange)}:clear`,
    accessToken,
    { method: 'POST', body: JSON.stringify({}) }
  );

  const colCount = Math.max(1, values[0]?.length ?? 1);
  const writeRange = buildA1Range(tabTitle, colCount, Math.max(1, values.length));
  await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(writeRange)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values }),
    }
  );
}

export async function deleteSpreadsheetFile(accessToken: string, spreadsheetId: string): Promise<void> {
  await workspaceFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(spreadsheetId)}`,
    accessToken,
    { method: 'DELETE' }
  );
}
