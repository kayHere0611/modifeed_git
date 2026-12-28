import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Wallet, TrendingDown, TrendingUp, Utensils, Car, ShoppingBag, Receipt, Film,
  Plus, Search, Trash2, Sparkles, Calendar, Edit3, Check, PieChart,
  ArrowUpRight, ArrowDownRight, Flame, ShieldCheck, Bot, ListOrdered,
  PlusCircle, MessageSquare, X, Send, LogOut, UserCheck,
} from 'lucide-react';
import {
  type UserProfile,
  type TxRecord,
  registerUser,
  loginUser,
  getUserTransactions,
  putTransaction,
  deleteTransactionById,
  getUserBudget,
  setUserBudget,
} from './db/localDb';
import { buildClientSuggestions, replyToPrompt } from './ai/clientAdvisor';

const CATEGORIES = [
  { id: 'food', label: 'Food & Dining', shortLabel: 'Food', icon: Utensils, colorHex: '#fb7185', gradient: 'from-orange-400 to-rose-500', badgeBg: 'bg-rose-500/15 text-rose-300 border-rose-500/40', pillActive: 'bg-gradient-to-r from-orange-500 to-rose-500 text-white border-transparent', defaultLimit: 10000 },
  { id: 'transport', label: 'Transport & Fuel', shortLabel: 'Transport', icon: Car, colorHex: '#38bdf8', gradient: 'from-cyan-400 to-blue-500', badgeBg: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40', pillActive: 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white border-transparent', defaultLimit: 6000 },
  { id: 'shopping', label: 'Shopping & Lifestyle', shortLabel: 'Shopping', icon: ShoppingBag, colorHex: '#e879f9', gradient: 'from-purple-400 to-fuchsia-500', badgeBg: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/40', pillActive: 'bg-gradient-to-r from-purple-500 to-fuchsia-500 text-white border-transparent', defaultLimit: 9000 },
  { id: 'bills', label: 'Bills & Utilities', shortLabel: 'Bills', icon: Receipt, colorHex: '#fbbf24', gradient: 'from-amber-400 to-yellow-500', badgeBg: 'bg-amber-500/15 text-amber-300 border-amber-500/40', pillActive: 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 border-transparent', defaultLimit: 10000 },
  { id: 'entertainment', label: 'Entertainment', shortLabel: 'Entertainment', icon: Film, colorHex: '#818cf8', gradient: 'from-indigo-400 to-pink-500', badgeBg: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40', pillActive: 'bg-gradient-to-r from-indigo-500 to-pink-500 text-white border-transparent', defaultLimit: 5000 },
];

const DEMO_EXPENSES = [
  { title: 'Swiggy Instamart Groceries', amount: 890, category: 'food' },
  { title: 'Shell V-Power Fuel Refill', amount: 1850, category: 'transport' },
  { title: 'Amazon Gadget Accessories', amount: 1499, category: 'shopping' },
  { title: 'Spotify & Netflix Bundle', amount: 649, category: 'entertainment' },
  { title: 'Mahanagar Piped Gas Bill', amount: 1120, category: 'bills' },
];

const currentMonthKey = () => new Date().toISOString().slice(0, 7);
const formatINR = (num: number) => `₹${Math.round(num).toLocaleString('en-IN')}`;

export default function App() {
  // Auth State
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  // App State
  const [activeTab, setActiveTab] = useState<'transactions' | 'analysis' | 'add'>('transactions');
  const [monthlyBudget, setMonthlyBudget] = useState(40000);
  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState('40000');
  const [transactions, setTransactions] = useState<TxRecord[]>([]);

  // Form & Filter State
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [titleInput, setTitleInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('food');
  const [dateInput, setDateInput] = useState(() => new Date().toISOString().split('T')[0]);
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  // Chatbot State
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([
    { id: 'welcome', sender: 'bot', text: "Hi! I'm SpendGlow AI (running locally). Ask about your top spend, daily safe limit, or savings tips." },
  ]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3000);
  };

  // Load user-scoped IndexedDB data on login
  useEffect(() => {
    if (!user) return;
    let active = true;
    (async () => {
      const [txs, savedBudget] = await Promise.all([
        getUserTransactions(user.userId),
        getUserBudget(user.userId, currentMonthKey()),
      ]);
      if (!active) return;
      setTransactions(txs);
      const b = savedBudget ?? 40000;
      setMonthlyBudget(b);
      setBudgetDraft(String(b));
    })();
    return () => { active = false; };
  }, [user]);

  useEffect(() => {
    if (chatOpen) chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatOpen]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const profile = authMode === 'register'
        ? await registerUser(username, displayName, password)
        : await loginUser(username, password);
      setUser(profile);
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    }
  };

  const handleLogout = () => {
    setUser(null);
    setTransactions([]);
    setMonthlyBudget(40000);
    setChatOpen(false);
    setChatMessages([
      { id: 'welcome', sender: 'bot', text: "Hi! I'm SpendGlow AI (running locally). Ask about your top spend, daily safe limit, or savings tips." },
    ]);
  };

  const metrics = useMemo(() => {
    const expenses = transactions.filter((t) => t.type === 'expense');
    const totalSpent = expenses.reduce((sum, t) => sum + t.amount, 0);
    const extraIncome = transactions.filter((t) => t.type === 'income').reduce((sum, t) => sum + t.amount, 0);
    const effectiveBudget = monthlyBudget + extraIncome;
    const remainingBudget = effectiveBudget - totalSpent;
    const percentUsed = effectiveBudget > 0 ? Math.min(100, Math.round((totalSpent / effectiveBudget) * 100)) : 0;

    const now = new Date();
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysLeft = Math.max(1, lastDay - now.getDate() + 1);
    const dailySafeToSpend = Math.max(0, Math.round(remainingBudget / daysLeft));

    const categoryTotals = CATEGORIES.map((cat) => {
      const spent = expenses.filter((t) => t.category === cat.id).reduce((s, t) => s + t.amount, 0);
      return {
        ...cat,
        spent,
        shareOfTotal: totalSpent > 0 ? (spent / totalSpent) * 100 : 0,
        limitUsage: Math.round((spent / cat.defaultLimit) * 100),
      };
    });

    const topCategory = [...categoryTotals].sort((a, b) => b.spent - a.spent)[0];
    const foodDeliveryCount = expenses.filter(
      (t) => t.category === 'food' && /zomato|swiggy|starbucks|cafe|coffee|restaurant/i.test(t.title)
    ).length;
    const overCapCategories = categoryTotals.filter((c) => c.limitUsage >= 80);

    return {
      totalSpent,
      extraIncome,
      effectiveBudget,
      remainingBudget,
      percentUsed,
      daysLeft,
      dailySafeToSpend,
      categoryTotals,
      topCategory,
      foodDeliveryCount,
      overCapCategories,
    };
  }, [transactions, monthlyBudget]);

  const suggestions = useMemo(() => buildClientSuggestions(metrics), [metrics]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      const matchesCat = activeFilter === 'all' || tx.category === activeFilter;
      const matchesSearch = tx.title.toLowerCase().includes(searchQuery.trim().toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [transactions, activeFilter, searchQuery]);

  const handleSaveBudget = async () => {
    if (!user) return;
    const parsed = parseFloat(budgetDraft);
    if (!isNaN(parsed) && parsed > 0) {
      setMonthlyBudget(parsed);
      await setUserBudget(user.userId, currentMonthKey(), parsed);
      showToast(`Monthly budget updated to ${formatINR(parsed)}`);
    }
    setIsEditingBudget(false);
  };

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const amount = parseFloat(amountInput);
    if (!titleInput.trim() || isNaN(amount) || amount <= 0) {
      showToast('Enter a valid title and positive amount.');
      return;
    }
    const newTx: TxRecord = {
      id: `tx-${crypto.randomUUID()}`,
      userId: user.userId,
      title: titleInput.trim(),
      amount,
      category: txType === 'income' ? 'income' : selectedCategory,
      type: txType,
      date: dateInput || new Date().toISOString().split('T')[0],
    };
    await putTransaction(newTx);
    setTransactions((prev) => [newTx, ...prev]);
    setTitleInput('');
    setAmountInput('');
    showToast(txType === 'income' ? `+${formatINR(amount)} added` : `Logged ${formatINR(amount)}`);
    setActiveTab('transactions');
  };

  const handleAddDemo = async () => {
    if (!user) return;
    const s = DEMO_EXPENSES[Math.floor(Math.random() * DEMO_EXPENSES.length)];
    const newTx: TxRecord = {
      id: `tx-${crypto.randomUUID()}`,
      userId: user.userId,
      title: s.title,
      amount: s.amount,
      category: s.category,
      type: 'expense',
      date: new Date().toISOString().split('T')[0],
    };
    await putTransaction(newTx);
    setTransactions((prev) => [newTx, ...prev]);
    showToast(`Added "${s.title}"`);
  };

  const handleDelete = async (id: string) => {
    await deleteTransactionById(id);
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    showToast('Transaction removed.');
  };

  const handleSendChat = (custom?: string) => {
    const text = (custom ?? chatInput).trim();
    if (!text) return;
    setChatMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text },
      { id: `b-${Date.now() + 1}`, sender: 'bot', text: replyToPrompt(text, metrics) },
    ]);
    if (!custom) setChatInput('');
  };

  // --- LOGIN / REGISTER SCREEN ---
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-emerald-400 via-cyan-400 to-fuchsia-500 p-[2px]">
              <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center">
                <Wallet className="w-5 h-5 text-emerald-400" />
              </div>
            </div>
            <div>
              <h1 className="text-xl font-black bg-gradient-to-r from-white via-cyan-200 to-fuchsia-300 bg-clip-text text-transparent">
                SpendGlow
              </h1>
              <p className="text-xs text-slate-400">Private local DB per user account</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-bold">
            <button
              type="button"
              onClick={() => { setAuthMode('login'); setAuthError(''); }}
              className={`py-2 rounded-lg transition-all ${authMode === 'login' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400'}`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setAuthMode('register'); setAuthError(''); }}
              className={`py-2 rounded-lg transition-all ${authMode === 'register' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400'}`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === 'register' && (
              <div>
                <label className="text-xs font-bold text-slate-400 block mb-1">Display Name</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name"
                  required
                  className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm outline-none"
                />
              </div>
            )}
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. kaveri"
                required
                className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400 block mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={4}
                className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-3.5 py-2.5 text-sm outline-none"
              />
            </div>
            {authError && <p className="text-xs text-rose-400 font-semibold">{authError}</p>}
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 font-black text-sm hover:opacity-95 transition-opacity"
            >
              {authMode === 'login' ? 'Unlock Local Vault' : 'Create Local Vault'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col pb-28">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur-xl border-b border-slate-800 px-4 sm:px-6 py-3.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-400 via-cyan-400 to-fuchsia-500 p-[2px]">
              <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center">
                <Wallet className="w-5 h-5 text-emerald-400" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-black text-lg bg-gradient-to-r from-white via-cyan-200 to-fuchsia-300 bg-clip-text text-transparent">
                  SpendGlow
                </h1>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                  <UserCheck className="w-3 h-3" /> {user.displayName}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Remaining: {formatINR(Math.max(0, metrics.remainingBudget))} • Safe: {formatINR(metrics.dailySafeToSpend)}/day
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAddDemo}
              className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Demo
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed top-20 right-4 z-50 bg-slate-900 border border-cyan-500/50 text-white px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2 text-xs font-semibold">
          <Sparkles className="w-4 h-4 text-cyan-400" /> {toast}
        </div>
      )}

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'transactions' && (
          <section className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-black uppercase tracking-wider">
                Transactions ({filteredTransactions.length})
              </h2>
              <div className="relative sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search merchant..."
                  className="w-full bg-slate-950 border border-slate-800 focus:border-cyan-400 rounded-xl pl-9 pr-3 py-2 text-xs outline-none"
                />
              </div>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setActiveFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border shrink-0 ${activeFilter === 'all' ? 'bg-white text-slate-950 border-white' : 'bg-slate-950 text-slate-400 border-slate-800'}`}
              >
                All ({transactions.length})
              </button>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveFilter(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border shrink-0 ${activeFilter === cat.id ? cat.pillActive : 'bg-slate-950 text-slate-400 border-slate-800'}`}
                >
                  {cat.shortLabel}
                </button>
              ))}
            </div>

            {filteredTransactions.length === 0 ? (
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-10 text-center text-sm text-slate-400">
                No transactions yet for this account. Tap <strong>Add Entry</strong> or <strong>Demo</strong>.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredTransactions.map((tx) => {
                  const isIncome = tx.type === 'income';
                  const catObj = CATEGORIES.find((c) => c.id === tx.category);
                  const IconComp = isIncome ? ArrowDownRight : catObj?.icon || Receipt;
                  return (
                    <div key={tx.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${isIncome ? 'from-emerald-400 to-teal-500 text-slate-950' : `${catObj?.gradient ?? 'from-slate-600 to-slate-700'} text-white`} flex items-center justify-center shrink-0`}>
                          <IconComp className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold truncate">{tx.title}</p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${isIncome ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40' : catObj?.badgeBg}`}>
                              {isIncome ? 'Income' : catObj?.shortLabel}
                            </span>
                            <span className="text-[11px] text-slate-500 font-mono">{tx.date}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className={`text-sm font-black ${isIncome ? 'text-emerald-400' : 'text-white'}`}>
                          {isIncome ? '+' : '-'}{formatINR(tx.amount)}
                        </span>
                        <button type="button" onClick={() => handleDelete(tx.id)} className="p-2 rounded-lg bg-slate-900 hover:bg-rose-500/20 text-slate-500 hover:text-rose-400">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === 'analysis' && (
          <div className="space-y-6">
            <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-3xl bg-slate-900 border border-emerald-500/30 p-5 space-y-3">
                <span className="text-xs font-bold uppercase text-emerald-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" /> Monthly Budget
                </span>
                {isEditingBudget ? (
                  <div className="flex gap-2">
                    <input
                      type="number"
                      value={budgetDraft}
                      onChange={(e) => setBudgetDraft(e.target.value)}
                      className="w-32 bg-slate-950 border border-emerald-500 rounded-xl px-3 py-1 font-bold outline-none"
                    />
                    <button type="button" onClick={handleSaveBudget} className="p-2 rounded-xl bg-emerald-500 text-slate-950">
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <h2 className="text-3xl font-black">{formatINR(metrics.effectiveBudget)}</h2>
                    <button type="button" onClick={() => { setBudgetDraft(String(monthlyBudget)); setIsEditingBudget(true); }} className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white">
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <p className="text-xs text-slate-400">{formatINR(Math.max(0, metrics.remainingBudget))} remaining</p>
              </div>

              <div className="rounded-3xl bg-gradient-to-br from-rose-600 to-purple-700 p-5 space-y-3">
                <span className="text-xs font-bold uppercase text-rose-100 flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-amber-300" /> Total Spent
                </span>
                <h2 className="text-3xl font-black">{formatINR(metrics.totalSpent)}</h2>
                <p className="text-xs text-rose-100 flex items-center gap-1">
                  <TrendingDown className="w-3.5 h-3.5" /> {metrics.percentUsed}% of budget used
                </p>
              </div>

              <div className="rounded-3xl bg-slate-900 border border-cyan-500/30 p-5 space-y-3">
                <span className="text-xs font-bold uppercase text-cyan-400 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4" /> Daily Safe-to-Spend
                </span>
                <h2 className="text-3xl font-black">{formatINR(metrics.dailySafeToSpend)}<span className="text-sm text-slate-400">/day</span></h2>
                <p className="text-xs text-slate-400">{metrics.daysLeft} days left in month</p>
              </div>
            </section>

            <section className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-3">
              <h3 className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400" /> Client-Side AI Suggestions
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {suggestions.map((s) => (
                  <div key={s.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-1">
                    <p className="text-xs font-black text-cyan-300">{s.title}</p>
                    <p className="text-xs text-slate-300 leading-relaxed">{s.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'add' && (
          <section className="max-w-xl mx-auto bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black uppercase">Add Transaction</h2>
              <div className="flex gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-bold">
                <button type="button" onClick={() => setTxType('expense')} className={`px-3 py-1.5 rounded-lg flex items-center gap-1 ${txType === 'expense' ? 'bg-rose-500 text-white' : 'text-slate-400'}`}>
                  <ArrowUpRight className="w-3.5 h-3.5" /> Expense
                </button>
                <button type="button" onClick={() => setTxType('income')} className={`px-3 py-1.5 rounded-lg flex items-center gap-1 ${txType === 'income' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'}`}>
                  <ArrowDownRight className="w-3.5 h-3.5" /> Income
                </button>
              </div>
            </div>

            <form onSubmit={handleAddTransaction} className="space-y-4">
              <input
                type="text"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Merchant / Title"
                required
                className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-4 py-3 text-sm outline-none"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min="1"
                  step="any"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="Amount (₹)"
                  required
                  className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl px-4 py-3 text-sm font-bold outline-none"
                />
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={dateInput}
                    onChange={(e) => setDateInput(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-cyan-400 rounded-xl pl-9 pr-3 py-3 text-xs outline-none"
                  />
                </div>
              </div>
              {txType === 'expense' && (
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((cat) => {
                    const Icon = cat.icon;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${selectedCategory === cat.id ? cat.pillActive : 'bg-slate-950 border-slate-800 text-slate-300'}`}
                      >
                        <Icon className="w-3.5 h-3.5" /> {cat.shortLabel}
                      </button>
                    );
                  })}
                </div>
              )}
              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-cyan-400 to-indigo-500 text-slate-950 font-black text-sm"
              >
                Save to Local DB
              </button>
            </form>
          </section>
        )}
      </main>

      {/* Floating AI Chatbot */}
      <div className="fixed bottom-24 right-4 z-40 flex flex-col items-end">
        {chatOpen && (
          <div className="mb-3 w-[88vw] max-w-sm bg-slate-900 border border-indigo-500/50 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
            <div className="bg-gradient-to-r from-indigo-600 to-fuchsia-600 px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-white text-xs font-black">
                <Bot className="w-4 h-4" /> SpendGlow Local AI
              </div>
              <button type="button" onClick={() => setChatOpen(false)} className="text-white/80 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 h-60 overflow-y-auto space-y-2 bg-slate-950">
              {chatMessages.map((m) => (
                <div key={m.id} className={`text-xs px-3 py-2 rounded-2xl max-w-[85%] ${m.sender === 'user' ? 'ml-auto bg-indigo-600 text-white' : 'mr-auto bg-slate-900 border border-slate-800 text-slate-200'}`}>
                  {m.text}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <div className="px-3 py-2 border-t border-slate-800 flex gap-1.5 overflow-x-auto bg-slate-900">
              {['Top spend?', 'Daily safe limit?', 'How to save?'].map((c) => (
                <button key={c} type="button" onClick={() => handleSendChat(c)} className="shrink-0 px-2.5 py-1 rounded-full bg-slate-950 border border-slate-800 text-[10px] font-bold text-cyan-300">
                  {c}
                </button>
              ))}
            </div>
            <form onSubmit={(e) => { e.preventDefault(); handleSendChat(); }} className="p-2.5 border-t border-slate-800 flex gap-2 bg-slate-900">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask AI..."
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs outline-none"
              />
              <button type="submit" className="p-2 rounded-xl bg-indigo-500 text-white">
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
        <button
          type="button"
          onClick={() => setChatOpen((v) => !v)}
          className="px-4 py-3 rounded-full bg-gradient-to-r from-indigo-600 to-fuchsia-600 text-white font-bold text-xs shadow-xl flex items-center gap-2"
        >
          {chatOpen ? <X className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
          <span>{chatOpen ? 'Close AI' : 'AI Assistant'}</span>
        </button>
      </div>

      {/* Footer Nav */}
      <footer className="fixed bottom-0 inset-x-0 z-30 bg-slate-950/95 backdrop-blur border-t border-slate-800 px-3 py-2">
        <nav className="max-w-3xl mx-auto grid grid-cols-3 gap-2">
          {[
            { id: 'transactions' as const, label: 'Transactions', icon: ListOrdered },
            { id: 'analysis' as const, label: 'Analysis', icon: PieChart },
            { id: 'add' as const, label: 'Add Entry', icon: PlusCircle },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-2.5 rounded-2xl flex items-center justify-center gap-2 text-xs font-extrabold border ${active ? 'bg-cyan-500/15 border-cyan-400/50 text-white' : 'border-transparent text-slate-400'}`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-cyan-400' : ''}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </footer>
    </div>
  );
}