import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { HistoryPoint } from "../../hooks/useAnalyticsHistory";

interface Props {
  data: HistoryPoint[];
  title: string;
  color?: string;
  yAxisLabel?: string;
  formatValue?: (value: number) => string;
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function AreaChartComponent({
  data,
  title,
  color = "#8b5cf6",
  yAxisLabel,
  formatValue = (v) => v.toLocaleString(),
}: Props) {
  const chartData = data.map((point) => ({
    time: formatTime(point.timestamp),
    value: point.value,
  }));

  if (chartData.length < 2) {
    return (
      <div className="bg-gray-50 dark:bg-slate-700 rounded-lg p-4">
        <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">{title}</div>
        <div className="h-48 flex items-center justify-center text-gray-500 dark:text-gray-400">
          Collecting data... ({chartData.length}/2 points)
        </div>
      </div>
    );
  }

  return (
    <div className="bg-gray-50 dark:bg-slate-700 rounded-lg p-4">
      <div className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3">{title}</div>
      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
          <defs>
            <linearGradient id={`colorValue-${title}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.3} />
              <stop offset="95%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.3} />
          <XAxis
            dataKey="time"
            tick={{ fill: "#9ca3af", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            tick={{ fill: "#9ca3af", fontSize: 11 }}
            tickLine={false}
            axisLine={false}
            tickFormatter={formatValue}
            label={
              yAxisLabel
                ? { value: yAxisLabel, angle: -90, position: "insideLeft", fill: "#9ca3af" }
                : undefined
            }
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#1e293b",
              border: "1px solid #334155",
              borderRadius: "8px",
              color: "#f1f5f9",
            }}
            formatter={(value) => [typeof value === "number" ? formatValue(value) : "N/A", "Value"]}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            fill={`url(#colorValue-${title})`}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
