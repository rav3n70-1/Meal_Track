import React, { useMemo, useState } from 'react';
import Card, { CardHeader, CardTitle, CardContent } from '../ui/Card';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { parseAnyDate } from '../../utils/pdf/pdfTheme';
import { getDebtAmounts } from '../../utils/calculations';
import { getDisplayName } from '../../utils/displayName';

const toYmd = (dt) => {
  if (!dt) return null;
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const DebtCalendar = ({ debts = [], members = [] }) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDayStr, setSelectedDayStr] = useState(null);

  const memberLookup = useMemo(() => {
    const map = {};
    members.forEach((m) => {
      map[m.uid] = m;
    });
    return map;
  }, [members]);

  const daysInMonth = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const date = new Date(year, month, 1);
    const days = [];
    while (date.getMonth() === month) {
      days.push(new Date(date));
      date.setDate(date.getDate() + 1);
    }
    return days;
  }, [currentDate]);

  // Index debts and payments by YYYY-MM-DD
  const activityByDate = useMemo(() => {
    const map = {};
    const ensure = (key) => {
      if (!map[key]) map[key] = { debtTotal: 0, paidTotal: 0, entries: [] };
      return map[key];
    };

    debts.forEach((debt) => {
      const dt = parseAnyDate(debt.expenseDate || debt.date || debt.createdAt);
      const ymd = toYmd(dt);
      const { original } = getDebtAmounts(debt);
      if (ymd && original > 0) {
        const bucket = ensure(ymd);
        bucket.debtTotal += original;
        bucket.entries.push({ kind: 'debt', debt, amount: original });
      }

      if (Array.isArray(debt.payments)) {
        debt.payments.forEach((p) => {
          const pdt = parseAnyDate(p.date || p.paidAt);
          const pymd = toYmd(pdt);
          const pAmt = parseFloat(p.amount) || 0;
          if (pymd && pAmt > 0) {
            const bucket = ensure(pymd);
            bucket.paidTotal += pAmt;
            bucket.entries.push({ kind: 'payment', debt, payment: p, amount: pAmt });
          }
        });
      }
    });

    return map;
  }, [debts]);

  const prevMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
    setSelectedDayStr(null);
  };

  const nextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
    setSelectedDayStr(null);
  };

  const monthLabel = currentDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const todayStr = toYmd(new Date());
  const firstDayOfMonth = new Date(
    currentDate.getFullYear(),
    currentDate.getMonth(),
    1
  ).getDay();
  const paddingDays = Array(firstDayOfMonth).fill(null);

  const selectedDayInfo = selectedDayStr ? activityByDate[selectedDayStr] : null;

  return (
    <Card className="bg-card border-border">
      <CardHeader>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <CalendarIcon size={18} className="text-primary" />
            <CardTitle>Debt & Settlement Calendar</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="p-1.5 hover:bg-accent rounded-full transition-colors"
              onClick={prevMonth}
            >
              <ChevronLeft size={16} />
            </button>
            <span className="font-medium min-w-[130px] text-center text-sm">{monthLabel}</span>
            <button
              type="button"
              className="p-1.5 hover:bg-accent rounded-full transition-colors"
              onClick={nextMonth}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
            <div key={day}>{day}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {paddingDays.map((_, index) => (
            <div key={`pad-${index}`} className="h-16 sm:h-20 bg-muted/20 rounded-md" />
          ))}
          {daysInMonth.map((date) => {
            const dateStr = toYmd(date);
            const dayData = activityByDate[dateStr];
            const debtTotal = dayData?.debtTotal || 0;
            const paidTotal = dayData?.paidTotal || 0;
            const isToday = dateStr === todayStr;
            const isSelected = dateStr === selectedDayStr;

            return (
              <div
                key={dateStr}
                onClick={() => dayData && setSelectedDayStr(dateStr === selectedDayStr ? null : dateStr)}
                className={`h-16 sm:h-20 p-0.5 sm:p-1 rounded-md border flex flex-col justify-between overflow-hidden transition-colors ${
                  isSelected
                    ? 'border-primary ring-2 ring-primary/30 bg-primary/5'
                    : isToday
                    ? 'border-primary/50 bg-primary/5'
                    : 'border-border bg-background'
                } ${dayData ? 'cursor-pointer hover:border-primary/50' : ''}`}
              >
                <div className="text-[11px] sm:text-xs text-right text-muted-foreground pr-0.5">
                  {date.getDate()}
                </div>
                <div className="space-y-0.5">
                  {debtTotal > 0 && (
                    <div className="text-[9px] sm:text-[10px] font-bold text-red-600 dark:text-red-400 text-center bg-red-500/10 rounded py-0.5 truncate px-0.5">
                      -৳{debtTotal.toFixed(0)}
                    </div>
                  )}
                  {paidTotal > 0 && (
                    <div className="text-[9px] sm:text-[10px] font-bold text-green-600 dark:text-green-400 text-center bg-green-500/10 rounded py-0.5 truncate px-0.5">
                      +৳{paidTotal.toFixed(0)}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Day Breakdown */}
        {selectedDayStr && selectedDayInfo && (
          <div className="p-3 rounded-lg border border-border bg-accent/40 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Activity on {selectedDayStr} ({selectedDayInfo.entries.length})
            </p>
            <div className="space-y-1.5">
              {selectedDayInfo.entries.map((entry, idx) => {
                const debtor = memberLookup[entry.debt.debtor];
                const creditor = memberLookup[entry.debt.creditor];
                return (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center justify-between gap-2 text-xs p-2 rounded bg-background border border-border"
                  >
                    <span>
                      {entry.kind === 'payment' ? 'Payment: ' : 'Debt: '}
                      <strong>{getDisplayName(debtor)}</strong> →{' '}
                      <strong>{getDisplayName(creditor)}</strong>
                      {entry.payment?.notes
                        ? ` (${entry.payment.notes})`
                        : entry.debt?.reason
                        ? ` (${entry.debt.reason})`
                        : ''}
                    </span>
                    <span
                      className={`font-bold ${
                        entry.kind === 'payment'
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {entry.kind === 'payment' ? '+' : ''}৳{entry.amount.toFixed(2)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default DebtCalendar;
