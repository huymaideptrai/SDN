import { useEffect, useRef, useState } from 'react';

const W = 800;
const H = 440;
const STORAGE_KEY = 'sdn.topology.positions.v1';

const THEME_COLORS = {
    dark: {
        link: '#334155', ok: '#10b981', warn: '#f59e0b', hot: '#ef4444',
        switchFill: '#111827', switchStroke: '#0ea5e9', hostFill: '#0f172a', hostStroke: '#3b82f6',
        label: '#f1f5f9', muted: '#94a3b8', tagBg: '#0b0f17',
    },
    light: {
        link: '#cbd5e1', ok: '#059669', warn: '#d97706', hot: '#dc2626',
        switchFill: '#f0fdf4', switchStroke: '#0284c7', hostFill: '#eff6ff', hostStroke: '#2563eb',
        label: '#0f172a', muted: '#475569', tagBg: '#ffffff',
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

const loadSaved = () => {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
        return {};
    }
};
const save = (positions) => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(positions));
    } catch {
        // localStorage có thể bị chặn (chế độ riêng tư) -> chỉ mất tính năng nhớ vị trí
    }
};

// Bố cục mặc định theo tầng: switch không nối host (lõi / dự phòng) ở trên, switch truy cập ở giữa,
// host ở dưới ngay bên dưới switch của nó. Vị trí cố định, không phụ thuộc mô phỏng lực.
const defaultLayout = (nodes, links) => {
    const switches = nodes.filter(n => n.type === 'switch').sort((a, b) => a.dpid - b.dpid);
    const hostOf = {};
    for (const l of links) if (l.port !== undefined) (hostOf[l.target] ||= []).push(l.source);
    const access = switches.filter(s => hostOf[s.id]?.length);
    const core = switches.filter(s => !hostOf[s.id]?.length);
    const pos = {};
    const spread = (list, y) => list.forEach((n, i) => { pos[n.id] = { x: (W * (i + 1)) / (list.length + 1), y }; });
    spread(access.length ? access : switches, core.length && access.length ? H * 0.56 : H * 0.42);
    if (access.length) spread(core, H * 0.17);
    for (const sw of access) {
        const hs = (hostOf[sw.id] || []).sort();
        const gap = Math.min(110, (W / (access.length + 1)) / Math.max(hs.length, 1));
        hs.forEach((h, i) => { pos[h] = { x: pos[sw.id].x + (i - (hs.length - 1) / 2) * gap, y: H * 0.88 }; });
    }
    return pos;
};

const loadColor = (util, colors) => (util === undefined ? colors.link : util >= 0.8 ? colors.hot : util >= 0.5 ? colors.warn : colors.ok);

const Tag = ({ x, y, text, color, tagBg }) => {
    const w = text.length * 6.3 + 8;
    return (
        <g transform={`translate(${x},${y})`} pointerEvents="none">
            <rect x={-w / 2} y={-8} width={w} height={16} rx={3} fill={tagBg} opacity={0.92} stroke="var(--border)" strokeWidth={0.5} />
            <text textAnchor="middle" dominantBaseline="central" fontSize={10.5} fill={color} fontFamily="var(--mono)">{text}</text>
        </g>
    );
};

/**
 * nodes / links: dữ liệu từ /api/sdn/topology
 * linkLoads: { "s1|s2": { util, mbps, detail } } từ /api/sdn/routing (tải theo chiều nặng hơn)
 */
