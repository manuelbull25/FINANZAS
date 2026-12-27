import {
  ExtractedTransactionDraft,
  mapWalletCategory,
  mapWalletPaymentType,
  TransactionType,
} from '../types';

/**
 * Parses semicolon or comma separated CSV files including multiline quoted fields
 * (matching Wallet by BudgetBakers exports such as wallet_records-*.csv).
 */
function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }

  return rows;
}

export interface WalletCsvParseResult {
  allRows: ExtractedTransactionDraft[];
  lastTwoMonthsRows: ExtractedTransactionDraft[];
  detectedAccounts: string[];
  latestDate: string;
}

export function parseWalletCsv(rawText: string): WalletCsvParseResult {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return { allRows: [], lastTwoMonthsRows: [], detectedAccounts: [], latestDate: '' };
  }

  const firstLine = cleaned.split(/\r?\n/)[0] || '';
  const delimiter = (firstLine.match(/;/g)?.length || 0) >= (firstLine.match(/,/g)?.length || 0) ? ';' : ',';
  const rows = parseCsvRows(cleaned, delimiter);
  if (rows.length < 2) {
    return { allRows: [], lastTwoMonthsRows: [], detectedAccounts: [], latestDate: '' };
  }

  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const idx = (name: string) => headers.findIndex((h) => h === name || h.includes(name));

  const iAccount = idx('account');
  const iCategory = idx('category');
  const iAmount = idx('amount');
  const iType = idx('type');
  const iPayment = idx('payment_type');
  const iNote = idx('note');
  const iDate = idx('date');
  const iTransfer = idx('transfer');
  const iPayee = idx('payee');
  const iLabels = idx('labels');

  const accountsSet = new Set<string>();
  const parsed: ExtractedTransactionDraft[] = [];

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const rawAmount = (cols[iAmount] || '').replace(/[^\d.,-]/g, '').replace(',', '.');
    const amount = Math.abs(Number(rawAmount));
    if (!Number.isFinite(amount) || amount <= 0) continue;

    const rawDate = cols[iDate] || '';
    const dateMatch = rawDate.match(/\d{4}-\d{2}-\d{2}/);
    const date = dateMatch ? dateMatch[0] : new Date().toISOString().slice(0, 10);

    const account = (cols[iAccount] || 'BBVA').trim().slice(0, 60) || 'BBVA';
    accountsSet.add(account);

    const rawCategory = cols[iCategory] || '';
    const isTransfer = (cols[iTransfer] || '').toLowerCase() === 'true';
    const rawType = (cols[iType] || '').toLowerCase();

    let type: TransactionType = 'expense';
    if (isTransfer || rawCategory.toLowerCase().includes('transfer')) {
      type = 'transfer';
    } else if (rawType.includes('income')) {
      type = 'income';
    }

    const category = type === 'transfer' ? 'Transferencias' : mapWalletCategory(rawCategory);
    const paymentType = mapWalletPaymentType(cols[iPayment] || '');
    const payee = (cols[iPayee] || '').replace(/\s+/g, ' ').trim();
    const noteRaw = (cols[iNote] || '').replace(/\s+/g, ' ').trim();
    const labels = (cols[iLabels] || '').replace(/\s+/g, ' ').trim();
    const merchant = (payee || noteRaw || rawCategory || 'Movimiento Wallet').slice(0, 120);
    const combinedNote = [noteRaw, labels ? `#${labels}` : ''].filter(Boolean).join(' · ').slice(0, 300);

    const extKey = `csv:${date}:${account}:${amount}:${merchant.slice(0, 24)}:${r}`.slice(0, 160);

    parsed.push({
      type,
      amount: Math.round(amount * 100) / 100,
      category,
      account,
      paymentType,
      merchant,
      note: combinedNote,
      date,
      externalId: extKey,
    });
  }

  parsed.sort((a, b) => b.date.localeCompare(a.date));
  const latestDate = parsed[0]?.date || '';

  // Compute 60-day cutoff relative to the most recent date in the CSV (or today, whichever makes sense)
  const anchor = latestDate ? new Date(`${latestDate}T12:00:00Z`) : new Date();
  const cutoffMs = anchor.getTime() - 62 * 24 * 60 * 60 * 1000;
  const lastTwoMonthsRows = parsed.filter((tx) => {
    const t = new Date(`${tx.date}T12:00:00Z`).getTime();
    return Number.isFinite(t) && t >= cutoffMs;
  });

  return {
    allRows: parsed,
    lastTwoMonthsRows,
    detectedAccounts: Array.from(accountsSet),
    latestDate,
  };
}
