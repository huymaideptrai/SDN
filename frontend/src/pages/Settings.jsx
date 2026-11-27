import { useEffect, useMemo, useRef, useState } from 'react';
import axiosClient from '../api/axiosClient';
import { errorMessage, getCurrentUser, isAdmin } from '../api/auth';
import { formatDateTime } from '../api/format';
import { useConfirm, useToast } from '../context/feedback';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Skeleton } from '../components/ui';
import { IconKey, IconLock, IconMoreHorizontal, IconRefresh, IconSearch, IconShield, IconTrash, IconUserPlus, IconX } from '../components/icons';
import SnmpSettings from '../components/SnmpSettings';

const ACTION_LABELS = {
    ADD_FLOW_POLICY: 'Thêm luật firewall',
    DELETE_FLOW_POLICY: 'Xoá luật firewall',
    DELETE_FLOW: 'Xoá flow',
    SET_QOS: 'Đặt giới hạn QoS',
    DELETE_QOS: 'Bỏ giới hạn QoS',
    CHANGE_PASSWORD: 'Đổi mật khẩu',
    CREATE_USER: 'Tạo người dùng',
    UPDATE_USER: 'Cập nhật người dùng',
    RESET_PASSWORD: 'Đặt lại mật khẩu',
    DELETE_USER: 'Xoá người dùng',
    SET_SNMP: 'Cấu hình SNMP',
    DELETE_SNMP: 'Xoá cấu hình SNMP',
};
const ACTION_TONES = {
    ADD_FLOW_POLICY: 'accent', SET_QOS: 'info', DELETE_FLOW_POLICY: 'danger', DELETE_FLOW: 'danger', DELETE_QOS: 'danger',
    RESET_PASSWORD: 'warning', UPDATE_USER: 'warning', DELETE_USER: 'danger', SET_SNMP: 'info', DELETE_SNMP: 'danger',
};

const describeDetails = (details) => {
    if (!details) return '';
    return Object.entries(details).filter(([, v]) => v !== null && v !== undefined)
        .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join('  ');
};

// ---------- Tab Tài khoản ----------
const AccountTab = () => {
    const toast = useToast();
    const [me, setMe] = useState({ status: 'loading' });
    const [form, setForm] = useState({ current: '', next: '', confirm: '' });
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;
        const load = async () => {
            try {
                const res = await axiosClient.get('/auth/me');
                if (active) setMe({ status: 'ok', user: res.data });
            } catch (err) {
                if (active) setMe({ status: 'error', error: errorMessage(err) });
            }
        };
        load();
        return () => { active = false; };
    }, []);

    const mismatch = form.confirm !== '' && form.next !== form.confirm;
    const tooShort = form.next !== '' && form.next.length < 6;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (mismatch || tooShort) return;
        setSaving(true);
        try {
            await axiosClient.post('/auth/change-password', { current_password: form.current, new_password: form.next });
            toast.success('Đã đổi mật khẩu', 'Lần đăng nhập sau hãy dùng mật khẩu mới.');
            setForm({ current: '', next: '', confirm: '' });
        } catch (err) {
            toast.error('Không thể đổi mật khẩu', errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="grid grid-2">
            <Card title="Thông tin tài khoản">
                {me.status === 'loading' && <Skeleton height={96} />}
                {me.status === 'error' && <ErrorState message={me.error} />}
                {me.status === 'ok' && (
                    <dl className="dl">
                        <dt>Tên đăng nhập</dt><dd className="mono">{me.user.username}</dd>
                        <dt>Email</dt><dd>{me.user.email || '—'}</dd>
                        <dt>Vai trò</dt><dd>{me.user.role === 'admin' ? <Badge tone="accent">Quản trị viên</Badge> : <Badge>Chỉ xem</Badge>}</dd>
                        <dt>Ngày tạo</dt><dd>{formatDateTime(me.user.created_at)}</dd>
                        <dt>Đăng nhập gần nhất</dt><dd>{formatDateTime(me.user.last_login)}</dd>
                    </dl>
                )}
            </Card>
            <Card title="Đổi mật khẩu" subtitle="Mật khẩu tối thiểu 6 ký tự">
                <form className="form form-narrow" onSubmit={handleSubmit}>
                    <Field label="Mật khẩu hiện tại" htmlFor="pw-current">
                        <input id="pw-current" type="password" className="input" autoComplete="current-password" required
                            value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} />
                    </Field>
                    <Field label="Mật khẩu mới" htmlFor="pw-new" hint={tooShort ? 'Cần ít nhất 6 ký tự' : undefined}>
                        <input id="pw-new" type="password" className="input" autoComplete="new-password" required minLength={6}
                            value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} />
                    </Field>
                    <Field label="Nhập lại mật khẩu mới" htmlFor="pw-confirm" hint={mismatch ? 'Mật khẩu nhập lại không khớp' : undefined}>
                        <input id="pw-confirm" type="password" className="input" autoComplete="new-password" required
                            value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
                    </Field>
                    <Button type="submit" variant="primary" loading={saving} icon={<IconKey size={14} />}
                        disabled={mismatch || tooShort || !form.current || !form.next || !form.confirm}>
                        Đổi mật khẩu
                    </Button>
                </form>
            </Card>
        </div>
    );
};

