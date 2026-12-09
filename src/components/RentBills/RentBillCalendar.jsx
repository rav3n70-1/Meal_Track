// Minimal modern payment calendar with calm surfaces and semantic status dots
import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useRentBills } from '../../context/RentBillsContext';

const monthLabel = (date) => date.toLocaleDateString('en-US', { month: 'short' });

const RentBillCalendar = () => {
  const { rentBills } = useRentBills();
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());

  const months = useMemo(() => {
    const arr = [];
    for (let m = 0; m < 12; m++) {
      arr.push(new Date(selectedYear, m, 1));
    }
    return arr;
  }, [selectedYear]);

  const { perMonth, yearTotal, yearPaid, yearBills } = useMemo(() => {
    const map = {};
    months.forEach((d) => {
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      map[key] = { total: 0, paid: 0, count: 0, paidCount: 0 };
    });

    let totalSum = 0;
    let paidSum = 0;
    let billSum = 0;

    rentBills.forEach((bill) => {
      if (!bill.dueDate) return;
      const d = new Date(bill.dueDate);
      const key = `${d.getFullYear()}-${d.getMonth()}`;
      if (!map[key]) return;
      const bTotal = parseFloat(bill.totalAmount) || 0;
      const bPaid = parseFloat(bill.paidAmount) || 0;
      map[key].total += bTotal;
      map[key].paid += bPaid;
      map[key].count += 1;
      if (bill.status === 'paid') map[key].paidCount += 1;
      totalSum += bTotal;
      paidSum += bPaid;
      billSum += 1;
    });

    return { perMonth: map, yearTotal: totalSum, yearPaid: paidSum, yearBills: billSum };
  }, [rentBills, months]);

  const currentMonthIdx = new Date().getMonth();
  const isCurrentYear = selectedYear === new Date().getFullYear();

  return (
    <div className="rounded-2xl border border-border/70 bg-card shadow-sm p-4 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Payment calendar</h2>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            {yearBills} {yearBills === 1 ? 'bill' : 'bills'} in {selectedYear} · Collected ৳
            {yearPaid.toFixed(0)} of ৳{yearTotal.toFixed(0)}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 self-start sm:self-auto bg-muted/60 border border-border/60 rounded-xl p-1">
          <button
            type="button"
            onClick={() => setSelectedYear((y) => y - 1)}
            aria-label="Previous year"
            className="p-1.5 rounded-lg hover:bg-card transition-colors"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="px-3 text-sm font-semibold tabular-nums">{selectedYear}</span>
          <button
            type="button"
            onClick={() => setSelectedYear((y) => y + 1)}
            aria-label="Next year"
            className="p-1.5 rounded-lg hover:bg-card transition-colors"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>

      {/* 12-Month Calm Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {months.map((d, idx) => {
          const key = `${d.getFullYear()}-${d.getMonth()}`;
          const info = perMonth[key];
          const fullyPaid = info && info.count > 0 && info.paid >= info.total - 0.01 && info.total > 0;
          const hasAny = info && info.count > 0;
          const pct = info.total > 0 ? Math.min(100, Math.round((info.paid / info.total) * 100)) : 0;
          const isThisMonth = isCurrentYear && idx === currentMonthIdx;

          return (
            <div
              key={idx}
              className={`rounded-2xl border border-border/70 bg-card p-4 flex flex-col justify-between min-h-[116px] hover:border-border transition-colors ${
                isThisMonth ? 'ring-1 ring-primary/40' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      fullyPaid
                        ? 'bg-emerald-500'
                        : hasAny
                        ? 'bg-amber-500'
                        : 'bg-muted-foreground/25'
                    }`}
                  />
                  <span className="text-sm font-semibold text-foreground">{monthLabel(d)}</span>
                </div>
                {isThisMonth && (
                  <span className="text-[11px] font-medium text-primary">Current</span>
                )}
              </div>

              {hasAny ? (
                <div className="mt-3 space-y-2">
                  <div>
                    <p className="text-lg font-semibold tabular-nums text-foreground leading-tight">
                      ৳{(info.total || 0).toFixed(0)}
                    </p>
                    <p className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                      Paid ৳{(info.paid || 0).toFixed(0)} · {info.paidCount}/{info.count}{' '}
                      {info.count === 1 ? 'bill' : 'bills'}
                    </p>
                  </div>
                  <div className="h-1 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        fullyPaid ? 'bg-emerald-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground mt-4">No bills</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default RentBillCalendar;
