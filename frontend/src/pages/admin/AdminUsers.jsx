import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Truck,
  Unlock,
  UserCheck,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { authAPI } from '../../services/api';

const ROLE_OPTIONS = [
  { value: 'BUYER', label: 'Người mua' },
  { value: 'SELLER', label: 'Nhà vườn' },
  { value: 'ADMIN', label: 'Quản trị viên' },
  { value: 'SHIPPER', label: 'Shipper' },
];

const ROLE_FILTERS = [
  { id: 'All', label: 'Tất cả', apiValue: undefined },
  { id: 'BUYER', label: 'Khách hàng', apiValue: 'BUYER' },
  { id: 'SELLER', label: 'Nhà vườn', apiValue: 'SELLER' },
  { id: 'SHIPPER', label: 'Shipper', apiValue: 'SHIPPER' },
  { id: 'ADMIN', label: 'Quản trị viên', apiValue: 'ADMIN' },
];

const ROLE_BADGE_STYLE = {
  BUYER: 'border-sky-200 bg-sky-50 text-sky-800',
  SELLER: 'border-[#BBF7D0] bg-[#DCFCE7] text-[#14532D]',
  SHIPPER: 'border-amber-300 bg-amber-50 text-[#92400E]',
  ADMIN: 'border-purple-200 bg-purple-50 text-purple-800',
};