// Hook dùng chung cho modal: focus vào input đầu tiên, giữ Tab bên trong dialog, ESC để đóng và khôi phục focus
const useDialogFocusTrap = (dialogRef, initialFocusRef, onClose) => {
    const prevFocusRef = useRef(document.activeElement);

    useEffect(() => {
        initialFocusRef.current?.focus();
        const previousFocus = prevFocusRef.current;

        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
                return;
            }
            if (e.key === 'Tab' && dialogRef.current) {
                const focusable = dialogRef.current.querySelectorAll(
                    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
                );
                if (!focusable.length) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];

                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            if (previousFocus && typeof previousFocus.focus === 'function') {
                previousFocus.focus();
            }
        };
    }, [dialogRef, initialFocusRef, onClose]);
};

// ---------- Hộp thoại đặt lại mật khẩu ----------
const ResetPasswordDialog = ({ user, onClose, onDone }) => {
    const toast = useToast();
    const [password, setPassword] = useState('');
    const [saving, setSaving] = useState(false);
    const formRef = useRef(null);
    const inputRef = useRef(null);

    useDialogFocusTrap(formRef, inputRef, onClose);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const res = await axiosClient.post(`/api/users/${user.id}/reset-password`, { new_password: password });
            toast.success('Đã đặt lại mật khẩu', res.data.message);
            onDone();
        } catch (err) {
            toast.error('Không thể đặt lại mật khẩu', errorMessage(err));
            setSaving(false);
        }
    };

    return (
        <div className="dialog-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <form ref={formRef} className="dialog" role="dialog" aria-modal="true" aria-labelledby="reset-title" onSubmit={handleSubmit}>
                <div className="dialog-body" style={{ flexDirection: 'column' }}>
                    <h2 className="dialog-title" id="reset-title">Đặt lại mật khẩu cho {user.username}</h2>
                    <p className="dialog-msg">Người dùng sẽ phải dùng mật khẩu mới ở lần đăng nhập tiếp theo.</p>
                    <Field label="Mật khẩu mới" htmlFor="reset-pw" hint="Tối thiểu 6 ký tự">
                        <input id="reset-pw" ref={inputRef} type="password" className="input" autoComplete="new-password"
                            required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
                    </Field>
                </div>
                <div className="dialog-actions">
                    <Button type="button" onClick={onClose}>Huỷ</Button>
                    <Button type="submit" variant="primary" loading={saving} disabled={password.length < 6}>Đặt lại</Button>
                </div>
            </form>
        </div>
    );
};

