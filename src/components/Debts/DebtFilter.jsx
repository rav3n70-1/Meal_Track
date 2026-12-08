import React from 'react';
import Card, { CardContent } from '../ui/Card';
import { Search, X } from 'lucide-react';
import { getDisplayName } from '../../utils/displayName';

const DebtFilter = ({ filter, setFilter, members = [], onClear }) => {
  const hasActiveFilter =
    Boolean(filter.search) ||
    filter.status !== 'all' ||
    filter.type !== 'all' ||
    filter.debtor !== 'all' ||
    filter.creditor !== 'all';

  return (
    <Card className="bg-card border-border">
      <CardContent className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {/* Search */}
          <div className="relative lg:col-span-2">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              size={16}
            />
            <input
              type="text"
              placeholder="Search reason, notes, or member..."
              value={filter.search}
              onChange={(e) => setFilter({ ...filter, search: e.target.value })}
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-background border border-input focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          {/* Status Filter */}
          <select
            value={filter.status}
            onChange={(e) => setFilter({ ...filter, status: e.target.value })}
            className="w-full px-3 py-2 text-sm rounded-lg bg-background border border-input focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="all">All Status</option>
            <option value="active">Active (Unsettled)</option>
            <option value="paid">Paid / Settled</option>
            <option value="pending">Pending Approval</option>
            <option value="rejected">Rejected</option>
          </select>

          {/* Type Filter */}
          <select
            value={filter.type}
            onChange={(e) => setFilter({ ...filter, type: e.target.value })}
            className="w-full px-3 py-2 text-sm rounded-lg bg-background border border-input focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="all">All Types</option>
            <option value="auto">Auto (Expenses)</option>
            <option value="manual">Manual IOUs</option>
          </select>

          {/* Debtor Filter */}
          <select
            value={filter.debtor}
            onChange={(e) => setFilter({ ...filter, debtor: e.target.value })}
            className="w-full px-3 py-2 text-sm rounded-lg bg-background border border-input focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="all">All Debtors</option>
            {members.map((member) => (
              <option key={member.uid} value={member.uid}>
                {getDisplayName(member)}
              </option>
            ))}
          </select>

          {/* Creditor Filter + Clear */}
          <div className="flex gap-2">
            <select
              value={filter.creditor}
              onChange={(e) => setFilter({ ...filter, creditor: e.target.value })}
              className="flex-1 px-3 py-2 text-sm rounded-lg bg-background border border-input focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="all">All Creditors</option>
              {members.map((member) => (
                <option key={member.uid} value={member.uid}>
                  {getDisplayName(member)}
                </option>
              ))}
            </select>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={onClear}
                className="p-2 text-muted-foreground hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors border border-input"
                title="Clear filters"
              >
                <X size={18} />
              </button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default DebtFilter;
