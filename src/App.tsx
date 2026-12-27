import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ChevronLeft,
  ChevronRight,
  FileCheck2,
  FolderTree,
  LayoutGrid,
  ListOrdered,
  MessageCircleHeart,
  Plus,
  Repeat,
  Settings,
  Target,
  Upload,
  Wallet,
} from 'lucide-react';
import { googleSignIn, initAuth, logout } from './firebase';
import {
  addChatMessage,
  addCustomCategory,
  addRecurringPayment,
  addTransaction,
  addTransactionsBatch,
  deleteBudget,
  deleteCustomCategory,
  deleteFinancialAccount,
  deleteRecurringPayment,
  deleteTransaction,
  ensureUserProfile,
  markGmailSynced,
  markRecurringPaidForMonth,
  markTransactionsReconciled,
  RecurringPaymentInput,
  saveReconciliationReport,
  subscribeBudgets,
  subscribeChatMessages,
  subscribeCustomCategories,
  subscribeFinancialAccounts,
  subscribeReconciliations,
  subscribeRecurringPayments,
  subscribeTransactions,
  toggleRecurringActive,
  updateRecurringPayment,
  updateTransaction,
  updateUserProfileSettings,
  upsertBudget,
  upsertFinancialAccount,
} from './lib/firestoreRepo';
import {
  computeAccountSummaries,
  computeMonthlyAnalytics,
  computeSubscriptionsSummary,
} from './lib/financeMath';
import {
  BudgetRecord,
  buildAllCategories,
  CatMood,
  ChatMessageRecord,
  CurrencyCode,
  CustomCategoryRecord,
  DEFAULT_ACCOUNTS,
  ExtractedTransactionDraft,
  FinancialAccountRecord,
  formatMonthLabel,
  getCurrentMonthKey,
  getTodayIso,
  inferDefaultProductMeta,
  mergeFinancialAccounts,
  ReconciliationReportRecord,
  RecurringPaymentRecord,
  shiftMonthKey,
  StatementCardSummary,
  TransactionRecord,
  TransactionSource,
  TransactionType,
  UserProfile,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignedOutLanding } from './components/SignedOutLanding';
import { OverviewView } from './components/OverviewView';
import { AccountsView } from './components/AccountsView';
import { MovementsView } from './components/MovementsView';
import { SubscriptionsView } from './components/SubscriptionsView';
import { PlanView } from './components/PlanView';
import { ReconcileView } from './components/ReconcileView';
import { CatChatPanel } from './components/CatChatPanel';
import { TransactionModal } from './components/TransactionModal';
import { ImportModal } from './components/ImportModal';
import { WhatsAppModal } from './components/WhatsAppModal';
import { SettingsModal } from './components/SettingsModal';
import { PdfReportModal } from './components/PdfReportModal';
import { CategoriesModal } from './components/CategoriesModal';
import { CatMascot } from './components/CatMascot';

type ActiveTab = 'home' | 'accounts' | 'movements' | 'subscriptions' | 'plan' | 'reconcile' | 'chat';

