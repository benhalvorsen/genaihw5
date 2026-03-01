import { useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

export default function MetricVsTimeChart({ data, metricField, onEnlarge }) {
  const [enlarged, setEnlarged] = useState(false);

  if (!data?.length) return null;

  const formatDate = (str) => {
    try {
      const d = new Date(str);
      return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: '2-digit' });
    } catch {
      return str;
    }
  };

  const chartData = data.map((d) => ({
    ...d,
    dateLabel: formatDate(d.date),
    value: d.value,
  }));

  const formatValue = (v) => {
    if (v >= 1e9) return `${(v / 1e9).toFixed(1)}B`;
    if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
    if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
    return String(v);
  };

  const handleDownload = () => {
    const csv = ['date,' + metricField + '\n' + chartData.map((d) => `${d.date},${d.value}`).join('\n')];
    const blob = new Blob([csv.join('')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `metric_vs_time_${metricField}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const chart = (
    <div className="metric-vs-time-chart">
      <p className="metric-vs-time-label">{metricField.replace(/_/g, ' ')} vs time</p>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 64 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" vertical={false} />
          <XAxis
            dataKey="dateLabel"
            tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 11 }}
            axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
            tickLine={false}
            angle={-30}
            textAnchor="end"
            interval={0}
          />
          <YAxis
            tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={55}
            tickFormatter={formatValue}
          />
          <Tooltip
            contentStyle={{
              background: 'rgba(15, 15, 35, 0.92)',
              border: '1px solid rgba(255,255,255,0.12)',
              borderRadius: 10,
              color: '#e2e8f0',
            }}
            formatter={(v) => [formatValue(v), metricField]}
            labelFormatter={(l) => l}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke="#818cf8"
            strokeWidth={2}
            dot={{ fill: '#818cf8', r: 4 }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
      <div className="metric-vs-time-actions">
        <button type="button" className="metric-vs-time-btn" onClick={() => setEnlarged(true)}>
          Enlarge
        </button>
        <button type="button" className="metric-vs-time-btn" onClick={handleDownload}>
          Download
        </button>
      </div>
    </div>
  );

  if (enlarged) {
    return (
      <div className="metric-vs-time-lightbox" onClick={() => setEnlarged(false)}>
        <div className="metric-vs-time-lightbox-inner" onClick={(e) => e.stopPropagation()}>
          {chart}
          <button type="button" className="metric-vs-time-close" onClick={() => setEnlarged(false)}>
            ×
          </button>
        </div>
      </div>
    );
  }

  return chart;
}