function getInitials(name) {
  return (name || 'U')
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [roleFilter, setRoleFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyUserId, setBusyUserId] = useState('');

  const loadUsers = useCallback(async (roleValue, searchValue) => {
    setLoading(true);
    try {
      const selected = ROLE_FILTERS.find((item) => item.id === roleValue);
      const res = await authAPI.getAllUsers({
        role: selected?.apiValue,
        search: searchValue?.trim() || undefined,
      });
      if (res.data?.items) {
        const mapped = res.data.items.map((u) => ({
          id: u.id,
          name: u.full_name || 'Người dùng',
          email: u.email,
          role: u.role,
          roles: u.roles || (u.role ? [u.role] : []),
          status: u.is_active ? 'Active' : 'Inactive',
          joined: new Date(u.created_at || Date.now()).toLocaleDateString('vi-VN', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
          }),
        }));
        setUsers(mapped);
      } else {
        setUsers([]);
      }
    } catch {
      setUsers([]);
      toast.error('Không tải được danh sách tài khoản');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchUsers = useCallback(
    () => loadUsers(roleFilter, search),
    [loadUsers, roleFilter, search]
  );

  useEffect(() => {
    let active = true;
    const selected = ROLE_FILTERS.find((item) => item.id === roleFilter);
    authAPI
      .getAllUsers({ role: selected?.apiValue })
      .then((res) => {
        if (!active) return;
        if (res.data?.items) {
          const mapped = res.data.items.map((u) => ({
            id: u.id,
            name: u.full_name || 'Người dùng',
            email: u.email,
            role: u.role,
            roles: u.roles || (u.role ? [u.role] : []),
            status: u.is_active ? 'Active' : 'Inactive',
            joined: new Date(u.created_at || Date.now()).toLocaleDateString('vi-VN', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            }),
          }));
          setUsers(mapped);
        } else {
          setUsers([]);
        }
      })
      .catch(() => {
        if (active) {
          setUsers([]);
          toast.error('Không tải được danh sách tài khoản');
        }
      });
    return () => {
      active = false;
    };
  }, [roleFilter]);

  const handleChangeRole = async (event, userId) => {
    event.preventDefault();
    const roles = new FormData(event.currentTarget).getAll('roles');
    if (roles.length === 0) {
      toast.error('Chọn ít nhất một vai trò');
      return;
    }
    setBusyUserId(userId);
    try {
      await authAPI.assignRoles(userId, roles);
      toast.success('Đã cập nhật phân quyền tài khoản');
      await fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không thể đổi quyền');
    } finally {
      setBusyUserId('');
    }
  };

  const toggleStatus = async (user) => {
    setBusyUserId(user.id);
    try {
      const nextActive = user.status !== 'Active';
      await authAPI.toggleUserStatus(user.id, nextActive);
      toast.success(nextActive ? `Đã mở khóa ${user.name}` : `Đã khóa tài khoản ${user.name}`);
      await fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Không thể đổi trạng thái');
    } finally {
      setBusyUserId('');
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );
  }, [users, search]);

  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.status === 'Active').length;
    const shippers = users.filter((u) => u.roles.includes('SHIPPER')).length;
    const sellers = users.filter((u) => u.roles.includes('SELLER')).length;
    return { total, active, shippers, sellers };
  }, [users]);

  return (
    <section className="mx-auto w-full max-w-[1400px] space-y-6 pb-12 text-[#14532D]">
      {/* Page Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#15803D]">
            Cổng Quản trị viên / Tài khoản &amp; Phân quyền RBAC
          </p>
          <h1 className="mt-1 font-['Lora',Georgia,serif] text-2xl font-bold tracking-tight text-[#14532D] sm:text-3xl">
            Quản lý người dùng toàn sàn
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Cấp và thu hồi đa vai trò (Người mua, Nhà vườn, Shipper, Quản trị viên) và kiểm soát trạng thái kích hoạt tài khoản.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={fetchUsers}
            disabled={loading}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#BBF7D0] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] shadow-xs transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#15803D] ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={() => toast.success('Hệ thống mời người dùng qua email đang hoạt động')}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[#166534] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Mời người dùng</span>
          </button>
        </div>
      </header>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Tài khoản trong bộ lọc</span>
            <Users className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#14532D]">
            {stats.total}
          </strong>
          <span className="text-[11px] text-[#475569]">Hiển thị theo vai trò đã chọn</span>
        </div>

        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Đang hoạt động</span>
            <UserCheck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#15803D]">
            {stats.active}
          </strong>
          <span className="text-[11px] text-[#475569]">Tài khoản có thể đăng nhập</span>
        </div>

        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Nhà vườn (Seller)</span>
            <ShieldCheck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#14532D]">
            {stats.sellers}
          </strong>
          <span className="text-[11px] text-[#475569]">Đã được gán quyền bán nông sản</span>
        </div>

        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
            <span>Đội ngũ Shipper</span>
            <Truck className="h-4 w-4 text-[#A16207]" aria-hidden="true" />
          </div>
          <strong className="mt-2 block font-['Lora',Georgia,serif] text-2xl font-bold tabular-nums text-[#A16207]">
            {stats.shippers}
          </strong>
          <span className="text-[11px] text-[#475569]">Tài khoản giao vận nội bộ</span>
        </div>
      </div>

      {/* Table Card */}
      <div className="overflow-hidden rounded-2xl border border-[#BBF7D0] bg-white shadow-xs">
        {/* Toolbar */}
        <div className="flex flex-col justify-between gap-3 border-b border-[#DCFCE7] p-4 lg:flex-row lg:items-center">
          <div
            role="tablist"
            aria-label="Lọc theo vai trò người dùng"
            className="flex flex-wrap gap-1 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-1"
          >
            {ROLE_FILTERS.map((filter) => {
              const active = roleFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRoleFilter(filter.id)}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] ${
                    active
                      ? 'bg-[#15803D] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#14532D]'
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchUsers();
            }}
            className="relative w-full lg:max-w-xs"
          >
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Tìm theo tên hoặc địa chỉ email"
              placeholder="Tìm theo tên hoặc email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 w-full rounded-xl border border-[#BBF7D0] bg-white pl-9 pr-3 text-xs text-[#14532D] placeholder:text-[#64748B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D]"
            />
          </form>
        </div>

        {/* Dense RBAC Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#DCFCE7] bg-[#F0FDF4]/80 text-[#475569]">
                <th className="px-4 py-3 font-semibold">Người dùng</th>
                <th className="px-4 py-3 font-semibold">Vai trò hiện tại</th>
                <th className="px-4 py-3 font-semibold">Phân quyền RBAC</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
                <th className="px-4 py-3 font-semibold">Ngày tham gia</th>
                <th className="px-4 py-3 text-right font-semibold">Kiểm soát</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCFCE7]">
              {filtered.map((u) => {
                const isActive = u.status === 'Active';
                const isBusy = busyUserId === u.id;
                return (
                  <tr
                    key={u.id || u.email}
                    className="transition-colors duration-150 hover:bg-[#F0FDF4]/60"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#BBF7D0] bg-[#DCFCE7] text-xs font-bold text-[#14532D]">
                          {getInitials(u.name)}
                        </div>
                        <div className="min-w-0">
                          <strong className="block truncate font-semibold text-[#14532D]">
                            {u.name}
                          </strong>
                          <span className="block truncate text-[11px] text-[#475569]">
                            {u.email}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <span
                            key={r}
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              ROLE_BADGE_STYLE[r] || 'border-slate-200 bg-slate-100 text-slate-700'
                            }`}
                          >
                            <Shield className="h-3 w-3" aria-hidden="true" />
                            <span>{r}</span>
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <form
                        key={u.roles.join('-')}
                        onSubmit={(event) => handleChangeRole(event, u.id)}
                        className="flex flex-wrap items-center gap-2.5"
                      >
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          {ROLE_OPTIONS.map(({ value, label }) => (
                            <label
                              key={value}
                              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-[#14532D]"
                            >
                              <input
                                type="checkbox"
                                name="roles"
                                value={value}
                                defaultChecked={u.roles.includes(value)}
                                className="h-3.5 w-3.5 cursor-pointer accent-[#15803D]"
                              />
                              <span>{label}</span>
                            </label>
                          ))}
                        </div>
                        <button
                          type="submit"
                          disabled={isBusy}
                          className="inline-flex min-h-8 cursor-pointer items-center rounded-lg border border-[#BBF7D0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#15803D] transition-colors duration-150 hover:bg-[#F0FDF4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Lưu quyền
                        </button>
                      </form>
                    </td>

                    <td className="px-4 py-3.5">
                      {isActive ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#14532D]">
                          <CheckCircle2 className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                          <span>Đang hoạt động</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          <span>Đã khóa</span>
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 tabular-nums text-[#475569]">{u.joined}</td>

                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => toggleStatus(u)}
                        className={`inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                          isActive
                            ? 'border-red-200 bg-white text-red-700 hover:bg-red-50 focus-visible:ring-red-600'
                            : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7] focus-visible:ring-[#15803D]'
                        }`}
                      >
                        {isActive ? (
                          <>
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>Khóa</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="h-3 w-3" aria-hidden="true" />
                            <span>Mở khóa</span>
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {loading && (
          <div role="status" className="p-6 text-center text-xs text-[#475569]">
            Đang tải danh sách tài khoản…
          </div>
        )}

        {!loading && filtered.length === 0 && (
          <div className="p-8 text-center text-xs text-[#475569]">
            Không tìm thấy tài khoản nào phù hợp.
          </div>
        )}
      </div>
    </section>
  );
}