// ---------- Hộp thoại tạo tài khoản mới ----------
const CreateUserDialog = ({ onClose, onCreated }) => {
    const toast = useToast();
    const [form, setForm] = useState({ username: '', email: '', password: '', role: 'viewer' });
    const [creating, setCreating] = useState(false);
    const formRef = useRef(null);
    const nameRef = useRef(null);

    useDialogFocusTrap(formRef, nameRef, onClose);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setCreating(true);
        try {
            await axiosClient.post('/api/users', { ...form, email: form.email || null });
            toast.success('Đã tạo người dùng', `${form.username} (${form.role === 'admin' ? 'Quản trị viên' : 'Chỉ xem'})`);
            onCreated();
        } catch (err) {
            toast.error('Không thể tạo người dùng', errorMessage(err));
            setCreating(false);
        }
    };

    return (
        <div className="dialog-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <form ref={formRef} className="dialog dialog-wide" role="dialog" aria-modal="true" aria-labelledby="create-user-title" onSubmit={handleSubmit}>
                <div className="dialog-body" style={{ flexDirection: 'column' }}>
                    <h2 className="dialog-title" id="create-user-title">Tạo người dùng mới</h2>
                    <p className="dialog-msg">Tài khoản mới có thể đăng nhập vào bộ điều khiển SDN ngay sau khi tạo.</p>
                    <div className="form" style={{ marginTop: 8 }}>
                        <div className="form-row">
                            <Field label="Tên đăng nhập" htmlFor="nu-name">
                                <input id="nu-name" ref={nameRef} className="input" required minLength={3} maxLength={50} autoComplete="off"
                                    value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
                            </Field>
                            <Field label="Email (không bắt buộc)" htmlFor="nu-email">
                                <input id="nu-email" type="email" className="input" autoComplete="off"
                                    value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                            </Field>
                        </div>
                        <div className="form-row">
                            <Field label="Mật khẩu" htmlFor="nu-pw" hint="Tối thiểu 6 ký tự">
                                <input id="nu-pw" type="password" className="input" required minLength={6} autoComplete="new-password"
                                    value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                            </Field>
                            <Field label="Vai trò" htmlFor="nu-role">
                                <select id="nu-role" className="select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                                    <option value="viewer">Chỉ xem</option>
                                    <option value="admin">Quản trị viên</option>
                                </select>
                            </Field>
                        </div>
                    </div>
                </div>
                <div className="dialog-actions">
                    <Button type="button" onClick={onClose}>Huỷ</Button>
                    <Button type="submit" variant="primary" loading={creating} icon={<IconUserPlus size={14} />}>Tạo người dùng</Button>
                </div>
            </form>
        </div>
    );
};

