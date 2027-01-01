'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import {
  UserPlus,
  Search,
  Shield,
  Lock,
  Unlock,
  Mail,
  X,
} from 'lucide-react';
import { useHubActions, useHubSelector } from '@/lib/store';
import { FallbackImage } from '@/components/FallbackImage';
import { UserStatusBadge } from '@/components/StatusBadge';
import type { TeamUser, UserRole, UserStatus } from '@/lib/types';

const ROLE_SUMMARIES: { role: UserRole; perms: string }[] = [
  { role: 'Admin', perms: 'Toàn quyền hệ thống, cấu hình CDN, phân quyền & khôi phục dữ liệu.' },
  { role: 'Product Manager', perms: 'Quản lý danh mục, SKU, biến thể, cấu phần giá thành & phê duyệt thực tế.' },
  { role: '3D Designer', perms: 'Tải lên & quản trị mô hình .GLB, ảnh render, gán tier 3D Workspace.' },
  { role: 'Sales & BOQ', perms: 'Lập bảng BOQ dự án, xuất báo giá PDF/CSV và xem dữ liệu đã Ready.' },
];

export default function UsersPage() {
  const users = useHubSelector((s) => s.users);
  const { inviteUser, updateUserRole, updateUserStatus } = useHubActions();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | UserStatus>('ALL');

  const [inviteOpen, setInviteOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('Product Manager');
  const [dept, setDept] = useState('Phát triển sản phẩm');

  const [editingUser, setEditingUser] = useState<TeamUser | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('Product Manager');

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
      if (q && !u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [users, deferredQuery, roleFilter, statusFilter]);

  const { activeCount, pendingCount } = useMemo(() => {
    let active = 0;
    let pending = 0;
    for (let i = 0; i < users.length; i += 1) {
      if (users[i].status === 'active') active += 1;
      else if (users[i].status === 'pending') pending += 1;
    }
    return { activeCount: active, pendingCount: pending };
  }, [users]);

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    inviteUser({ name: name.trim(), email: email.trim(), role, department: dept.trim() || 'Nội bộ' });
    setName('');
    setEmail('');
    setInviteOpen(false);
  };

  const avatarToneClass = (tone: TeamUser['avatarTone']) =>
    tone === 'navy'
      ? 'bg-sidebar text-white'
      : tone === 'penn'
      ? 'bg-secondary text-white'
      : tone === 'primary'
      ? 'bg-primary text-white'
      : 'bg-surface-container text-on-surface';

  return (
    <div className="space-y-5 page-enter">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-[20px] sm:text-[24px] text-on-surface tracking-tight">
            Quản lý người dùng &amp; phân quyền
          </h1>
          <p className="text-[13px] text-on-surface-variant mt-0.5">
            Quản trị thành viên nhóm PIM, Designer 3D, Sales &amp; BOQ theo mô hình RBAC.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setInviteOpen(true)}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
        >
          <UserPlus className="w-4 h-4" />
          Mời thành viên
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface border border-outline-variant rounded-md p-4">
          <div className="text-[11px] font-semibold uppercase text-on-surface-variant">Tổng thành viên</div>
          <div className="font-display font-bold text-[26px] text-on-surface mt-1 tabular-nums">{users.length}</div>
        </div>
        <div className="bg-surface border border-outline-variant rounded-md p-4">
          <div className="text-[11px] font-semibold uppercase text-on-surface-variant">Đang hoạt động</div>
          <div className="font-display font-bold text-[26px] text-emerald-700 mt-1 tabular-nums">{activeCount}</div>
        </div>
        <div className="bg-surface border border-outline-variant rounded-md p-4">
          <div className="text-[11px] font-semibold uppercase text-on-surface-variant">Chờ kích hoạt</div>
          <div className="font-display font-bold text-[26px] text-amber-700 mt-1 tabular-nums">{pendingCount}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-surface border border-outline-variant rounded-md p-3.5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo tên hoặc email..."
            className="w-full h-9 pl-9 pr-3 rounded-md border border-outline-variant bg-surface-container-low text-[13px] focus:outline-none focus:bg-surface focus:border-primary"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
          className="h-9 px-3 rounded-md border border-outline-variant bg-surface text-[13px]"
        >
          <option value="ALL">Tất cả vai trò</option>
          <option value="Admin">Admin</option>
          <option value="Product Manager">Product Manager</option>
          <option value="3D Designer">3D Designer</option>
          <option value="Sales & BOQ">Sales &amp; BOQ</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="h-9 px-3 rounded-md border border-outline-variant bg-surface text-[13px]"
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="active">Đang hoạt động</option>
          <option value="pending">Chờ kích hoạt</option>
          <option value="locked">Đã tạm khóa</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-surface border border-outline-variant rounded-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left border-collapse text-[13px]">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant text-[11px] font-semibold uppercase text-on-surface-variant">
                <th className="px-5 py-3">Thành viên</th>
                <th className="px-4 py-3">Vai trò</th>
                <th className="px-4 py-3">Phòng ban</th>
                <th className="px-4 py-3">Hoạt động gần nhất</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-surface-container-low/60">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      {u.avatar ? (
                        <FallbackImage
                          src={u.avatar}
                          alt={u.name}
                          className="w-9 h-9 rounded-full object-cover border border-outline-variant shrink-0"
                        />
                      ) : (
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center font-mono text-[12px] font-bold shrink-0 ${avatarToneClass(
                            u.avatarTone
                          )}`}
                        >
                          {u.initials}
                        </div>
                      )}
                      <div>
                        <div className="font-semibold text-on-surface">{u.name}</div>
                        <div className="text-[12px] font-mono text-on-surface-variant">{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded bg-primary-container text-primary text-[11px] font-semibold">
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-on-surface-variant">{u.department}</td>
                  <td className="px-4 py-3 font-mono text-[12px] text-on-surface-variant">
                    {u.lastActive}
                  </td>
                  <td className="px-4 py-3">
                    <UserStatusBadge status={u.status} />
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingUser(u);
                          setEditRole(u.role);
                        }}
                        className="h-7 px-2.5 rounded border border-outline bg-surface text-[11px] font-semibold hover:bg-surface-container"
                      >
                        Đổi quyền
                      </button>
                      {u.status === 'pending' ? (
                        <button
                          type="button"
                          onClick={() => updateUserStatus(u.id, 'pending')}
                          title="Gửi lại lời mời"
                          className="w-7 h-7 rounded border border-outline bg-surface flex items-center justify-center text-primary hover:bg-surface-container"
                        >
                          <Mail className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            updateUserStatus(u.id, u.status === 'locked' ? 'active' : 'locked')
                          }
                          title={u.status === 'locked' ? 'Mở khóa tài khoản' : 'Tạm khóa tài khoản'}
                          className="w-7 h-7 rounded border border-outline bg-surface flex items-center justify-center text-on-surface-variant hover:text-error hover:bg-surface-container"
                        >
                          {u.status === 'locked' ? (
                            <Unlock className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Permissions Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {ROLE_SUMMARIES.map((rs) => (
          <div key={rs.role} className="bg-surface border border-outline-variant rounded-md p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-primary font-display font-bold text-[14px]">
              <Shield className="w-4 h-4" />
              {rs.role}
            </div>
            <p className="text-[12px] text-on-surface-variant leading-relaxed">{rs.perms}</p>
          </div>
        ))}
      </div>

      {/* Invite Modal */}
      <AnimatePresence>
        {inviteOpen && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInviteOpen(false)}
            className="fixed inset-0 z-50 bg-sidebar/55 flex items-center justify-center p-4"
          >
            <m.form
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleInvite}
              className="w-full max-w-md bg-surface rounded-lg border border-outline-variant shadow-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <h3 className="font-display font-bold text-[16px]">Mời thành viên mới</h3>
                <button type="button" onClick={() => setInviteOpen(false)} className="p-1 rounded hover:bg-surface-container">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3.5">
                <label className="block">
                  <span className="text-[12px] font-semibold uppercase text-on-surface-variant">Họ và tên *</span>
                  <input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full h-9 px-3 rounded border border-outline text-[13px]" />
                </label>
                <label className="block">
                  <span className="text-[12px] font-semibold uppercase text-on-surface-variant">Email công việc *</span>
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full h-9 px-3 rounded border border-outline text-[13px]" />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[12px] font-semibold uppercase text-on-surface-variant">Vai trò</span>
                    <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="mt-1 w-full h-9 px-2.5 rounded border border-outline text-[13px]">
                      <option value="Admin">Admin</option>
                      <option value="Product Manager">Product Manager</option>
                      <option value="3D Designer">3D Designer</option>
                      <option value="Sales & BOQ">Sales &amp; BOQ</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[12px] font-semibold uppercase text-on-surface-variant">Phòng ban</span>
                    <input value={dept} onChange={(e) => setDept(e.target.value)} className="mt-1 w-full h-9 px-2.5 rounded border border-outline text-[13px]" />
                  </label>
                </div>
              </div>
              <div className="px-5 py-3 border-t border-outline-variant bg-surface-container-low flex justify-end gap-2">
                <button type="button" onClick={() => setInviteOpen(false)} className="h-9 px-3.5 rounded border border-outline bg-surface text-[13px]">Hủy</button>
                <button type="submit" className="h-9 px-4 rounded bg-primary text-on-primary text-[13px] font-semibold">Gửi lời mời</button>
              </div>
            </m.form>
          </m.div>
        )}
      </AnimatePresence>

      {/* Edit Role Modal */}
      <AnimatePresence>
        {editingUser && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setEditingUser(null)}
            className="fixed inset-0 z-50 bg-sidebar/55 flex items-center justify-center p-4"
          >
            <m.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-surface rounded-lg border border-outline-variant shadow-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <h3 className="font-display font-bold text-[16px]">Cập nhật vai trò</h3>
                <button type="button" onClick={() => setEditingUser(null)} className="p-1 rounded hover:bg-surface-container">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3">
                <div className="text-[13px]">
                  Thành viên: <strong>{editingUser.name}</strong>
                </div>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full h-9 px-3 rounded border border-outline text-[13px]"
                >
                  <option value="Admin">Admin</option>
                  <option value="Product Manager">Product Manager</option>
                  <option value="3D Designer">3D Designer</option>
                  <option value="Sales & BOQ">Sales &amp; BOQ</option>
                </select>
              </div>
              <div className="px-5 py-3 border-t border-outline-variant bg-surface-container-low flex justify-end gap-2">
                <button type="button" onClick={() => setEditingUser(null)} className="h-9 px-3.5 rounded border border-outline bg-surface text-[13px]">Hủy</button>
                <button
                  type="button"
                  onClick={() => {
                    updateUserRole(editingUser.id, editRole);
                    setEditingUser(null);
                  }}
                  className="h-9 px-4 rounded bg-primary text-on-primary text-[13px] font-semibold"
                >
                  Lưu quyền
                </button>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
