import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axiosClient from '../api/axiosClient';
import { errorMessage } from '../api/auth';
import { useToast } from '../context/feedback';
import { Alert, Badge, Button, Card, EmptyState, ErrorState, Skeleton } from '../components/ui';
import {
    IconCopy,
    IconGauge,
    IconMaximize,
    IconMinimize,
    IconNetwork,
    IconPause,
    IconPlay,
    IconRefresh,
    IconShield,
    IconX,
} from '../components/icons';
import TopologyMap from '../components/TopologyMap';
import BandwidthChart from '../components/BandwidthChart';
import { DevicesCard, LoadBalancingCard, QosBadges, SwitchHealthCard } from '../components/NetworkPanels';

const TOPOLOGY_POLL_MS = 5000;
const QOS_POLL_MS = 3000;
const ROUTING_POLL_MS = 3000;
const HEALTH_POLL_MS = 15000;
const DEVICES_POLL_MS = 10000;
const HISTORY_MS = 60_000 + QOS_POLL_MS;

// Backend lấy tên host = IPv4 Ryu học được; chưa học được thì tên = MAC (không dùng làm IP được)
const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;
const HOST_IP_UNKNOWN = 'Controller chưa học được IP của host này (host chưa gửi gói IP nào)';

// navigator.clipboard chỉ có trên HTTPS/localhost; server chạy http:// nên cần cách dự phòng
const copyText = (value) => {
    try {
        if (window.isSecureContext && navigator.clipboard) {
            navigator.clipboard.writeText(value).catch(() => {});
            return true;
        }
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
    } catch {
        return false;
    }
};

const formatMbps = (v) => (v >= 1000
    ? `${(v / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} Gbps`
    : `${v.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} Mbps`);