// ---------- Menu ngữ cảnh thao tác tài khoản (Progressive Disclosure) ----------
const UserActionMenu = ({ user, busy, onToggleRole, onResetPassword, onToggleActive, onDeleteUser }) => {
    const [pos, setPos] = useState(null);
    const btnRef = useRef(null);
    const menuRef = useRef(null);

    useEffect(() => {
        if (!pos) return undefined;
        const close = () => setPos(null);
        const onPointerDown = (e) => {
            if (menuRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return;
            close();
        };
        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                close();
                btnRef.current?.focus();
            }
        };
        document.addEventListener('mousedown', onPointerDown);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('scroll', close, true);
        window.addEventListener('resize', close);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('scroll', close, true);
            window.removeEventListener('resize', close);
        };
    }, [pos]);

    const toggleOpen = () => {
        if (pos) {
            setPos(null);
            return;
        }
        const rect = btnRef.current.getBoundingClientRect();
        const menuHeight = 188;
        const openUp = window.innerHeight - rect.bottom < menuHeight && rect.top > menuHeight;
        setPos({
            right: Math.max(8, window.innerWidth - rect.right),
            top: openUp ? rect.top - menuHeight - 4 : rect.bottom + 4,
        });
    };

    const runAction = (fn) => {
        setPos(null);
        fn();
    };

    return (
        <>
            <Button
                ref={btnRef}
                size="sm"
                className="btn-icon"
                loading={busy}
                aria-label={`Thao tác tài khoản ${user.username}`}
                aria-haspopup="menu"
                aria-expanded={Boolean(pos)}
                onClick={toggleOpen}
            >
                <IconMoreHorizontal size={15} />
            </Button>
            {pos && (
                <div
                    ref={menuRef}
                    className="dropdown-menu"
                    role="menu"
                    aria-label={`Tuỳ chọn cho ${user.username}`}
                    style={{ top: pos.top, right: pos.right }}
                >
                    <button type="button" className="dropdown-item" role="menuitem" onClick={() => runAction(onToggleRole)}>
                        <IconShield size={14} />
                        {user.role === 'admin' ? 'Hạ xuống chỉ xem' : 'Cấp quyền quản trị'}
                    </button>
                    <button type="button" className="dropdown-item" role="menuitem" onClick={() => runAction(onResetPassword)}>
                        <IconKey size={14} />
                        Đặt lại mật khẩu
                    </button>
                    <div className="dropdown-divider" role="separator" />
                    <button
                        type="button"
                        className={`dropdown-item ${user.is_active ? 'danger' : ''}`}
                        role="menuitem"
                        onClick={() => runAction(onToggleActive)}
                    >
                        <IconLock size={14} />
                        {user.is_active ? 'Khoá tài khoản' : 'Mở khoá tài khoản'}
                    </button>
                    <button
                        type="button"
                        className="dropdown-item danger"
                        role="menuitem"
                        onClick={() => runAction(onDeleteUser)}
                    >
                        <IconTrash size={14} />
                        Xoá tài khoản
                    </button>
                </div>
            )}
        </>
    );
};

const USER_FILTERS = [
    { key: 'all', label: 'Tất cả' },
    { key: 'active', label: 'Hoạt động' },
    { key: 'locked', label: 'Đã khoá' },
];

