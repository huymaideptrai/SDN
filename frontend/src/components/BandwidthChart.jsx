import { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';

const WINDOW_MS = 60_000;
const TICK_MS = 15_000;

const THEME_PALETTES = {
    dark: {
        tx: '#0ea5e9',
        rx: '#3b82f6',
        afterQos: '#f59e0b',
        limit: '#ef4444',
        grid: '#1e293b',
        axis: { stroke: '#334155', tick: { fill: '#94a3b8', fontSize: 12 } },
        tooltip: { background: '#111827', border: '1px solid #334155', borderRadius: 4, fontSize: 12 },
        tooltipLabel: { color: '#f1f5f9' },
        legend: { fontSize: 12, color: '#94a3b8' },
    },
    light: {
        tx: '#0284c7',
        rx: '#2563eb',
        afterQos: '#d97706',
        limit: '#dc2626',
        grid: '#e2e8f0',
        axis: { stroke: '#cbd5e1', tick: { fill: '#475569', fontSize: 12 } },
        tooltip: { background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: 4, fontSize: 12, boxShadow: '0 4px 12px rgba(15,23,42,0.08)' },
        tooltipLabel: { color: '#0f172a' },
        legend: { fontSize: 12, color: '#475569' },
    },
};

const useCurrentTheme = () => {
    const [theme, setTheme] = useState(() => document.documentElement.getAttribute('data-theme') || 'dark');
    useEffect(() => {
        const handler = (e) => setTheme(e.detail || document.documentElement.getAttribute('data-theme') || 'dark');
        window.addEventListener('sdn:theme-change', handler);
        const observer = new MutationObserver(() => {
            setTheme(document.documentElement.getAttribute('data-theme') || 'dark');
        });
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
        return () => {
            window.removeEventListener('sdn:theme-change', handler);
            observer.disconnect();
        };
    }, []);
    return theme;
};

const clock = (ms) => new Date(ms).toLocaleTimeString('vi-VN', { hour12: false });
const has = (data, key) => data.some(d => d[key] !== undefined && d[key] !== null);

/**
 * Trục thời gian cố định 60 giây, trượt theo mẫu mới nhất.
 * data: [{ts, tx, rx, rxAfter?, txOffered?}]
 *  - rxAfter  : QoS chiều vào - lưu lượng sau meter (rx đếm trước meter)
 *  - txOffered: QoS chiều ra  - lưu lượng muốn gửi trước meter (tx đã là sau meter)
 */
const BandwidthChart = ({ data, now, limitIn, limitOut }) => {
    const theme = useCurrentTheme();
    const colors = THEME_PALETTES[theme] || THEME_PALETTES.dark;

    const end = now ?? data[data.length - 1]?.ts ?? 0;
    const start = end - WINDOW_MS;
    const ticks = [];
    for (let t = Math.ceil(start / TICK_MS) * TICK_MS; t <= end; t += TICK_MS) ticks.push(t);
    const hasIn = has(data, 'rxAfter');
    const hasOut = has(data, 'txOffered');
    const maxLimit = Math.max(limitIn ?? 0, limitOut ?? 0);

    return (
        <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -8 }}>
                    <CartesianGrid stroke={colors.grid} vertical={false} />
                    <XAxis dataKey="ts" type="number" scale="time" domain={[start, end]} ticks={ticks}
                        allowDataOverflow tickFormatter={clock} {...colors.axis} />
                    <YAxis {...colors.axis} width={56} domain={[0, (max) => Math.max(max, maxLimit, 1) * 1.1]}
                        tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}G` : v >= 10 ? Math.round(v) : Number(v.toFixed(1)))} />
                    <Tooltip
                        contentStyle={colors.tooltip}
                        labelStyle={colors.tooltipLabel}
                        labelFormatter={clock}
                        formatter={(v, name) => [`${Number(v).toLocaleString('vi-VN')} Mbps`, name]}
                    />
                    <Legend wrapperStyle={colors.legend} iconType="plainline" />
                    {limitIn && (
                        <ReferenceLine y={limitIn} stroke={colors.limit} strokeDasharray="4 4" ifOverflow="extendDomain"
                            label={{ value: `QoS vào ${limitIn} Mbps`, fill: colors.limit, fontSize: 12, position: 'insideTopRight' }} />
                    )}
                    {limitOut && (
                        <ReferenceLine y={limitOut} stroke={colors.limit} strokeDasharray="2 4" ifOverflow="extendDomain"
                            label={{ value: `QoS ra ${limitOut} Mbps`, fill: colors.limit, fontSize: 12, position: limitIn ? 'insideBottomRight' : 'insideTopRight' }} />
                    )}
                    <Line type="monotone" dataKey="tx" name={hasOut ? 'TX (sau QoS)' : 'TX'} stroke={colors.tx} strokeWidth={2} dot={false} isAnimationActive={false} />
                    {hasOut && (
                        <Line type="monotone" dataKey="txOffered" name="TX muốn gửi" stroke={colors.tx} strokeWidth={1.5}
                            strokeDasharray="5 3" strokeOpacity={0.6} dot={false} isAnimationActive={false} connectNulls />
                    )}
                    <Line type="monotone" dataKey="rx" name={hasIn ? 'RX (đến port)' : 'RX'} stroke={colors.rx} strokeWidth={2} dot={false} isAnimationActive={false} />
                    {hasIn && (
                        <Line type="monotone" dataKey="rxAfter" name="RX sau QoS" stroke={colors.afterQos} strokeWidth={2}
                            strokeDasharray="5 3" dot={false} isAnimationActive={false} connectNulls />
                    )}
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
};

export default BandwidthChart;