function MainApp() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [gmailToken, setGmailToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [budgets, setBudgets] = useState<BudgetRecord[]>([]);
  const [recurringPayments, setRecurringPayments] = useState<RecurringPaymentRecord[]>([]);
  const [reconciliations, setReconciliations] = useState<ReconciliationReportRecord[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageRecord[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategoryRecord[]>([]);
  const [financialAccounts, setFinancialAccounts] = useState<FinancialAccountRecord[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [monthKey, setMonthKey] = useState<string>(getCurrentMonthKey());
  const [tempCatMood, setTempCatMood] = useState<CatMood | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [reconcilePreselectedAccount, setReconcilePreselectedAccount] = useState<string | undefined>(undefined);

  // Modals
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);
  const [prefillDraft, setPrefillDraft] = useState<ExtractedTransactionDraft | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importInitialTab, setImportInitialTab] = useState<'gmail' | 'csv'>('gmail');
  const [whatsAppModalOpen, setWhatsAppModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [pdfReportOpen, setPdfReportOpen] = useState(false);
  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);
  const [chatDraftPrompt, setChatDraftPrompt] = useState<string | undefined>(undefined);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3600);
  };

  const triggerCelebration = () => {
    setTempCatMood('celebrating');
    window.setTimeout(() => setTempCatMood(null), 5000);
  };

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setGmailToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setGmailToken(null);
        setProfile(null);
        setProfileReady(false);
        setTransactions([]);
        setBudgets([]);
        setRecurringPayments([]);
        setReconciliations([]);
        setChatMessages([]);
        setCustomCategories([]);
        setFinancialAccounts([]);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  // Load user profile first (Master Gate parent document)
  const uid = user?.uid;
  const userDisplayName = user?.displayName || 'Mi cuenta';
  useEffect(() => {
    if (!uid) return;
    let active = true;
    ensureUserProfile(uid, userDisplayName)
      .then((prof) => {
        if (!active) return;
        setProfile(prof);
        setProfileReady(true);
      })
      .catch((err) => {
        console.error('Failed to ensure profile:', err);
      });
    return () => {
      active = false;
    };
  }, [uid, userDisplayName]);

  // Subscribe to subcollections only after parent user profile exists
  useEffect(() => {
    if (!uid || !profileReady) return;
    const unsubTx = subscribeTransactions(uid, setTransactions);
    const unsubBudgets = subscribeBudgets(uid, setBudgets);
    const unsubRec = subscribeRecurringPayments(uid, setRecurringPayments);
    const unsubRecon = subscribeReconciliations(uid, setReconciliations);
    const unsubChat = subscribeChatMessages(uid, setChatMessages);
    const unsubCats = subscribeCustomCategories(uid, setCustomCategories);
    const unsubAccounts = subscribeFinancialAccounts(uid, setFinancialAccounts);
    return () => {
      unsubTx();
      unsubBudgets();
      unsubRec();
      unsubRecon();
      unsubChat();
      unsubCats();
      unsubAccounts();
    };
  }, [uid, profileReady]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setGmailToken(result.accessToken);
        setNeedsAuth(false);
      }
    } catch (err) {
      console.error('Login failed:', err);
      setAuthNotice('Se canceló o bloqueó la ventana de Google. Permite ventanas emergentes e intenta de nuevo.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleReconnectGmail = async (): Promise<string | null> => {
    const result = await googleSignIn();
    if (result?.accessToken) {
      setGmailToken(result.accessToken);
      return result.accessToken;
    }
    return null;
  };

  const currency: CurrencyCode = profile?.currency || 'COP';
  const catName = profile?.catName || 'Miel';

  const allCategories = useMemo(() => buildAllCategories(customCategories), [customCategories]);

  const mergedProducts = useMemo(
    () =>
      mergeFinancialAccounts(
        financialAccounts,
        profile?.accounts?.length ? profile.accounts : DEFAULT_ACCOUNTS
      ),
    [financialAccounts, profile?.accounts]
  );

  const accounts = useMemo(
    () => Array.from(new Set(mergedProducts.map((p) => p.name))),
    [mergedProducts]
  );

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.monthKey === monthKey),
    [transactions, monthKey]
  );

  const analytics = useMemo(
    () =>
      computeMonthlyAnalytics(
        transactions,
        budgets,
        recurringPayments,
        profile,
        monthKey,
        allCategories
      ),
    [transactions, budgets, recurringPayments, profile, monthKey, allCategories]
  );

  const effectiveCatMood: CatMood = tempCatMood || analytics.catMood;

  const existingExternalIds = useMemo(
    () => transactions.map((t) => t.externalId).filter(Boolean),
    [transactions]
  );

  const subscriptionsSummary = useMemo(
    () => computeSubscriptionsSummary(recurringPayments, transactions, monthKey),
    [recurringPayments, transactions, monthKey]
  );

  const financialSummaryForAi = useMemo(
    () => ({
      mesActual: monthKey,
      moneda: currency,
      ingresosMes: analytics.income,
      gastosMes: analytics.expenses,
      balanceNeto: analytics.netBalance,
      tasaAhorroPct: analytics.savingsRate,
      presupuestoTotalMes: analytics.totalBudget,
      pronosticoGastoCierre: analytics.projectedMonthEndExpense,
      puntajeSalud: analytics.healthScore,
      topCategorias: analytics.categories.slice(0, 6).map((c) => ({
        categoria: c.category,
        gastado: c.spent,
        presupuesto: c.budget,
      })),
      alertasActivas: analytics.alerts.map((a) => a.title),
      costoMensualSuscripciones: subscriptionsSummary.monthlyBurn,
      pagadoSuscripcionesAno: subscriptionsSummary.totalPaidYear,
      pagosFijosPendientes: subscriptionsSummary.items
        .filter((s) => s.item.active && s.isDueThisMonth && !s.isPaidThisMonth)
        .map((s) => `${s.item.title} (${s.expectedThisMonthAmount} día ${s.item.dueDay})`),
    }),
    [monthKey, currency, analytics, subscriptionsSummary]
  );

  const handleSaveTransaction = async (data: {
    id?: string;
    type: TransactionType;
    amount: number;
    category: string;
    account: string;
    paymentType: string;
    merchant: string;
    note: string;
    date: string;
  }) => {
    if (!uid) return;
    if (data.id) {
      await updateTransaction(uid, data.id, {
        type: data.type,
        amount: data.amount,
        category: data.category,
        account: data.account,
        paymentType: data.paymentType,
        merchant: data.merchant,
        note: data.note,
        date: data.date,
      });
      showToast('Movimiento actualizado');
    } else {
      await addTransaction(uid, {
        ...data,
        source: prefillDraft ? 'chat' : 'manual',
      });
      showToast('Movimiento registrado');
      if (data.type === 'income') triggerCelebration();
    }
    setEditingTx(null);
    setPrefillDraft(null);
  };

  const handleDeleteTransaction = async (txId: string) => {
    if (!uid) return;
    await deleteTransaction(uid, txId);
    showToast('Movimiento eliminado');
  };

  const handleImportTransactions = async (
    rows: ExtractedTransactionDraft[],
    source: TransactionSource,
    extraAccounts?: string[]
  ) => {
    if (!uid || rows.length === 0) return;

    if (extraAccounts && extraAccounts.length > 0 && profile) {
      const merged = Array.from(new Set([...accounts, ...extraAccounts])).slice(0, 15);
      if (merged.length !== accounts.length) {
        await updateUserProfileSettings(uid, { accounts: merged });
        setProfile({ ...profile, accounts: merged });
      }
    }

    const saved = await addTransactionsBatch(
      uid,
      rows.map((r) => ({
        ...r,
        source,
      }))
    );

    if (source === 'gmail') {
      await markGmailSynced(uid);
    }

    const importedMonths = rows
      .map((r) => r.date.slice(0, 7))
      .filter((m) => /^\d{4}-\d{2}$/.test(m))
      .sort((a, b) => b.localeCompare(a));
    if (importedMonths.length > 0 && !importedMonths.includes(monthKey)) {
      setMonthKey(importedMonths[0]);
    }

    triggerCelebration();
    showToast(`${saved} movimiento${saved === 1 ? '' : 's'} importado${saved === 1 ? '' : 's'}`);
  };

  const handleChatSend = async (userText: string, imageDataUrl?: string) => {
    if (!uid) {
      throw new Error('Debes iniciar sesión para chatear.');
    }

    await addChatMessage(uid, 'user', userText, effectiveCatMood, Boolean(imageDataUrl));

    const resp = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: userText,
        imageDataUrl,
        catName,
        currency,
        accounts,
        customCategories: allCategories.map((c) => c.name),
        financialSummary: financialSummaryForAi,
        history: chatMessages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        today: getTodayIso(),
      }),
    });

    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || 'No pude responder en este momento.');
    }

    const replyMood: CatMood = data.mood || 'calm';
    await addChatMessage(uid, 'assistant', data.reply, replyMood, false);
    if (replyMood === 'celebrating') triggerCelebration();

    return {
      reply: data.reply,
      mood: replyMood,
      extractedTransaction: data.extractedTransaction || null,
    };
  };

  const handleSaveExtractedFromChat = async (tx: ExtractedTransactionDraft) => {
    if (!uid) return;
    await addTransaction(uid, {
      ...tx,
      source: 'chat',
    });
    triggerCelebration();
    showToast(`Guardado: ${tx.merchant}`);
  };

  const handleRecordRecurringPayment = async (
    bill: RecurringPaymentRecord,
    opts: { amount: number; date: string; account: string; createTransaction: boolean }
  ) => {
    if (!uid) return;
    const paidMonthKey = /^\d{4}-\d{2}-\d{2}$/.test(opts.date) ? opts.date.slice(0, 7) : monthKey;
    if (opts.createTransaction) {
      await addTransaction(uid, {
        type: 'expense',
        amount: opts.amount,
        category: bill.category,
        account: opts.account,
        paymentType: opts.account.toLowerCase().includes('tc')
          ? 'Tarjeta crédito'
          : bill.autoDebit
          ? 'Pago web'
          : 'Transferencia',
        merchant: bill.title,
        note: bill.kind === 'subscription' ? 'Suscripción recurrente' : 'Pago fijo programado',
        date: opts.date,
        source: 'manual',
        externalId: `rec:${bill.id}:${opts.date}`.slice(0, 160),
      });
    }
    await markRecurringPaidForMonth(uid, bill.id, paidMonthKey);
    triggerCelebration();
    showToast(
      opts.createTransaction
        ? `Pago registrado en Movimientos: ${bill.title}`
        : `Marcado como pagado: ${bill.title}`
    );
  };

  const handleMarkRecurringPaid = async (bill: RecurringPaymentRecord) => {
    await handleRecordRecurringPayment(bill, {
      amount: bill.amount,
      date: getTodayIso(),
      account: bill.account,
      createTransaction: true,
    });
  };

  const handleCompleteReconciliation = async (
    missingRows: ExtractedTransactionDraft[],
    matchedTxIds: string[],
    report: Omit<ReconciliationReportRecord, 'id' | 'userId'>,
    cardSummaryToSync?: { accountName: string; summary: StatementCardSummary } | null
  ) => {
    if (!uid) return;
    if (missingRows.length > 0) {
      await addTransactionsBatch(
        uid,
        missingRows.map((r) => ({ ...r, source: 'reconcile', reconciled: true }))
      );
    }
    if (matchedTxIds.length > 0) {
      await markTransactionsReconciled(uid, matchedTxIds);
    }
    await saveReconciliationReport(uid, report);

    // If a credit card PDF statement summary was detected, sync debt/limit/minimum payment into Cuentas
    if (cardSummaryToSync && cardSummaryToSync.accountName) {
      const targetName = cardSummaryToSync.accountName;
      const existingProd = mergedProducts.find(
        (p) => p.name.trim().toLowerCase() === targetName.trim().toLowerCase()
      );
      const inferred = inferDefaultProductMeta(targetName);
      const summaryData = cardSummaryToSync.summary;

      // Compute current tx-derived net on this card (including newly imported missingRows) so debt aligns with statement totalDebt
      const combinedTxs: TransactionRecord[] = [
        ...transactions,
        ...missingRows.map((r, i) => ({
          ...r,
          id: `tmp_${i}`,
          userId: uid,
          monthKey: r.date.slice(0, 7),
          source: 'reconcile' as const,
          externalId: r.externalId || '',
          reconciled: true,
        })),
      ];
      const baseProd: FinancialAccountRecord = existingProd || {
        id: `virtual:${targetName}`,
        userId: uid,
        name: targetName,
        kind: 'credit_card',
        institution: inferred.institution,
        color: inferred.color,
        initialBalance: 0,
        creditLimit: 0,
        statementDay: 0,
        dueDay: 0,
        interestRateEA: inferred.interestRateEA || 28,
        minimumPayment: 0,
      };
      const zeroBase = computeAccountSummaries([{ ...baseProd, kind: 'credit_card', initialBalance: 0 }], combinedTxs, report.monthKey);
      const txOnlyDebt = zeroBase.items[0]?.currentBalance || 0;
      const nextInitialBalance =
        summaryData.totalDebt && summaryData.totalDebt > 0
          ? Math.round(summaryData.totalDebt - txOnlyDebt)
          : baseProd.initialBalance;

      await upsertFinancialAccount(
        uid,
        {
          name: baseProd.name,
          kind: 'credit_card',
          institution: baseProd.institution || inferred.institution,
          color: baseProd.color || inferred.color,
          initialBalance: nextInitialBalance,
          creditLimit: summaryData.creditLimit || baseProd.creditLimit,
          statementDay: summaryData.statementDay || baseProd.statementDay,
          dueDay: summaryData.dueDay || baseProd.dueDay,
          interestRateEA: summaryData.interestRateEA || baseProd.interestRateEA || 28,
          minimumPayment: summaryData.minimumPayment || baseProd.minimumPayment,
        },
        existingProd?.id
      );
    }

    if (/^\d{4}-\d{2}$/.test(report.monthKey) && report.monthKey !== monthKey) {
      setMonthKey(report.monthKey);
    }
    triggerCelebration();
    showToast(
      cardSummaryToSync
        ? `Extracto conciliado y saldo actualizado en ${cardSummaryToSync.accountName}`
        : 'Extracto conciliado y reflejado en Movimientos'
    );
  };

  const handleSaveFinancialProduct = async (
    input: Omit<FinancialAccountRecord, 'id' | 'userId' | 'isVirtual'>,
    existingId?: string
  ) => {
    if (!uid) return;
    await upsertFinancialAccount(uid, input, existingId);
    if (profile && !profile.accounts.includes(input.name) && profile.accounts.length < 15) {
      const nextAccounts = [...profile.accounts, input.name];
      await updateUserProfileSettings(uid, { accounts: nextAccounts });
      setProfile({ ...profile, accounts: nextAccounts });
    }
    showToast(`Producto guardado: ${input.name}`);
  };

  const handleDeleteFinancialProduct = async (product: FinancialAccountRecord) => {
    if (!uid) return;
    if (!product.isVirtual) {
      await deleteFinancialAccount(uid, product.id);
    }
    if (profile && profile.accounts.includes(product.name) && profile.accounts.length > 1) {
      const nextAccounts = profile.accounts.filter((a) => a !== product.name);
      await updateUserProfileSettings(uid, { accounts: nextAccounts });
      setProfile({ ...profile, accounts: nextAccounts });
    }
    showToast(`Producto eliminado: ${product.name}`);
  };

  const handleSaveSettings = async (patch: {
    catName: string;
    currency: CurrencyCode;
    monthlyIncomeGoal: number;
    savingsGoalPercent: number;
    accounts: string[];
  }) => {
    if (!uid || !profile) return;
    await updateUserProfileSettings(uid, patch);
    setProfile({ ...profile, ...patch });
    showToast('Ajustes guardados');
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-2xl border-2 border-[#0071E3] border-t-transparent animate-spin" />
          <p className="text-xs text-[#6E6E73] font-medium">Cargando tu espacio financiero...</p>
        </div>
      </div>
    );
  }

  if (needsAuth || !user) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    mobileLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: 'Resumen', mobileLabel: 'Inicio', icon: LayoutGrid },
    { id: 'accounts', label: 'Cuentas', mobileLabel: 'Cuentas', icon: Wallet },
    { id: 'movements', label: 'Movimientos', mobileLabel: 'Movs.', icon: ListOrdered },
    { id: 'subscriptions', label: 'Suscripciones', mobileLabel: 'Fijos', icon: Repeat },
    { id: 'plan', label: 'Presupuesto', mobileLabel: 'Plan', icon: Target },
    { id: 'reconcile', label: 'Conciliar', mobileLabel: 'PDF', icon: FileCheck2 },
    { id: 'chat', label: catName, mobileLabel: catName, icon: MessageCircleHeart },
  ];

  return (
    <div className="min-h-screen bg-[#F5F5F7] text-[#1D1D1F] flex">
      {/* Desktop Left Sidebar (Apple macOS / iPadOS Style) */}
      <aside className="no-print hidden lg:flex lg:flex-col w-64 shrink-0 bg-white/85 backdrop-blur-md border-r border-black/[0.06] sticky top-0 h-screen p-5 justify-between">
        <div>
          <div className="px-2 pt-1 pb-6">
            <span className="font-display text-lg font-bold tracking-tight text-[#1D1D1F] whitespace-nowrap">
              Miel Finanzas
            </span>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#0071E3] text-white font-semibold'
                      : 'text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Compact Interactive Cream Cat Card in Sidebar */}
          <div className="mt-8 p-4 rounded-2xl bg-[#FAF8F5] border border-black/[0.06]">
            <div className="flex items-center gap-3">
              <CatMascot
                mood={effectiveCatMood}
                catName={catName}
                size="sm"
                onPet={(msg) => showToast(`${catName}: ${msg}`)}
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#1D1D1F] truncate">{catName}</p>
                <p className="text-[11px] text-[#6E6E73] truncate">
                  Salud {analytics.healthScore}/100
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className="mt-3 w-full py-2 rounded-xl bg-white border border-black/[0.06] text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
            >
              Abrir chat rápido
            </button>
          </div>
        </div>

        <div className="space-y-1.5 pt-4 border-t border-black/[0.06]">
          <button
            type="button"
            onClick={() => {
              setImportInitialTab('gmail');
              setImportModalOpen(true);
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
          >
            <Upload className="w-4 h-4 text-[#0071E3]" />
            Importar Gmail / CSV
          </button>
          <button
            type="button"
            onClick={() => setCategoriesModalOpen(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors"
          >
            <FolderTree className="w-4 h-4 text-[#C89B63]" />
            Categorías y subcategorías
          </button>
          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F] transition-colors"
          >
            <Settings className="w-4 h-4" />
            Ajustes y cuentas
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="no-print flex-1 min-w-0 flex flex-col pb-20 lg:pb-8">
        {/* Clean Top Bar */}
        <header className="sticky top-0 z-30 bg-[#F5F5F7]/85 backdrop-blur-md border-b border-black/[0.06] px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-base font-bold tracking-tight text-[#1D1D1F] whitespace-nowrap">
              Miel
            </span>

            {/* Month Switcher */}
            <div className="flex items-center gap-1 bg-white border border-black/[0.06] rounded-xl p-1">
              <button
                type="button"
                onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
                aria-label="Mes anterior"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-semibold text-[#1D1D1F] whitespace-nowrap">
                {formatMonthLabel(monthKey)}
              </span>
              <button
                type="button"
                onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
                aria-label="Mes siguiente"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              aria-label="Ajustes"
              className="lg:hidden w-10 h-10 rounded-xl bg-white border border-black/[0.06] flex items-center justify-center text-[#1D1D1F]"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingTx(null);
                setPrefillDraft(null);
                setTxModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#0071E3] text-white text-xs font-semibold hover:bg-[#0077ED] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Registrar
            </button>
          </div>
        </header>

        {/* Active View */}
        <main className="w-full max-w-6xl mx-auto px-4 sm:px-8 pt-6 flex-1">
          {!profileReady ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-28 rounded-2xl bg-white border border-black/[0.06] animate-pulse"
                />
              ))}
            </div>
          ) : activeTab === 'home' ? (
            <OverviewView
              catName={catName}
              currency={currency}
              analytics={{ ...analytics, catMood: effectiveCatMood }}
              recentTransactions={monthTransactions}
              onOpenChat={(prompt) => {
                if (prompt) setChatDraftPrompt(prompt);
                setActiveTab('chat');
              }}
              onOpenImport={(tab) => {
                setImportInitialTab(tab);
                setImportModalOpen(true);
              }}
              onOpenAddTx={() => {
                setEditingTx(null);
                setPrefillDraft(null);
                setTxModalOpen(true);
              }}
              onEditTx={(tx) => {
                setEditingTx(tx);
                setPrefillDraft(null);
                setTxModalOpen(true);
              }}
              onNavigateTab={setActiveTab}
            />
          ) : activeTab === 'accounts' ? (
            <AccountsView
              catName={catName}
              currency={currency}
              monthKey={monthKey}
              products={mergedProducts}
              allTransactions={transactions}
              onSaveProduct={handleSaveFinancialProduct}
              onDeleteProduct={handleDeleteFinancialProduct}
              onUploadStatementForAccount={(accName) => {
                setReconcilePreselectedAccount(accName);
                setActiveTab('reconcile');
              }}
              onQuickPayCard={(draft) => {
                setEditingTx(null);
                setPrefillDraft(draft);
                setTxModalOpen(true);
              }}
              onOpenCategories={() => setCategoriesModalOpen(true)}
            />
          ) : activeTab === 'movements' ? (
            <MovementsView
              transactions={monthTransactions}
              allTransactions={transactions}
              reconciliations={reconciliations}
              allCategories={allCategories}
              monthKey={monthKey}
              currency={currency}
              accounts={accounts}
              onAddNew={() => {
                setEditingTx(null);
                setPrefillDraft(null);
                setTxModalOpen(true);
              }}
              onEdit={(tx) => {
                setEditingTx(tx);
                setPrefillDraft(null);
                setTxModalOpen(true);
              }}
              onOpenReconcile={() => setActiveTab('reconcile')}
              onOpenPdfReport={() => setPdfReportOpen(true)}
              onOpenCategories={() => setCategoriesModalOpen(true)}
              onSelectMonth={(mk) => setMonthKey(mk)}
            />
          ) : activeTab === 'subscriptions' ? (
            <SubscriptionsView
              monthKey={monthKey}
              currency={currency}
              accounts={accounts}
              allCategories={allCategories}
              recurringPayments={recurringPayments}
              allTransactions={transactions}
              onOpenCategories={() => setCategoriesModalOpen(true)}
              onAddRecurring={async (item: RecurringPaymentInput) => {
                if (!uid) return;
                await addRecurringPayment(uid, item);
                showToast(`Agregado al control: ${item.title}`);
              }}
              onUpdateRecurring={async (id, item) => {
                if (!uid) return;
                await updateRecurringPayment(uid, id, item);
                showToast(`Actualizado: ${item.title}`);
              }}
              onToggleActive={async (id, active) => {
                if (!uid) return;
                await toggleRecurringActive(uid, id, active);
                showToast(active ? 'Suscripción reactivada' : 'Suscripción pausada');
              }}
              onRecordPayment={handleRecordRecurringPayment}
              onUndoPaidForMonth={async (id) => {
                if (!uid) return;
                await markRecurringPaidForMonth(uid, id, '');
                showToast('Estado de pago reiniciado');
              }}
              onDeleteRecurring={async (id) => {
                if (!uid) return;
                await deleteRecurringPayment(uid, id);
                showToast('Suscripción o pago eliminado');
              }}
            />
          ) : activeTab === 'plan' ? (
            <PlanView
              monthKey={monthKey}
              currency={currency}
              accounts={accounts}
              allCategories={allCategories}
              analytics={analytics}
              budgets={budgets}
              recurringPayments={recurringPayments}
              onOpenCategories={() => setCategoriesModalOpen(true)}
              onOpenSubscriptions={() => setActiveTab('subscriptions')}
              onSaveBudget={async (cat, lim, existingId) => {
                if (!uid) return;
                await upsertBudget(uid, cat, monthKey, lim, existingId);
                showToast(`Presupuesto guardado para ${cat}`);
              }}
              onDeleteBudget={async (id) => {
                if (!uid) return;
                await deleteBudget(uid, id);
                showToast('Presupuesto eliminado');
              }}
              onAddRecurring={async (item) => {
                if (!uid) return;
                await addRecurringPayment(uid, item);
                showToast(`Pago programado: ${item.title}`);
              }}
              onMarkRecurringPaid={handleMarkRecurringPaid}
              onDeleteRecurring={async (id) => {
                if (!uid) return;
                await deleteRecurringPayment(uid, id);
                showToast('Pago programado eliminado');
              }}
            />
          ) : activeTab === 'reconcile' ? (
            <ReconcileView
              monthKey={monthKey}
              currency={currency}
              accounts={accounts}
              allCategories={allCategories}
              allTransactions={transactions}
              reports={reconciliations}
              preselectedAccount={reconcilePreselectedAccount}
              onImportMissing={handleCompleteReconciliation}
              onOpenMonthlyPdfReport={() => setPdfReportOpen(true)}
            />
          ) : (
            <CatChatPanel
              catName={catName}
              currency={currency}
              accounts={accounts}
              mood={effectiveCatMood}
              moodMessage={analytics.catStatusMessage}
              messages={chatMessages}
              financialSummary={financialSummaryForAi}
              onSendMessage={handleChatSend}
              onSaveExtracted={handleSaveExtractedFromChat}
              onEditExtracted={(draft) => {
                setEditingTx(null);
                setPrefillDraft(draft);
                setTxModalOpen(true);
              }}
              onOpenWhatsAppTool={() => setWhatsAppModalOpen(true)}
              initialDraftText={chatDraftPrompt}
              onConsumeInitialDraft={() => setChatDraftPrompt(undefined)}
            />
          )}
        </main>
      </div>

      {/* Mobile Apple-style Bottom Tab Bar (Thumb-Zone Ergonomics) */}
      <nav className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/92 backdrop-blur-md border-t border-black/[0.08] px-1">
        <div className="grid grid-cols-7 h-16 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                  active ? 'text-[#0071E3]' : 'text-[#8E8E93]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium mt-1 truncate max-w-[56px]">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <TransactionModal
        open={txModalOpen}
        currency={currency}
        accounts={accounts}
        allCategories={allCategories}
        editingTx={editingTx}
        prefillDraft={prefillDraft}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
          setPrefillDraft(null);
        }}
        onOpenCategories={() => setCategoriesModalOpen(true)}
        onSave={handleSaveTransaction}
        onDelete={handleDeleteTransaction}
      />

      <CategoriesModal
        open={categoriesModalOpen}
        allCategories={allCategories}
        customCategories={customCategories}
        onAddCategory={async (input) => {
          if (!uid) return;
          await addCustomCategory(uid, input);
          showToast(
            input.parentCategory
              ? `Subcategoría creada: ${input.name}`
              : `Categoría creada: ${input.name}`
          );
        }}
        onDeleteCategory={async (id) => {
          if (!uid) return;
          await deleteCustomCategory(uid, id);
          showToast('Categoría eliminada');
        }}
        onClose={() => setCategoriesModalOpen(false)}
      />

      <ImportModal
        open={importModalOpen}
        initialTab={importInitialTab}
        currency={currency}
        accounts={accounts}
        hasGmailToken={Boolean(gmailToken)}
        existingExternalIds={existingExternalIds}
        onReconnectGmail={handleReconnectGmail}
        onImportTransactions={handleImportTransactions}
        onClose={() => setImportModalOpen(false)}
      />

      <WhatsAppModal
        open={whatsAppModalOpen}
        currency={currency}
        accounts={accounts}
        onClose={() => setWhatsAppModalOpen(false)}
        onImportTransactions={async (rows) => {
          await handleImportTransactions(rows, 'whatsapp');
        }}
      />

      <SettingsModal
        open={settingsModalOpen}
        profile={profile}
        userEmail={user.email || ''}
        onClose={() => setSettingsModalOpen(false)}
        onSave={handleSaveSettings}
        onSignOut={async () => {
          setSettingsModalOpen(false);
          await logout();
        }}
      />

      <PdfReportModal
        open={pdfReportOpen}
        monthKey={monthKey}
        currency={currency}
        transactions={monthTransactions}
        onClose={() => setPdfReportOpen(false)}
      />

      {/* Quiet Toast Feedback */}
      {toast && (
        <div className="no-print fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 max-w-sm bg-[#1D1D1F] text-white text-xs font-medium px-4 py-3 rounded-2xl shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