// ---------- Tab Người dùng (admin) ----------
const UsersTab = () => {
    const toast = useToast();
    const confirm = useConfirm();
    const me = getCurrentUser();
    const [users, setUsers] = useState({ status: 'loading' });
    const [reloadKey, setReloadKey] = useState(0);
    const [statusFilter, setStatusFilter] = useState('all');
    const [pending, setPending] = useState(null);
    const [createOpen, setCreateOpen] = useState(false);
    const [resetUser, setResetUser] = useState(null);

    useEffect(() => {
        let active = true;
        const load = async () => {
            try {
                const res = await axiosClient.get('/api/users');
                if (active) setUsers({ status: 'ok', list: res.data });
            } catch (err) {
                if (active) setUsers({ status: 'error', error: errorMessage(err) });
            }
        };
        load();
        return () => { active = false; };
    }, [reloadKey]);
    const reload = () => setReloadKey(k => k + 1);

    const update = async (user, changes, confirmOpts) => {
        if (confirmOpts && !(await confirm(confirmOpts))) return;
        setPending(user.id);
        try {
            await axiosClient.patch(`/api/users/${user.id}`, changes);
            toast.success('Đã cập nhật', user.username);
            reload();
        } catch (err) {
            toast.error('Không thể cập nhật', errorMessage(err));
        } finally {
            setPending(null);
        }
    };

    const deleteUser = async (user) => {
        const ok = await confirm({
            title: `Xoá vĩnh viễn tài khoản ${user.username}?`,
            message: 'Tài khoản này sẽ bị gỡ hoàn toàn khỏi hệ thống điều khiển SDN. Thao tác này không thể hoàn tác.',
            confirmLabel: 'Xoá tài khoản',
            variant: 'danger',
        });
        if (!ok) return;
        setPending(user.id);
        try {
            await axiosClient.delete(`/api/users/${user.id}`);
            toast.success('Đã xoá người dùng', user.username);
            reload();
        } catch (err) {
            toast.error('Không thể xoá tài khoản', errorMessage(err));
        } finally {
            setPending(null);
        }
    };

    const allUsers = users.status === 'ok' ? users.list : [];
    const counts = {
        all: allUsers.length,
        active: allUsers.filter(u => u.is_active).length,
        locked: allUsers.filter(u => !u.is_active).length,
    };
    const visibleUsers = allUsers.filter(u => {
        if (statusFilter === 'active') return u.is_active;
        if (statusFilter === 'locked') return !u.is_active;
        return true;
    });

    return (
        <>
            <Card
                title="Danh sách người dùng"
                subtitle="Quản lý phân quyền và trạng thái truy cập bộ điều khiển (bấm ⋯ để thao tác)"
                actions={(
                    <div className="toolbar">
                        <Button size="sm" icon={<IconRefresh size={14} />} onClick={reload}>Làm mới</Button>
                        <Button size="sm" variant="primary" icon={<IconUserPlus size={14} />} onClick={() => setCreateOpen(true)}>
                            Tạo người dùng
                        </Button>
                    </div>
                )}
                flush
            >
                {users.status === 'ok' && allUsers.length > 0 && (
                    <div className="toolbar" style={{ padding: '10px 20px', borderBottom: '1px solid var(--border)' }}>
                        {USER_FILTERS.map(f => (
                            <button
                                key={f.key}
                                type="button"
                                className="chip"
                                aria-pressed={statusFilter === f.key}
                                onClick={() => setStatusFilter(f.key)}
                            >
                                {f.label}
                                <span className="count">{counts[f.key]}</span>
                            </button>
                        ))}
                    </div>
                )}

                {users.status === 'loading' && <div style={{ padding: 20, display: 'grid', gap: 12 }}>{[0, 1, 2].map(i => <Skeleton key={i} height={20} />)}</div>}
                {users.status === 'error' && <ErrorState message={users.error} onRetry={reload} />}
                {users.status === 'ok' && visibleUsers.length === 0 && (
                    <EmptyState
                        title={allUsers.length === 0 ? 'Chưa có người dùng' : 'Không có tài khoản nào trong mục này'}
                        description={statusFilter === 'locked' ? 'Chưa có tài khoản nào bị khoá.' : undefined}
                    />
                )}
                {users.status === 'ok' && visibleUsers.length > 0 && (
                    <div className="table-wrap">
                        <table className="table responsive">
                            <thead>
                                <tr><th>Tên đăng nhập</th><th>Email</th><th>Vai trò</th><th>Trạng thái</th><th>Đăng nhập gần nhất</th><th className="actions"><span className="sr-only">Thao tác</span></th></tr>
                            </thead>
                            <tbody>
                                {visibleUsers.map(u => {
                                    const self = u.id === me?.userId;
                                    return (
                                        <tr key={u.id} className={!u.is_active ? 'row-muted' : undefined}>
                                            <td data-label="Tên"><span className="mono">{u.username}</span>{self && <> <Badge>Bạn</Badge></>}</td>
                                            <td data-label="Email">{u.email || '—'}</td>
                                            <td data-label="Vai trò">{u.role === 'admin' ? <Badge tone="accent">Quản trị viên</Badge> : <Badge>Chỉ xem</Badge>}</td>
                                            <td data-label="Trạng thái">{u.is_active ? <Badge tone="success">Hoạt động</Badge> : <Badge tone="danger">Đã khoá</Badge>}</td>
                                            <td data-label="Đăng nhập">{formatDateTime(u.last_login)}</td>
                                            <td className="actions">
                                                {self ? <span className="hint">Đổi ở tab Tài khoản</span> : (
                                                    <UserActionMenu
                                                        user={u}
                                                        busy={pending === u.id}
                                                        onToggleRole={() => update(u, { role: u.role === 'admin' ? 'viewer' : 'admin' }, u.role === 'admin' ? {
                                                            title: `Hạ quyền ${u.username}?`,
                                                            message: 'Người dùng sẽ chỉ còn quyền xem, có hiệu lực ngay.',
                                                            confirmLabel: 'Hạ quyền',
                                                        } : undefined)}
                                                        onResetPassword={() => setResetUser(u)}
                                                        onToggleActive={() => u.is_active ? update(u, { is_active: false }, {
                                                            title: `Khoá tài khoản ${u.username}?`,
                                                            message: 'Người dùng bị đăng xuất ngay và không thể đăng nhập, nhưng lịch sử kiểm toán vẫn được lưu giữ.',
                                                            confirmLabel: 'Khoá tài khoản',
                                                        }) : update(u, { is_active: true })}
                                                        onDeleteUser={() => deleteUser(u)}
                                                    />
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
            {createOpen && (
                <CreateUserDialog
                    onClose={() => setCreateOpen(false)}
                    onCreated={() => { setCreateOpen(false); reload(); }}
                />
            )}
            {resetUser && <ResetPasswordDialog user={resetUser} onClose={() => setResetUser(null)} onDone={() => setResetUser(null)} />}
        </>
    );
};

// ---------- Tab Nhật ký hoạt động (admin) ----------
const PAGE_SIZE = 50;

const AuditTab = () => {
    const [action, setAction] = useState('');
    const [userFilter, setUserFilter] = useState('');
    const [search, setSearch] = useState('');
    const [limit, setLimit] = useState(PAGE_SIZE);
    const [reloadKey, setReloadKey] = useState(0);
    const [logs, setLogs] = useState({ key: null });
    const key = `${action}:${limit}:${reloadKey}`;

    useEffect(() => {
        // Đổi bộ lọc khi request cũ chưa xong: bỏ qua phản hồi cũ để nó không đè kết quả đã lọc
        let active = true;
        const k = `${action}:${limit}:${reloadKey}`;
        const load = async () => {
            try {
                const res = await axiosClient.get('/api/audit-logs', { params: { limit, action: action || undefined } });
                if (active) setLogs({ key: k, list: res.data, at: new Date() });
            } catch (err) {
                if (active) setLogs({ key: k, error: errorMessage(err) });
            }
        };
        load();
        return () => { active = false; };
    }, [action, limit, reloadKey]);

    const loaded = logs.key !== null;
    const refreshing = loaded && logs.key !== key;

    // Danh sách tài khoản đã xuất hiện trong lịch sử kiểm toán
    const distinctUsers = useMemo(() => {
        const raw = (logs.list || []).map(l => l.username).filter(Boolean);
        return Array.from(new Set(raw));
    }, [logs.list]);

    // Lọc theo người thực hiện và tìm kiếm từ khoá (chi tiết, IP, switch)
    const visibleLogs = useMemo(() => {
        const list = logs.list || [];
        if (!search.trim() && !userFilter) return list;
        const q = search.trim().toLowerCase();
        return list.filter(l => {
            if (userFilter && l.username !== userFilter) return false;
            if (!q) return true;
            const userStr = (l.username || '').toLowerCase();
            const actStr = (ACTION_LABELS[l.action] || l.action).toLowerCase();
            const dpidStr = `switch ${l.dpid}`.toLowerCase();
            const detailStr = describeDetails(l.details).toLowerCase();
            return userStr.includes(q) || actStr.includes(q) || dpidStr.includes(q) || detailStr.includes(q);
        });
    }, [logs.list, search, userFilter]);

    return (
        <Card
            title="Nhật ký hoạt động"
            subtitle={loaded && logs.at ? `Mọi thao tác thay đổi cấu hình · tải lúc ${logs.at.toLocaleTimeString('vi-VN')}` : 'Mọi thao tác thay đổi cấu hình'}
            actions={(
                <div className="toolbar" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <label className="inline-select">
                        <span className="label">Hành động</span>
                        <select className="select" value={action} onChange={(e) => { setAction(e.target.value); setLimit(PAGE_SIZE); }}>
                            <option value="">Tất cả</option>
                            {Object.entries(ACTION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                    </label>
                    {distinctUsers.length > 1 && (
                        <label className="inline-select">
                            <span className="label">Người thực hiện</span>
                            <select className="select" value={userFilter} onChange={(e) => setUserFilter(e.target.value)}>
                                <option value="">Tất cả</option>
                                {distinctUsers.map(u => <option key={u} value={u}>{u}</option>)}
                            </select>
                        </label>
                    )}
                    <div className="flow-search-wrap" style={{ minWidth: 200 }}>
                        <IconSearch size={14} className="flow-search-icon" />
                        <input
                            type="text"
                            className="input flow-search-input"
                            placeholder="Tìm theo chi tiết, IP, switch..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                        {search && (
                            <button type="button" className="flow-search-clear" onClick={() => setSearch('')} aria-label="Xoá tìm kiếm">
                                <IconX size={12} />
                            </button>
                        )}
                    </div>
                    <Button size="sm" icon={<IconRefresh size={14} />} loading={refreshing} onClick={() => setReloadKey(k => k + 1)}>Làm mới</Button>
                </div>
            )}
            flush
        >
            {!loaded && <div style={{ padding: 20, display: 'grid', gap: 12 }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} height={20} />)}</div>}
            {loaded && logs.error && <ErrorState message={logs.error} onRetry={() => setReloadKey(k => k + 1)} />}
            {loaded && !logs.error && visibleLogs.length === 0 && (
                <EmptyState
                    title="Chưa có hoạt động nào"
                    description={search.trim() ? `Không có bản ghi nào khớp với từ khoá "${search}".` : action ? 'Không có bản ghi cho hành động này.' : undefined}
                />
            )}
            {loaded && !logs.error && visibleLogs.length > 0 && (
                <>
                    <div className="table-wrap">
                        <table className="table responsive">
                            <thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Hành động</th><th>Switch</th><th>Chi tiết</th></tr></thead>
                            <tbody>
                                {visibleLogs.map(l => (
                                    <tr key={l.id}>
                                        <td data-label="Thời gian" style={{ whiteSpace: 'nowrap' }}>{formatDateTime(l.timestamp)}</td>
                                        <td data-label="Người"><span className="mono">{l.username || '—'}</span></td>
                                        <td data-label="Hành động"><Badge tone={ACTION_TONES[l.action]}>{ACTION_LABELS[l.action] || l.action}</Badge></td>
                                        <td data-label="Switch">{l.dpid === '-' ? '—' : `Switch ${l.dpid}`}</td>
                                        <td data-label="Chi tiết"><span className="code-cell">{describeDetails(l.details) || '—'}</span></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {logs.list.length >= limit && (
                        <div style={{ padding: 16, textAlign: 'center' }}>
                            <Button size="sm" loading={refreshing} onClick={() => setLimit(l => l + PAGE_SIZE)}>Tải thêm</Button>
                        </div>
                    )}
                </>
            )}
        </Card>
    );
};

const Settings = () => {
    const admin = isAdmin();
    const tabs = [
        { id: 'account', label: 'Tài khoản' },
        ...(admin ? [{ id: 'users', label: 'Người dùng' }, { id: 'devices', label: 'Thiết bị (SNMP)' }, { id: 'audit', label: 'Nhật ký hoạt động' }] : []),
    ];
    const [tab, setTab] = useState('account');

    return (
        <>
            <div className="page-head">
                <div>
                    <h1 className="page-title">Cài đặt</h1>
                    <p className="page-desc">{admin ? 'Tài khoản, người dùng và nhật ký hoạt động' : 'Thông tin và bảo mật tài khoản'}</p>
                </div>
            </div>
            <div className="tabs" role="tablist" aria-label="Cài đặt">
                {tabs.map(t => (
                    <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id}
                        aria-controls={`panel-${t.id}`} className="tab" onClick={() => setTab(t.id)}>
                        {t.label}
                    </button>
                ))}
            </div>
            <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-6)' }}>
                {tab === 'account' && <AccountTab />}
                {tab === 'users' && admin && <UsersTab />}
                {tab === 'devices' && admin && <SnmpSettings />}
                {tab === 'audit' && admin && <AuditTab />}
            </div>
        </>
    );
};

export default Settings;
