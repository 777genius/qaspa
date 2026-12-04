import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import type { FeeHistoryPoint } from "../../hooks/useAnalyticsHistory";

interface Props {
  data: FeeHistoryPoint[];
  title: string;
}

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function LineChartComponent({ data, title }: Props) {
  const chartData = data.map((point) => ({
    time: formatTime(point.timestamp),
    low: point.low,
    normal: point.normal,
    high: point.high,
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
        <LineChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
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
            tickFormatter={(value) => `${value}`}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#1e293b",
              border: "1px solid #334155",
              borderRadius: "8px",
              color: "#f1f5f9",
            }}
            formatter={(value, name) => {
              const labels: Record<string, string> = {
                low: "Low Priority",
                normal: "Normal Priority",
                high: "High Priority",
              };
              const label = name === undefined ? "Value" : labels[String(name)] || String(name);
              return [value === undefined ? "N/A" : `${value} sompi/gram`, label];
            }}
          />
          <Legend
            wrapperStyle={{ color: "#9ca3af", fontSize: 12 }}
            formatter={(value) => {
              const labels: Record<string, string> = {
                low: "Low",
                normal: "Normal",
                high: "High",
              };
              return labels[value] || value;
            }}
          />
          <Line
            type="monotone"
            dataKey="low"
            stroke="#22c55e"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
          />
          <Line
            type="monotone"
            dataKey="normal"
            stroke="#eab308"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
          />
          <Line
            type="monotone"
            dataKey="high"
            stroke="#ef4444"
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
