import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { useTransactionVolumeHistory } from "../../hooks/useTransactionVolumeHistory";
import numeral from "numeral";

interface Props {
  days?: number;
  showRegularOnly?: boolean;
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function TransactionVolumeChart({ days = 30, showRegularOnly = false }: Props) {
  const { data, isLoading, error } = useTransactionVolumeHistory(days);

  if (isLoading) {
    return (
      <div className="bg-gray-50 dark:bg-slate-700 rounded-lg p-4">
        <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
          Transaction Volume (Last {days} Days)
        </div>
        <div className="h-64 flex items-center justify-center text-gray-500 dark:text-gray-400">
          Loading transaction history...
        </div>
      </div>
    );
  }

  if (error || !data?.counts?.length) {
    return (
      <div className="bg-gray-50 dark:bg-slate-700 rounded-lg p-4">
        <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">
          Transaction Volume (Last {days} Days)
        </div>
        <div className="h-64 flex items-center justify-center text-gray-500 dark:text-gray-400">
          No transaction data available
        </div>
      </div>
    );
  }

  const chartData = data.counts.map((day) => ({
    date: formatDate(day.date),
    fullDate: day.date,
    regular: day.regular,
    coinbase: day.coinbase,
    total: day.total,
  }));

  const formatValue = (value: number) => numeral(value).format("0.[0]a");

  return (
    <div className="bg-gray-50 dark:bg-slate-700 rounded-lg p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="text-sm font-medium text-gray-700 dark:text-gray-300">
          Transaction Volume (Last {days} Days)
        </div>
        <div className="text-xs text-gray-500 dark:text-gray-400">
          Total: {numeral(chartData.reduce((sum, d) => sum + d.total, 0)).format("0,0")} txs
        </div>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.3} />
          <XAxis
            dataKey="date"
            tick={{ fill: "#9ca3af", fontSize: 10 }}
            tickLine={false}
            axisLine={false}
            interval={Math.ceil(chartData.length / 7)}
          />
          <YAxis
            tick={{ fill: "#9ca3af", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={formatValue}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#1e293b",
              border: "1px solid #334155",
              borderRadius: "8px",
              color: "#f1f5f9",
            }}
            formatter={(value, name) => [
              numeral(value as number).format("0,0"),
              name === "regular" ? "Regular TXs" : name === "coinbase" ? "Coinbase TXs" : "Total",
            ]}
            labelFormatter={(label) => {
              const item = chartData.find((d) => d.date === label);
              return item?.fullDate || label;
            }}
          />
          <Legend
            wrapperStyle={{ color: "#9ca3af", fontSize: 12 }}
            formatter={(value) =>
              value === "regular" ? "Regular" : value === "coinbase" ? "Coinbase" : value
            }
          />
          {showRegularOnly ? (
            <Bar dataKey="total" fill="#8b5cf6" radius={[2, 2, 0, 0]} />
          ) : (
            <>
              <Bar dataKey="regular" stackId="a" fill="#8b5cf6" radius={[0, 0, 0, 0]} />
              <Bar dataKey="coinbase" stackId="a" fill="#10b981" radius={[2, 2, 0, 0]} />
            </>
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