// Hook polling có cơ chế tạm dừng khi tab trình duyệt ở trạng thái ẩn hoặc user chọn Tạm dừng
const usePolling = (url, intervalMs, map = (d) => d, paused = false) => {
    const [state, setState] = useState({ status: 'loading' });
    useEffect(() => {
        let active = true;
        const load = async () => {
            if (document.visibilityState === 'hidden' || paused) return;
            try {
                const res = await axiosClient.get(url);
                if (active) setState({ status: 'ok', data: map(res.data), at: Date.now() });
            } catch (err) {
                if (active) setState({ status: 'error', error: errorMessage(err) });
            }
        };
        load();
        if (paused) return () => { active = false; };
        const id = setInterval(load, intervalMs);
        const onVisibility = () => { if (document.visibilityState === 'visible' && !paused) load(); };
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            active = false;
            clearInterval(id);
            document.removeEventListener('visibilitychange', onVisibility);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [url, intervalMs, paused]);
    return state;
};

const Dashboard = () => {
    const navigate = useNavigate();
    const toast = useToast();

    const [topo, setTopo] = useState({ status: 'loading' });
    const [policyCount, setPolicyCount] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [isPaused, setIsPaused] = useState(false);
    const [showInterfaces, setShowInterfaces] = useState(true);
    const [layoutVersion, setLayoutVersion] = useState(0);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const [selectedDpid, setSelectedDpid] = useState(null);
    const [selectedPort, setSelectedPort] = useState(null);
    const [selectedHost, setSelectedHost] = useState(null);
    const [qos, setQos] = useState({ dpid: null });
    const [history, setHistory] = useState({});

    const routing = usePolling('/api/sdn/routing', ROUTING_POLL_MS, (d) => d, isPaused);
    const health = usePolling('/api/devices/health', HEALTH_POLL_MS, (d) => d, isPaused);
    const devices = usePolling('/api/sdn/devices', DEVICES_POLL_MS, (d) => d.devices, isPaused);

    useEffect(() => {
        let active = true;
        const load = async () => {
            if (document.visibilityState === 'hidden' || isPaused) return;
            try {
                const [topoRes, policyRes] = await Promise.all([
                    axiosClient.get('/api/sdn/topology'),
                    axiosClient.get('/api/sdn/policies'),
                ]);
                if (!active) return;
                setTopo({ status: 'ok', nodes: topoRes.data.nodes, links: topoRes.data.links, updatedAt: new Date() });
                setPolicyCount(policyRes.data.length);
            } catch (err) {
                if (active) setTopo({ status: 'error', error: errorMessage(err, 'Không tải được topology') });
            }
        };
        load();
        if (isPaused) return () => { active = false; };
        const id = setInterval(load, TOPOLOGY_POLL_MS);
        const onVisibility = () => { if (document.visibilityState === 'visible' && !isPaused) load(); };
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            active = false;
            clearInterval(id);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [reloadKey, isPaused]);

    const switches = useMemo(() => (topo.nodes || []).filter(n => n.type === 'switch').sort((a, b) => a.dpid - b.dpid), [topo.nodes]);
    const hosts = (topo.nodes || []).filter(n => n.type === 'host');
    const switchLinks = (topo.links || []).filter(l => l.port === undefined);
    const dpid = selectedDpid ?? switches[0]?.dpid ?? null;

    // Chi tiết thông số thiết bị Switch đang chọn (đọc từ /api/sdn/devices)
    const currentDevice = useMemo(() => {
        if (!devices.data || dpid === null) return null;
        return devices.data.find(d => d.dpid === dpid) || null;
    }, [devices.data, dpid]);

    // Tải link trunk từ controller: lấy chiều nặng hơn của mỗi cặp switch
    const linkLoads = useMemo(() => {
        const out = {};
        for (const l of routing.data?.links || []) {
            const key = [`s${l.src}`, `s${l.dst}`].sort().join('|');
            const detail = `s${l.src}→s${l.dst} ${l.tx_mbps} Mbps`;
            if (!out[key] || l.utilization > out[key].util) out[key] = { util: l.utilization, mbps: l.tx_mbps, detail };
            else out[key].detail += `, ${detail}`;
        }
        return out;
    }, [routing.data]);

    // Băng thông các port của switch đang chọn
    useEffect(() => {
        if (dpid === null) return undefined;
        let active = true;
        const load = async () => {
            if (document.visibilityState === 'hidden' || isPaused) return;
            try {
                const res = await axiosClient.get(`/api/sdn/qos/${dpid}`);
                if (!active) return;
                const now = Date.now();
                const { stats } = res.data;
                setQos({ dpid, stats, error: null, at: now });
                setHistory(prev => {
                    const next = { ...prev };
                    for (const p of stats) {
                        if (!p.measured) continue;
                        const key = `${dpid}_${p.port}`;
                        const point = {
                            ts: now, tx: p.tx_mbps, rx: p.rx_mbps,
                            rxAfter: p.qos_in?.measured ? p.qos_in.rx_after_qos_mbps : null,
                            txOffered: p.qos_out?.measured ? p.qos_out.tx_offered_mbps : null,
                        };
                        next[key] = [...(prev[key] || []), point].filter(pt => pt.ts >= now - HISTORY_MS);
                    }
                    return next;
                });
            } catch (err) {
                if (active) setQos({ dpid, stats: null, error: errorMessage(err, 'Không tải được thống kê port') });
            }
        };
        load();
        if (isPaused) return () => { active = false; };
        const id = setInterval(load, QOS_POLL_MS);
        const onVisibility = () => { if (document.visibilityState === 'visible' && !isPaused) load(); };
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            active = false;
            clearInterval(id);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [dpid, isPaused]);

    const qosReady = qos.dpid === dpid;
    const ports = qosReady && qos.stats ? qos.stats : [];
    const portNos = ports.map(p => p.port);
    const port = selectedPort !== null && portNos.includes(selectedPort) ? selectedPort : portNos[0] ?? null;
    const portInfo = ports.find(p => p.port === port);
    const chartData = port !== null ? history[`${dpid}_${port}`] || [] : [];

    const busiest = routing.data?.links?.reduce((m, l) => (l.utilization > (m?.utilization ?? -1) ? l : m), null);

    const selectedHostIp = selectedHost && IPV4_RE.test(selectedHost.name) ? selectedHost.name : null;

    // Host kết nối tới Switch và Port nào
    const hostConnection = useMemo(() => {
        if (!selectedHost || !topo.links) return null;
        const link = topo.links.find(l => l.source === selectedHost.id || l.target === selectedHost.id);
        if (!link) return null;
        const isSource = link.source === selectedHost.id;
        const swName = isSource ? link.target : link.source;
        const portName = link.target_port || (link.port !== undefined ? `port ${link.port}` : null);
        const dpidNum = Number(String(swName).replace(/\D/g, ''));
        return { swName, portName, dpid: dpidNum };
    }, [selectedHost, topo.links]);

    // Phím tắt nhanh 1-9 để chuyển switch tức thì, ESC để đóng toàn màn hình
    useEffect(() => {
        const onKey = (e) => {
            if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
            if (e.key === 'Escape' && isFullscreen) {
                setIsFullscreen(false);
                return;
            }
            const num = Number(e.key);
            if (num >= 1 && num <= 9) {
                const targetSw = switches.find(s => s.dpid === num);
                if (targetSw) {
                    setSelectedDpid(targetSw.dpid);
                    setSelectedPort(null);
                    setSelectedHost(null);
                }
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [switches, isFullscreen]);

    // Tính trạng thái tổng thể của Ryu Controller
    const ryuStatus = topo.status === 'ok' ? 'ok' : topo.status === 'loading' ? 'wait' : 'err';
    const ryuStatusText = topo.status === 'ok' ? 'Ryu Online' : topo.status === 'loading' ? 'Kết nối Ryu...' : 'Mất kết nối Ryu';

    return (
        <>
            {/* Header thông tin trang */}
            <div className="page-head">
                <div>
                    <h1 className="page-title">Tổng quan mạng SDN</h1>
                    <p className="page-desc">
                        {topo.status === 'ok'
                            ? `Dữ liệu điều khiển trực tiếp · đồng bộ lúc ${topo.updatedAt.toLocaleTimeString('vi-VN')}`
                            : 'Đang theo dõi trạng thái OpenFlow và phân bổ lưu lượng viễn thông'}
                    </p>
                </div>
                <div className="toolbar">
                    <Button
                        size="sm"
                        variant={isPaused ? 'primary' : 'ghost'}
                        icon={isPaused ? <IconPlay size={14} /> : <IconPause size={14} />}
                        onClick={() => setIsPaused(p => !p)}
                        title={isPaused ? 'Tiếp tục đồng bộ dữ liệu thời gian thực' : 'Tạm dừng đồng bộ để kiểm tra số liệu'}
                    >
                        {isPaused ? 'Tiếp tục trực tiếp' : 'Tạm dừng'}
                    </Button>
                    <Button size="sm" variant="ghost" icon={<IconRefresh size={14} />} onClick={() => setReloadKey(k => k + 1)}>
                        Làm mới
                    </Button>
                </div>
            </div>

            {/* 1. TELEMETRY GRID: Thanh trạng thái viễn thông chia ô cân đối */}
            <section className="telemetry-ribbon" aria-label="Thanh trạng thái hạ tầng viễn thông">
                <div className="ribbon-item">
                    <span className="ribbon-label">Bộ điều khiển</span>
                    <span className="ribbon-val ribbon-badge">
                        <span className={`dot ${ryuStatus}`} />
                        <span>{ryuStatusText}</span>
                    </span>
                </div>

                <div className="ribbon-item">
                    <span className="ribbon-label">Hạ tầng</span>
                    <span className="ribbon-val">{switches.length} Switch · {hosts.length} Host</span>
                </div>

                <div className="ribbon-item">
                    <span className="ribbon-label">Liên kết Trunk</span>
                    <span className="ribbon-val">
                        {switchLinks.length} Links{routing.data?.capacity_mbps ? ` · ${routing.data.capacity_mbps} Mbps` : ''}
                    </span>
                </div>

                <div className="ribbon-item">
                    <span className="ribbon-label">Tải đỉnh điểm</span>
                    <span className="ribbon-val">
                        {busiest ? (
                            <span style={{ color: busiest.utilization >= 0.8 ? 'var(--danger)' : busiest.utilization >= 0.5 ? 'var(--warning)' : 'var(--success)' }}>
                                s{busiest.src}→s{busiest.dst} {Math.round(busiest.utilization * 100)}% ({busiest.tx_mbps} Mbps)
                            </span>
                        ) : '—'}
                    </span>
                </div>

                <div className="ribbon-item">
                    <span className="ribbon-label">Luật Firewall</span>
                    <span className="ribbon-val">{policyCount ?? '—'} Active</span>
                </div>

                <div className="ribbon-item">
                    <span className="ribbon-label">Chu kỳ đo</span>
                    <span className="ribbon-val">
                        {isPaused ? (
                            <span style={{ color: 'var(--warning)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <span className="dot wait" /> Tạm dừng
                            </span>
                        ) : (
                            '3s Realtime'
                        )}
                    </span>
                </div>
            </section>

            {topo.status === 'error' && (
                <Alert tone="warning" icon={<IconNetwork size={16} />}>
                    Chưa kết nối tới Ryu Controller ({topo.error}). Các thông số phần cứng qua SNMP và cấu hình hệ thống vẫn được theo dõi bên dưới.
                </Alert>
            )}

            {/* 2. MASTER-DETAIL WORKSPACE: Topology Canvas (60%) + Telemetry Inspector (40%) */}
            <div className={`workspace-grid ${isFullscreen ? 'topo-fullscreen-overlay' : ''}`}>
                {/* Cột trái (~60%): Interactive Topology Canvas */}
                <Card
                    title="Bản đồ mạng (Topology)"
                    subtitle="Bấm trực tiếp vào switch hoặc host để soi chi tiết · phím 1-9 để đổi switch"
                    actions={(
                        <div className="toolbar">
                            <div className="legend">
                                <span><i style={{ background: 'var(--accent)', borderRadius: 2 }} />Switch</span>
                                <span><i style={{ background: 'var(--info)' }} />Host</span>
                            </div>
                            <label className="switch-toggle">
                                <input type="checkbox" checked={showInterfaces} onChange={(e) => setShowInterfaces(e.target.checked)} />
                                Interface
                            </label>
                            <Button size="sm" variant="ghost" icon={<IconRefresh size={14} />} onClick={() => setLayoutVersion(v => v + 1)}>
                                Đặt lại vị trí
                            </Button>
                            <Button
                                size="sm"
                                variant="ghost"
                                icon={isFullscreen ? <IconMinimize size={14} /> : <IconMaximize size={14} />}
                                onClick={() => setIsFullscreen(f => !f)}
                                title={isFullscreen ? 'Thu nhỏ về giao diện thường' : 'Toàn màn hình sơ đồ'}
                            >
                                {isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
                            </Button>
                        </div>
                    )}
                    flush
                >
                    {selectedHost && (
                        <div className="host-inspector-banner">
                            <div className="host-inspector-info">
                                <Badge tone="info">Host {selectedHostIp || 'chưa biết IP'}</Badge>
                                <span className="mono" style={{ fontSize: 12 }}>MAC: {selectedHost.mac}</span>
                                {hostConnection && (
                                    <span className="hint" style={{ fontSize: 12 }}>
                                        Nối vào <b>{hostConnection.swName}</b> {hostConnection.portName ? `(${hostConnection.portName})` : ''}
                                    </span>
                                )}
                            </div>
                            <div className="host-inspector-actions">
                                <Button
                                    size="sm"
                                    icon={<IconCopy size={13} />}
                                    disabled={!selectedHostIp}
                                    title={selectedHostIp ? undefined : HOST_IP_UNKNOWN}
                                    onClick={() => {
                                        if (copyText(selectedHostIp)) toast.success('Đã sao chép IP', selectedHostIp);
                                        else toast.error('Không thể sao chép', 'Trình duyệt chặn truy cập bộ nhớ tạm');
                                    }}
                                >
                                    Sao chép IP
                                </Button>
                                <Button
                                    size="sm"
                                    variant="primary"
                                    icon={<IconShield size={13} />}
                                    disabled={!selectedHostIp}
                                    title={selectedHostIp ? undefined : HOST_IP_UNKNOWN}
                                    onClick={() => {
                                        navigate(`/control?src=${selectedHostIp}${hostConnection?.dpid ? `&dpid=${hostConnection.dpid}` : ''}`);
                                    }}
                                >
                                    Chặn ở Firewall
                                </Button>
                                <Button size="sm" variant="ghost" icon={<IconX size={13} />} onClick={() => setSelectedHost(null)} aria-label="Đóng thông tin Host" />
                            </div>
                        </div>
                    )}

                    {topo.status === 'loading' && <div className="topo-box" style={{ padding: 20 }}><Skeleton height={360} /></div>}
                    {topo.status === 'error' && <ErrorState message={topo.error} onRetry={() => setReloadKey(k => k + 1)} />}
                    {topo.status === 'ok' && switches.length === 0 && (
                        <EmptyState icon={<IconNetwork size={20} />} title="Chưa có switch nào kết nối"
                            description="Khởi động Ryu và Mininet để thiết lập các nút OpenFlow 1.3." />
                    )}
                    {topo.status === 'ok' && switches.length > 0 && (
                        <div className="topo-box">
                            <TopologyMap
                                nodes={topo.nodes}
                                links={topo.links}
                                linkLoads={linkLoads}
                                showInterfaces={showInterfaces}
                                layoutVersion={layoutVersion}
                                selectedDpid={dpid}
                                selectedHostId={selectedHost?.id}
                                onSelectSwitch={(newDpid) => {
                                    setSelectedDpid(newDpid);
                                    setSelectedPort(null);
                                    setSelectedHost(null);
                                }}
                                onSelectHost={(hostNode) => {
                                    setSelectedHost(hostNode);
                                }}
                            />
                            {hosts.length === 0 && (
                                <p className="hint" style={{ padding: '0 16px 12px' }}>
                                    Chưa phát hiện host nào. Host xuất hiện sau khi phát sinh lưu lượng (VD: lệnh <code>pingall</code> trong Mininet).
                                </p>
                            )}
                        </div>
                    )}
                </Card>

                {/* Cột phải (~40%): Telemetry Inspector */}
                <Card
                    title={dpid !== null ? `Switch Inspector: s${dpid}` : 'Telemetry Inspector'}
                    subtitle={currentDevice
                        ? [currentDevice.hardware, currentDevice.software].filter(Boolean).join(' · ') || 'Thông số chi tiết Switch'
                        : 'Giám sát chi tiết lưu lượng và cổng kết nối'}
                    actions={(
                        <div className="switch-pill-group" role="tablist" aria-label="Chọn switch">
                            {switches.map(s => (
                                <button
                                    key={s.dpid}
                                    type="button"
                                    role="tab"
                                    aria-selected={dpid === s.dpid}
                                    className={`switch-pill-btn ${dpid === s.dpid ? 'active' : ''}`}
                                    onClick={() => { setSelectedDpid(s.dpid); setSelectedPort(null); setSelectedHost(null); }}
                                >
                                    s{s.dpid}
                                </button>
                            ))}
                        </div>
                    )}
                    flush
                >
                    {dpid === null && topo.status === 'loading' && (
                        <div style={{ padding: 20 }}><Skeleton height={300} /></div>
                    )}

                    {dpid === null && topo.status !== 'loading' && (
                        <div style={{ padding: '36px 20px', textAlign: 'center' }}>
                            <div style={{ width: 44, height: 44, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'grid', placeItems: 'center', margin: '0 auto 12px' }}>
                                <IconGauge size={22} style={{ color: 'var(--text-muted)' }} />
                            </div>
                            <h4 style={{ fontSize: 'var(--fs-sm)', fontWeight: 600, color: 'var(--text)', marginBottom: 6 }}>
                                Chờ kết nối Switch OpenFlow
                            </h4>
                            <p className="hint" style={{ maxWidth: 360, margin: '0 auto', fontSize: 'var(--fs-xs)', lineHeight: 1.5 }}>
                                Bấm chọn một switch bất kỳ trên Topology (hoặc khởi động Ryu + Mininet) để hiển thị chi tiết phần cứng, biểu đồ lưu lượng thời gian thực (TX/RX) và giám sát QoS từng cổng.
                            </p>
                        </div>
                    )}

                    {dpid !== null && (
                        <div className="inspector-box">
                            {/* Dải thông số phần cứng & OpenFlow của Switch đang inspect */}
                            <div className="spec-strip">
                                <div className="spec-item">
                                    <span className="spec-label">DPID:</span>
                                    <span className="spec-val">0x{dpid.toString(16).padStart(16, '0')}</span>
                                </div>
                                <div className="spec-item">
                                    <span className="spec-label">Flows:</span>
                                    <span className="spec-val">{currentDevice ? currentDevice.flow_count : '—'}</span>
                                </div>
                                <div className="spec-item">
                                    <span className="spec-label">Meters:</span>
                                    <span className="spec-val">{currentDevice ? currentDevice.meter_count : '—'}</span>
                                </div>
                                <div className="spec-item">
                                    <span className="spec-label">Cổng:</span>
                                    <span className="spec-val">{qosReady ? `${ports.length} ports` : '—'}</span>
                                </div>
                            </div>

                            {/* Thanh chọn nhanh port interface */}
                            <div className="port-selector-bar">
                                <span className="port-selector-label">Port Interface:</span>
                                {ports.length === 0 ? (
                                    <span className="hint">{qosReady ? 'Không có cổng' : 'Đang đọc cổng...'}</span>
                                ) : (
                                    ports.map(p => {
                                        const hasQos = Boolean(p.qos_in?.configured || p.qos_out?.configured);
                                        const totalMbps = (p.tx_mbps || 0) + (p.rx_mbps || 0);
                                        return (
                                            <button
                                                key={p.port}
                                                type="button"
                                                className={`port-chip-btn ${port === p.port ? 'active' : ''}`}
                                                onClick={() => { setSelectedPort(p.port); setSelectedHost(null); }}
                                            >
                                                <span>{p.name || `Port ${p.port}`}</span>
                                                {totalMbps > 0.05 && (
                                                    <span className={`port-traffic-badge ${totalMbps > 50 ? 'hot' : ''}`} title={`Tổng lưu lượng: ${totalMbps.toFixed(1)} Mbps`}>
                                                        {totalMbps.toFixed(1)}M
                                                    </span>
                                                )}
                                                {hasQos && (
                                                    <span className="port-qos-badge" title="Đang áp dụng giới hạn băng thông QoS">QoS</span>
                                                )}
                                            </button>
                                        );
                                    })
                                )}
                            </div>

                            {/* Vùng biểu đồ BandwidthChart thời gian thực */}
                            <div style={{ padding: '14px 16px' }}>
                                {!qosReady && <Skeleton height={260} />}
                                {qosReady && qos.error && <ErrorState message={qos.error} />}
                                {qosReady && !qos.error && chartData.length === 0 && (
                                    <EmptyState icon={<IconGauge size={20} />} title="Đang nạp dữ liệu port"
                                        description="Tốc độ đo theo chênh lệch byte. Mẫu đầu tiên sẽ xuất hiện sau vài giây." />
                                )}
                                {qosReady && !qos.error && chartData.length > 0 && (
                                    <>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
                                                {portInfo?.name || `Port ${port}`} · TX: {portInfo?.measured ? formatMbps(portInfo.tx_mbps) : '—'} · RX: {portInfo?.measured ? formatMbps(portInfo.rx_mbps) : '—'}
                                            </span>
                                            <div style={{ display: 'flex', gap: 6 }}>
                                                {portInfo?.qos_in && <Badge tone="info">QoS In: {portInfo.qos_in.limit_mbps} Mbps</Badge>}
                                                {portInfo?.qos_out && <Badge tone="warning">QoS Out: {portInfo.qos_out.limit_mbps} Mbps</Badge>}
                                            </div>
                                        </div>
                                        <BandwidthChart
                                            data={chartData}
                                            now={qos.at}
                                            limitIn={portInfo?.qos_in?.limit_mbps}
                                            limitOut={portInfo?.qos_out?.limit_mbps}
                                        />
                                        {(portInfo?.qos_in || portInfo?.qos_out) && (
                                            <p className="hint" style={{ marginTop: 8 }}>
                                                {portInfo.qos_in && 'QoS vào: RX đếm mọi gói tới cổng (kể cả gói bị huỷ), đường “RX sau QoS” là phần được chuyển tiếp. '}
                                                {portInfo.qos_out && 'QoS ra: meter chạy trước khi gói rời cổng nên TX đã là sau QoS; đường mờ là lưu lượng muốn gửi.'}
                                            </p>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    )}
                </Card>
            </div>

            {/* 3. MA TRẬN THÔNG SỐ CỔNG SWITCH (HIỂN THỊ KHI SWITCH CÓ PORT) */}
            {qosReady && ports.length > 0 && (
                <Card
                    title={`Thông số cổng · Switch s${dpid}`}
                    subtitle="Tốc độ lưu lượng thời gian thực (chu kỳ đo 3 giây)"
                    flush
                >
                    <div className="table-wrap">
                        <table className="table responsive">
                            <thead>
                                <tr>
                                    <th>Cổng</th>
                                    <th>Tên Interface</th>
                                    <th className="num">Tốc độ TX</th>
                                    <th className="num">Tốc độ RX</th>
                                    <th className="num">RX sau QoS</th>
                                    <th className="num">Giới hạn QoS</th>
                                    <th>Trạng thái truyền nhận</th>
                                </tr>
                            </thead>
                            <tbody>
                                {ports.map(p => (
                                    <tr key={p.port} style={{ background: port === p.port ? 'var(--surface-2)' : undefined }}>
                                        <td data-label="Cổng">
                                            <span className="mono" style={{ fontWeight: 600 }}>{p.port}</span>
                                        </td>
                                        <td data-label="Interface">
                                            <span className="code-cell">{p.name || '—'}</span>
                                        </td>
                                        <td data-label="TX" className="num">
                                            {p.measured ? formatMbps(p.tx_mbps) : '—'}
                                            {p.qos_out?.measured && (
                                                <div className="hint" style={{ fontSize: 11 }}>yêu cầu {formatMbps(p.qos_out.tx_offered_mbps)}</div>
                                            )}
                                        </td>
                                        <td data-label="RX" className="num">{p.measured ? formatMbps(p.rx_mbps) : '—'}</td>
                                        <td data-label="RX sau QoS" className="num">
                                            {p.qos_in?.measured ? formatMbps(p.qos_in.rx_after_qos_mbps) : '—'}
                                        </td>
                                        <td data-label="QoS" className="num"><QosBadges port={p} /></td>
                                        <td data-label="Trạng thái">
                                            {!p.measured ? (
                                                <Badge>Đang đo</Badge>
                                            ) : p.tx_mbps + p.rx_mbps > 0 ? (
                                                <Badge tone="success">Có lưu lượng</Badge>
                                            ) : (
                                                <Badge>Tĩnh rỗi</Badge>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {/* 4. ĐỊNH TUYẾN, CÂN BẰNG TẢI & SỨC KHỎE PHẦN CỨNG (GRID 2 CỘT HIỂN THỊ ĐỒNG THỜI) */}
            <div className="grid grid-2">
                <LoadBalancingCard routing={routing} />
                <SwitchHealthCard health={health} />
            </div>

            {/* 5. DANH SÁCH THIẾT BỊ OPENFLOW & BẢNG FLOW (TOÀN CHIỀU RỘNG 100%) */}
            <DevicesCard devices={devices} />
        </>
    );
};

export default Dashboard;