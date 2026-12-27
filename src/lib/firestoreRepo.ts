import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AccountKind,
  BillingCycle,
  BudgetRecord,
  CatMood,
  ChatMessageRecord,
  CurrencyCode,
  CustomCategoryRecord,
  DEFAULT_ACCOUNTS,
  FinancialAccountRecord,
  ReconciliationReportRecord,
  RecurringKind,
  RecurringPaymentRecord,
  TransactionRecord,
  TransactionSource,
  TransactionType,
  UserProfile,
} from '../types';

function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.slice(0, 64);
}

function clampString(val: unknown, max: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.slice(0, max);
}

function clampAmount(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 1;
  return Math.min(Math.round(n * 100) / 100, 100000000000);
}

export async function ensureUserProfile(
  uid: string,
  displayName: string
): Promise<UserProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        userId: uid,
        displayName: String(data.displayName || displayName || 'Usuario'),
        currency: (['COP', 'USD', 'MXN', 'EUR'].includes(data.currency)
          ? data.currency
          : 'COP') as CurrencyCode,
        catName: String(data.catName || 'Miel'),
        monthlyIncomeGoal: Number(data.monthlyIncomeGoal) || 0,
        savingsGoalPercent: Number(data.savingsGoalPercent) || 20,
        accounts:
          Array.isArray(data.accounts) && data.accounts.length > 0
            ? data.accounts.map(String).slice(0, 15)
            : [...DEFAULT_ACCOUNTS],
        lastGmailSyncAt: String(data.lastGmailSyncAt || ''),
      };
    }

    const freshProfile: UserProfile = {
      userId: uid,
      displayName: clampString(displayName || 'Mi cuenta', 80, 'Mi cuenta'),
      currency: 'COP',
      catName: 'Miel',
      monthlyIncomeGoal: 0,
      savingsGoalPercent: 20,
      accounts: [...DEFAULT_ACCOUNTS],
      lastGmailSyncAt: '',
    };

    await setDoc(ref, {
      ...freshProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return freshProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileSettings(
  uid: string,
  patch: Partial<
    Pick<
      UserProfile,
      'displayName' | 'currency' | 'catName' | 'monthlyIncomeGoal' | 'savingsGoalPercent' | 'accounts'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.displayName !== undefined) payload.displayName = clampString(patch.displayName, 80, 'Mi cuenta');
    if (patch.currency !== undefined) payload.currency = patch.currency;
    if (patch.catName !== undefined) payload.catName = clampString(patch.catName, 40, 'Miel') || 'Miel';
    if (patch.monthlyIncomeGoal !== undefined) {
      payload.monthlyIncomeGoal = Math.max(0, Math.min(Number(patch.monthlyIncomeGoal) || 0, 100000000000));
    }
    if (patch.savingsGoalPercent !== undefined) {
      payload.savingsGoalPercent = Math.max(0, Math.min(Number(patch.savingsGoalPercent) || 0, 100));
    }
    if (patch.accounts !== undefined) {
      payload.accounts = patch.accounts
        .map((a) => clampString(a, 60))
        .filter((a) => a.length > 0)
        .slice(0, 15);
    }
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markGmailSynced(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      lastGmailSyncAt: new Date().toISOString().slice(0, 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeTransactions(
  uid: string,
  onData: (rows: TransactionRecord[]) => void
) {
  const path = `users/${uid}/transactions`;
  const q = query(
    collection(db, 'users', uid, 'transactions'),
    where('userId', '==', uid),
    limit(1000)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data();
          const createdAtMs = data.createdAt?.toMillis ? data.createdAt.toMillis() : 0;
          return {
            createdAtMs,
            record: {
              id: d.id,
              userId: String(data.userId),
              type: (data.type || 'expense') as TransactionType,
              amount: Number(data.amount) || 0,
              category: String(data.category || 'Otros'),
              account: String(data.account || 'BBVA'),
              paymentType: String(data.paymentType || 'Tarjeta débito'),
              merchant: String(data.merchant || ''),
              note: String(data.note || ''),
              date: String(data.date || ''),
              monthKey: String(data.monthKey || ''),
              source: (data.source || 'manual') as TransactionSource,
              externalId: String(data.externalId || ''),
              reconciled: Boolean(data.reconciled),
            } as TransactionRecord,
          };
        })
        .sort((a, b) => {
          const dateCmp = b.record.date.localeCompare(a.record.date);
          if (dateCmp !== 0) return dateCmp;
          return b.createdAtMs - a.createdAtMs;
        })
        .map((entry) => entry.record);
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export interface NewTransactionInput {
  type: TransactionType;
  amount: number;
  category: string;
  account: string;
  paymentType: string;
  merchant: string;
  note: string;
  date: string;
  source: TransactionSource;
  externalId?: string;
  reconciled?: boolean;
}

export async function addTransaction(uid: string, input: NewTransactionInput): Promise<string> {
  const id = makeSafeId('tx');
  const path = `users/${uid}/transactions/${id}`;
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(input.date)
    ? input.date
    : new Date().toISOString().slice(0, 10);
  try {
    await setDoc(doc(db, 'users', uid, 'transactions', id), {
      userId: uid,
      type: input.type,
      amount: clampAmount(input.amount),
      category: clampString(input.category, 60, 'Otros') || 'Otros',
      account: clampString(input.account, 60, 'BBVA') || 'BBVA',
      paymentType: clampString(input.paymentType, 40, 'Tarjeta débito'),
      merchant: clampString(input.merchant, 120, ''),
      note: clampString(input.note, 300, ''),
      date: cleanDate,
      monthKey: cleanDate.slice(0, 7),
      source: input.source,
      externalId: clampString(input.externalId || '', 160),
      reconciled: Boolean(input.reconciled),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function addTransactionsBatch(
  uid: string,
  inputs: NewTransactionInput[]
): Promise<number> {
  if (inputs.length === 0) return 0;
  const path = `users/${uid}/transactions`;
  let saved = 0;
  try {
    // Firestore batch limit is 500; chunk by 150 for safety
    for (let i = 0; i < inputs.length; i += 150) {
      const chunk = inputs.slice(i, i + 150);
      const batch = writeBatch(db);
      for (const input of chunk) {
        const id = makeSafeId('tx');
        const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(input.date)
          ? input.date
          : new Date().toISOString().slice(0, 10);
        batch.set(doc(db, 'users', uid, 'transactions', id), {
          userId: uid,
          type: input.type,
          amount: clampAmount(input.amount),
          category: clampString(input.category, 60, 'Otros') || 'Otros',
          account: clampString(input.account, 60, 'BBVA') || 'BBVA',
          paymentType: clampString(input.paymentType, 40, 'Transferencia'),
          merchant: clampString(input.merchant, 120, ''),
          note: clampString(input.note, 300, ''),
          date: cleanDate,
          monthKey: cleanDate.slice(0, 7),
          source: input.source,
          externalId: clampString(input.externalId || '', 160),
          reconciled: Boolean(input.reconciled),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        saved++;
      }
      await batch.commit();
    }
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateTransaction(
  uid: string,
  txId: string,
  patch: Partial<
    Pick<
      TransactionRecord,
      'type' | 'amount' | 'category' | 'account' | 'paymentType' | 'merchant' | 'note' | 'date'
    >
  >
): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.type !== undefined) payload.type = patch.type;
    if (patch.amount !== undefined) payload.amount = clampAmount(patch.amount);
    if (patch.category !== undefined) payload.category = clampString(patch.category, 60, 'Otros') || 'Otros';
    if (patch.account !== undefined) payload.account = clampString(patch.account, 60, 'BBVA') || 'BBVA';
    if (patch.paymentType !== undefined) payload.paymentType = clampString(patch.paymentType, 40);
    if (patch.merchant !== undefined) payload.merchant = clampString(patch.merchant, 120);
    if (patch.note !== undefined) payload.note = clampString(patch.note, 300);
    if (patch.date !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(patch.date)) {
      payload.date = patch.date;
      payload.monthKey = patch.date.slice(0, 7);
    }
    await updateDoc(doc(db, 'users', uid, 'transactions', txId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markTransactionsReconciled(uid: string, txIds: string[]): Promise<void> {
  if (txIds.length === 0) return;
  const path = `users/${uid}/transactions`;
  try {
    for (let i = 0; i < txIds.length; i += 150) {
      const batch = writeBatch(db);
      for (const id of txIds.slice(i, i + 150)) {
        batch.update(doc(db, 'users', uid, 'transactions', id), {
          reconciled: true,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransaction(uid: string, txId: string): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', txId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Budgets
export function subscribeBudgets(uid: string, onData: (rows: BudgetRecord[]) => void) {
  const path = `users/${uid}/budgets`;
  const q = query(
    collection(db, 'users', uid, 'budgets'),
    where('userId', '==', uid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId),
            category: String(data.category),
            monthKey: String(data.monthKey),
            limitAmount: Number(data.limitAmount) || 0,
          };
        })
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function upsertBudget(
  uid: string,
  category: string,
  monthKey: string,
  limitAmount: number,
  existingId?: string
): Promise<void> {
  const cleanAmount = clampAmount(limitAmount);
  if (existingId) {
    const path = `users/${uid}/budgets/${existingId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'budgets', existingId), {
        limitAmount: cleanAmount,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  const id = makeSafeId('bgt');
  const path = `users/${uid}/budgets/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'budgets', id), {
      userId: uid,
      category: clampString(category, 60, 'Otros'),
      monthKey: /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : new Date().toISOString().slice(0, 7),
      limitAmount: cleanAmount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteBudget(uid: string, budgetId: string): Promise<void> {
  const path = `users/${uid}/budgets/${budgetId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'budgets', budgetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Recurring Payments & Subscriptions
export function subscribeRecurringPayments(
  uid: string,
  onData: (rows: RecurringPaymentRecord[]) => void
) {
  const path = `users/${uid}/recurringPayments`;
  const q = query(
    collection(db, 'users', uid, 'recurringPayments'),
    where('userId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const data = d.data();
            const rawKind = data.kind === 'bill' ? 'bill' : 'subscription';
            const rawCycle = ['monthly', 'biweekly', 'quarterly', 'semiannual', 'annual'].includes(
              data.billingCycle
            )
              ? (data.billingCycle as BillingCycle)
              : 'monthly';
            return {
              id: d.id,
              userId: String(data.userId),
              title: String(data.title || ''),
              category: String(data.category || 'Suscripciones y Telefonía'),
              account: String(data.account || 'BBVA'),
              amount: Number(data.amount) || 0,
              dueDay: Number(data.dueDay) || 1,
              active: Boolean(data.active),
              lastPaidMonth: String(data.lastPaidMonth || ''),
              kind: rawKind as RecurringKind,
              billingCycle: rawCycle,
              billingMonth: Math.max(0, Math.min(12, Math.round(Number(data.billingMonth) || 0))),
              autoDebit: Boolean(data.autoDebit),
              notes: String(data.notes || ''),
            };
          })
          .sort((a, b) => a.dueDay - b.dueDay || a.title.localeCompare(b.title, 'es'))
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export type RecurringPaymentInput = Omit<RecurringPaymentRecord, 'id' | 'userId' | 'lastPaidMonth'>;

function sanitizeRecurringPayload(input: RecurringPaymentInput) {
  const validCycle: BillingCycle = ['monthly', 'biweekly', 'quarterly', 'semiannual', 'annual'].includes(
    input.billingCycle
  )
    ? input.billingCycle
    : 'monthly';
  const validKind: RecurringKind = input.kind === 'bill' ? 'bill' : 'subscription';
  const needsMonth = validCycle === 'quarterly' || validCycle === 'semiannual' || validCycle === 'annual';
  return {
    title: clampString(input.title, 100, 'Pago recurrente') || 'Pago recurrente',
    category: clampString(input.category, 60, 'Suscripciones y Telefonía') || 'Suscripciones y Telefonía',
    account: clampString(input.account, 60, 'BBVA') || 'BBVA',
    amount: clampAmount(input.amount),
    dueDay: Math.max(1, Math.min(31, Math.round(Number(input.dueDay) || 1))),
    active: Boolean(input.active),
    kind: validKind,
    billingCycle: validCycle,
    billingMonth: needsMonth
      ? Math.max(1, Math.min(12, Math.round(Number(input.billingMonth) || new Date().getMonth() + 1)))
      : 0,
    autoDebit: Boolean(input.autoDebit),
    notes: clampString(input.notes || '', 200, ''),
  };
}

export async function addRecurringPayment(
  uid: string,
  input: RecurringPaymentInput
): Promise<string> {
  const id = makeSafeId('rec');
  const path = `users/${uid}/recurringPayments/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'recurringPayments', id), {
      userId: uid,
      ...sanitizeRecurringPayload(input),
      lastPaidMonth: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRecurringPayment(
  uid: string,
  paymentId: string,
  input: RecurringPaymentInput
): Promise<void> {
  const path = `users/${uid}/recurringPayments/${paymentId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'recurringPayments', paymentId), {
      ...sanitizeRecurringPayload(input),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleRecurringActive(
  uid: string,
  paymentId: string,
  active: boolean
): Promise<void> {
  const path = `users/${uid}/recurringPayments/${paymentId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'recurringPayments', paymentId), {
      active: Boolean(active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markRecurringPaidForMonth(
  uid: string,
  paymentId: string,
  monthKey: string
): Promise<void> {
  const path = `users/${uid}/recurringPayments/${paymentId}`;
  const cleanMonth = monthKey === '' || /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : '';
  try {
    await updateDoc(doc(db, 'users', uid, 'recurringPayments', paymentId), {
      lastPaidMonth: cleanMonth,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRecurringPayment(uid: string, paymentId: string): Promise<void> {
  const path = `users/${uid}/recurringPayments/${paymentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'recurringPayments', paymentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Reconciliations
export function subscribeReconciliations(
  uid: string,
  onData: (rows: ReconciliationReportRecord[]) => void
) {
  const path = `users/${uid}/reconciliations`;
  const q = query(
    collection(db, 'users', uid, 'reconciliations'),
    where('userId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data();
          const createdAtMs = data.createdAt?.toMillis ? data.createdAt.toMillis() : 0;
          return {
            createdAtMs,
            record: {
              id: d.id,
              userId: String(data.userId),
              monthKey: String(data.monthKey),
              account: String(data.account),
              fileName: String(data.fileName),
              statementCount: Number(data.statementCount) || 0,
              matchedCount: Number(data.matchedCount) || 0,
              missingCount: Number(data.missingCount) || 0,
              totalStatementAmount: Number(data.totalStatementAmount) || 0,
              status: data.status === 'completed' ? 'completed' : 'pending',
            } as ReconciliationReportRecord,
          };
        })
        .sort((a, b) => {
          if (b.createdAtMs !== a.createdAtMs) return b.createdAtMs - a.createdAtMs;
          return b.record.monthKey.localeCompare(a.record.monthKey);
        })
        .map((entry) => entry.record);
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function saveReconciliationReport(
  uid: string,
  input: Omit<ReconciliationReportRecord, 'id' | 'userId'>
): Promise<string> {
  const id = makeSafeId('con');
  const path = `users/${uid}/reconciliations/${id}`;
  const cleanMonthKey = /^\d{4}-\d{2}$/.test(input.monthKey)
    ? input.monthKey
    : new Date().toISOString().slice(0, 7);
  try {
    await setDoc(doc(db, 'users', uid, 'reconciliations', id), {
      userId: uid,
      monthKey: cleanMonthKey,
      account: clampString(input.account, 60, 'BBVA') || 'BBVA',
      fileName: clampString(input.fileName, 120, 'extracto.pdf') || 'extracto.pdf',
      statementCount: Math.max(0, Math.min(5000, Math.round(input.statementCount))),
      matchedCount: Math.max(0, Math.min(5000, Math.round(input.matchedCount))),
      missingCount: Math.max(0, Math.min(5000, Math.round(input.missingCount))),
      totalStatementAmount: Math.max(0, Math.min(100000000000, Math.round(input.totalStatementAmount * 100) / 100)),
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// Chat Messages
export function subscribeChatMessages(
  uid: string,
  onData: (rows: ChatMessageRecord[]) => void
) {
  const path = `users/${uid}/chatMessages`;
  const q = query(
    collection(db, 'users', uid, 'chatMessages'),
    where('userId', '==', uid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const data = d.data();
            const ts = data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now();
            return {
              id: d.id,
              userId: String(data.userId),
              role: (data.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
              text: String(data.text || ''),
              mood: (['calm', 'thriving', 'curious', 'worried', 'celebrating'].includes(data.mood)
                ? data.mood
                : 'calm') as CatMood,
              attachedReceipt: Boolean(data.attachedReceipt),
              createdAtMs: ts,
            };
          })
          .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0))
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function addChatMessage(
  uid: string,
  role: 'user' | 'assistant',
  text: string,
  mood: CatMood,
  attachedReceipt = false
): Promise<void> {
  const id = makeSafeId('msg');
  const path = `users/${uid}/chatMessages/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chatMessages', id), {
      userId: uid,
      role,
      text: clampString(text, 2500, '...') || '...',
      mood,
      attachedReceipt: Boolean(attachedReceipt),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function clampColor(val: unknown, fallback = '#0071E3'): string {
  const s = typeof val === 'string' ? val.trim() : '';
  return /^#[0-9A-Fa-f]{6}$/.test(s) ? s : fallback;
}

function clampSignedAmount(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-100000000000, Math.min(100000000000, Math.round(n * 100) / 100));
}

function clampNonNegative(val: unknown, max = 100000000000): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(max, Math.round(n * 100) / 100);
}

// Custom Categories & Subcategories
export function subscribeCustomCategories(
  uid: string,
  onData: (rows: CustomCategoryRecord[]) => void
) {
  const path = `users/${uid}/customCategories`;
  const q = query(
    collection(db, 'users', uid, 'customCategories'),
    where('userId', '==', uid),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: String(data.userId),
              name: String(data.name || ''),
              parentCategory: String(data.parentCategory || ''),
              kind: (['expense', 'income', 'transfer'].includes(data.kind)
                ? data.kind
                : 'expense') as TransactionType,
              color: clampColor(data.color, '#0071E3'),
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function addCustomCategory(
  uid: string,
  input: Omit<CustomCategoryRecord, 'id' | 'userId'>
): Promise<string> {
  const id = makeSafeId('cat');
  const path = `users/${uid}/customCategories/${id}`;
  const cleanName = clampString(input.name, 60, 'Categoría') || 'Categoría';
  try {
    await setDoc(doc(db, 'users', uid, 'customCategories', id), {
      userId: uid,
      name: cleanName,
      parentCategory: clampString(input.parentCategory || '', 60, ''),
      kind: ['expense', 'income', 'transfer'].includes(input.kind) ? input.kind : 'expense',
      color: clampColor(input.color, '#0071E3'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCustomCategory(uid: string, categoryId: string): Promise<void> {
  const path = `users/${uid}/customCategories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'customCategories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Financial Products / Multi-Accounts
export function subscribeFinancialAccounts(
  uid: string,
  onData: (rows: FinancialAccountRecord[]) => void
) {
  const path = `users/${uid}/financialAccounts`;
  const q = query(
    collection(db, 'users', uid, 'financialAccounts'),
    where('userId', '==', uid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: d.id,
              userId: String(data.userId),
              name: String(data.name || ''),
              kind: (['cash', 'checking', 'savings', 'credit_card', 'investment'].includes(data.kind)
                ? data.kind
                : 'checking') as AccountKind,
              institution: String(data.institution || ''),
              color: clampColor(data.color, '#0071E3'),
              initialBalance: Number(data.initialBalance) || 0,
              creditLimit: Number(data.creditLimit) || 0,
              statementDay: Number(data.statementDay) || 0,
              dueDay: Number(data.dueDay) || 0,
              interestRateEA: Number(data.interestRateEA) || 0,
              minimumPayment: Number(data.minimumPayment) || 0,
            };
          })
          .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      );
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function upsertFinancialAccount(
  uid: string,
  input: Omit<FinancialAccountRecord, 'id' | 'userId' | 'isVirtual'>,
  existingId?: string
): Promise<string> {
  const payload = {
    name: clampString(input.name, 60, 'Cuenta') || 'Cuenta',
    kind: (['cash', 'checking', 'savings', 'credit_card', 'investment'].includes(input.kind)
      ? input.kind
      : 'checking') as AccountKind,
    institution: clampString(input.institution, 60, ''),
    color: clampColor(input.color, '#0071E3'),
    initialBalance: clampSignedAmount(input.initialBalance),
    creditLimit: clampNonNegative(input.creditLimit),
    statementDay: Math.max(0, Math.min(31, Math.round(Number(input.statementDay) || 0))),
    dueDay: Math.max(0, Math.min(31, Math.round(Number(input.dueDay) || 0))),
    interestRateEA: clampNonNegative(input.interestRateEA, 100),
    minimumPayment: clampNonNegative(input.minimumPayment),
    updatedAt: serverTimestamp(),
  };

  if (existingId && !existingId.startsWith('virtual:')) {
    const path = `users/${uid}/financialAccounts/${existingId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'financialAccounts', existingId), payload);
      return existingId;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const id = makeSafeId('acc');
  const path = `users/${uid}/financialAccounts/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'financialAccounts', id), {
      userId: uid,
      ...payload,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteFinancialAccount(uid: string, accountId: string): Promise<void> {
  if (accountId.startsWith('virtual:')) return;
  const path = `users/${uid}/financialAccounts/${accountId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'financialAccounts', accountId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
