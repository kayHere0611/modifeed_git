export interface AdvisorInput {
  totalSpent: number;
  effectiveBudget: number;
  remainingBudget: number;
  daysLeft: number;
  dailySafeToSpend: number;
  foodDeliveryCount: number;
  topCategory?: { label: string; spent: number; shareOfTotal: number };
  overCapCategories: Array<{ label: string; limitUsage: number }>;
}

export interface Suggestion {
  id: string;
  title: string;
  detail: string;
  estimatedSavings?: number;
}

const fmtINR = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export function buildClientSuggestions(input: AdvisorInput): Suggestion[] {
  const out: Suggestion[] = [];

  if (input.remainingBudget < 0) {
    out.push({
      id: 'over-budget',
      title: 'Budget overrun detected',
      detail: `You are ${fmtINR(Math.abs(input.remainingBudget))} over your monthly pool. Pause non-essential spends until next cycle.`,
    });
  } else {
    out.push({
      id: 'pacing',
      title: 'Daily safe-to-spend pace',
      detail: `Keep daily expenses at or below ${fmtINR(input.dailySafeToSpend)} over the next ${input.daysLeft} days.`,
    });
  }

  if (input.overCapCategories.length > 0) {
    const names = input.overCapCategories
      .map((c) => `${c.label} (${c.limitUsage}%)`)
      .join(', ');
    out.push({
      id: 'cap-warning',
      title: 'Category caps nearing/crossed',
      detail: `Watch ${names}. Adjusting habits now prevents month-end drift.`,
    });
  }

  if (input.foodDeliveryCount >= 2) {
    const est = Math.round((input.topCategory?.spent ?? 2000) * 0.2);
    out.push({
      id: 'food-habit',
      title: 'Delivery & cafe frequency',
      detail: `Spotted ${input.foodDeliveryCount} delivery/cafe orders. Trimming ~20% of top-category spend frees ~${fmtINR(est)}.`,
      estimatedSavings: est,
    });
  }

  if (input.remainingBudget > 0 && out.length < 3) {
    const sweep = Math.round(input.remainingBudget * 0.2);
    out.push({
      id: 'surplus-sweep',
      title: 'Surplus buffer opportunity',
      detail: `Sweeping ${fmtINR(sweep)} (20% of remaining budget) into savings locks in your goal.`,
      estimatedSavings: sweep,
    });
  }

  return out;
}

export function replyToPrompt(prompt: string, input: AdvisorInput): string {
  const q = prompt.toLowerCase();

  if (q.includes('top') || q.includes('highest') || q.includes('most')) {
    if (!input.topCategory || input.topCategory.spent === 0) {
      return 'No expenses logged yet. Add a transaction to unlock spending insights.';
    }
    const trim = Math.round(input.topCategory.spent * 0.2);
    return `Top category: ${input.topCategory.label} at ${fmtINR(input.topCategory.spent)} (${Math.round(input.topCategory.shareOfTotal)}% of outflow). Trimming 20% saves ${fmtINR(trim)}.`;
  }

  if (q.includes('safe') || q.includes('daily') || q.includes('budget') || q.includes('left')) {
    return `You have ${fmtINR(Math.max(0, input.remainingBudget))} left for ${input.daysLeft} days. Safe daily limit: ${fmtINR(input.dailySafeToSpend)}/day.`;
  }

  if (q.includes('save') || q.includes('tip') || q.includes('advice')) {
    const suggestions = buildClientSuggestions(input);
    return suggestions[0]?.detail ?? 'Track a few expenses to get tailored savings tips.';
  }

  return `Spent ${fmtINR(input.totalSpent)} of ${fmtINR(input.effectiveBudget)}. Daily safe limit is ${fmtINR(input.dailySafeToSpend)}/day. Ask "top spend?", "daily safe limit?", or "how to save?".`;
}