const TopologyMap = ({
    nodes = [],
    links = [],
    linkLoads = {},
    showInterfaces = true,
    layoutVersion = 0,
    selectedDpid = null,
    selectedHostId = null,
    onSelectSwitch = null,
    onSelectHost = null,
}) => {
    const theme = useCurrentTheme();
    const colors = THEME_COLORS[theme] || THEME_COLORS.dark;

    const svgRef = useRef(null);
    const rafRef = useRef(null);
    const [custom, setCustom] = useState(loadSaved);
    const [drag, setDrag] = useState(null);
    const [seenVersion, setSeenVersion] = useState(layoutVersion);

    useEffect(() => {
        return () => {
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
        };
    }, []);

    // "Đặt lại bố cục": cha tăng layoutVersion -> bỏ vị trí tự kéo
    if (layoutVersion !== seenVersion) {
        setSeenVersion(layoutVersion);
        setCustom({});
        save({});
    }

    const base = defaultLayout(nodes, links);
    const pos = (id) => custom[id] || base[id];

    const toSvg = (e) => {
        const pt = svgRef.current.createSVGPoint();
        pt.x = e.clientX;
        pt.y = e.clientY;
        const p = pt.matrixTransform(svgRef.current.getScreenCTM().inverse());
        return { x: Math.max(24, Math.min(W - 24, p.x)), y: Math.max(20, Math.min(H - 28, p.y)) };
    };
    const onMove = (e) => {
        if (!drag) return;
        const pt = toSvg(e);
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
            setCustom(c => ({ ...c, [drag]: pt }));
        });
    };
    const endDrag = () => {
        if (drag) save(custom);
        setDrag(null);
    };

    return (
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="topo-svg" role="img"
            aria-label={`Sơ đồ mạng: ${nodes.filter(n => n.type === 'switch').length} switch, ${nodes.filter(n => n.type === 'host').length} host`}
            onPointerMove={onMove} onPointerUp={endDrag} onPointerLeave={endDrag}>
            {links.map((l) => {
                const a = pos(l.source);
                const b = pos(l.target);
                if (!a || !b) return null;
                const trunk = l.port === undefined;
                const load = trunk ? linkLoads[[l.source, l.target].sort().join('|')] : undefined;
                const color = loadColor(load?.util, colors);
                const width = load ? 2 + Math.min(load.util, 1) * 5 : 1.6;
                // Nhãn interface: link trunk đặt cách switch 46px; link xuống host đặt ở ~40% chiều dài
                // để các link host toả ra từ cùng một switch không đè nhãn lên nhau
                const at = (from, to, d) => {
                    const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
                    const dist = trunk ? d : len * 0.4;
                    return { x: from.x + ((to.x - from.x) / len) * dist, y: from.y + ((to.y - from.y) / len) * dist };
                };
                const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                return (
                    <g key={`${l.source}-${l.target}`}>
                        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={color} strokeWidth={width} strokeLinecap="round">
                            <title>{[l.source_port, l.target_port].filter(Boolean).join(' ↔ ')}{load ? ` · ${load.detail}` : ''}</title>
                        </line>
                        {showInterfaces && l.source_port && <Tag {...at(a, b, 46)} text={l.source_port} color={colors.label} tagBg={colors.tagBg} />}
                        {showInterfaces && l.target_port && <Tag {...at(b, a, 46)} text={l.target_port} color={colors.label} tagBg={colors.tagBg} />}
                        {load && <Tag x={mid.x} y={mid.y} text={`${Math.round(load.mbps)} Mbps · ${Math.round(load.util * 100)}%`} color={color} tagBg={colors.tagBg} />}
                    </g>
                );
            })}
            {nodes.map((n) => {
                const p = pos(n.id);
                if (!p) return null;
                const isSwitch = n.type === 'switch';
                const isSelected = isSwitch && selectedDpid === n.dpid;
                const isHostSelected = !isSwitch && selectedHostId === n.id;
                return (
                    <g key={n.id} transform={`translate(${p.x},${p.y})`}
                        className={`topo-node ${isSelected || isHostSelected ? 'selected' : ''}`}
                        onPointerDown={(e) => {
                            e.currentTarget.setPointerCapture?.(e.pointerId);
                            setDrag(n.id);
                            if (isSwitch && onSelectSwitch) {
                                onSelectSwitch(n.dpid);
                            } else if (!isSwitch && onSelectHost) {
                                onSelectHost(n);
                            }
                        }}
                        style={{ cursor: drag === n.id ? 'grabbing' : 'grab', touchAction: 'none' }}>
                        <title>{isSwitch ? `Switch ${n.dpid}${isSelected ? ' (Đang chọn)' : ' (Bấm để xem chi tiết)'}` : `Host ${n.name} · MAC ${n.mac}${isHostSelected ? ' (Đang chọn)' : ' (Bấm để xem thông tin)'}`}</title>
                        {isSwitch ? (
                            <>
                                {isSelected && (
                                    <rect x={-31} y={-22} width={62} height={44} rx={8}
                                        fill="none" stroke="var(--accent)" strokeWidth={2} strokeDasharray="3 3" opacity={0.9} />
                                )}
                                <rect x={-26} y={-17} width={52} height={34} rx={6}
                                    fill={isSelected ? 'var(--surface-2)' : colors.switchFill}
                                    stroke={isSelected ? 'var(--accent)' : colors.switchStroke}
                                    strokeWidth={isSelected ? 2 : 1.6} />
                                <path d="M-12 -4h24M-12 4h24M8 -8l4 4-4 4M-8 0l-4 4 4 4"
                                    stroke={isSelected ? 'var(--accent)' : colors.switchStroke}
                                    strokeWidth={1.4} fill="none" />
                                <text y={31} textAnchor="middle" fontSize={13}
                                    fontWeight={isSelected ? 700 : 600}
                                    fill={isSelected ? 'var(--accent)' : colors.label}>s{n.dpid}</text>
                            </>
                        ) : (
                            <>
                                {isHostSelected && (
                                    <circle r={20} fill="none" stroke="var(--info)" strokeWidth={2} strokeDasharray="3 3" opacity={0.95} />
                                )}
                                <circle r={15} fill={isHostSelected ? 'var(--surface-2)' : colors.hostFill} stroke={isHostSelected ? 'var(--info)' : colors.hostStroke} strokeWidth={isHostSelected ? 2 : 1.6} />
                                <rect x={-7} y={-6} width={14} height={9} rx={1.5} stroke={isHostSelected ? 'var(--info)' : colors.hostStroke} strokeWidth={1.3} fill="none" />
                                <path d="M-4 6h8" stroke={isHostSelected ? 'var(--info)' : colors.hostStroke} strokeWidth={1.3} />
                                {/* Chưa biết IP (chưa có lưu lượng) -> name là MAC đầy đủ, quá dài: chỉ hiện đuôi MAC */}
                                <text y={30} textAnchor="middle" fontSize={12} fill={isHostSelected ? 'var(--info)' : colors.label} fontWeight={isHostSelected ? 700 : 400} fontFamily="var(--mono)">
                                    {n.name === n.mac ? `MAC …${n.mac.slice(-5)}` : n.name}
                                </text>
                            </>
                        )}
                    </g>
                );
            })}
        </svg>
    );
};

export default TopologyMap;
