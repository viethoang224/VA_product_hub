'use client';

import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AnimatePresence, m } from 'motion/react';
import {
  LayoutDashboard,
  History,
  FolderTree,
  Grid2x2,
  SlidersHorizontal,
  FileSpreadsheet,
  Images,
  CheckCircle2,
  ArrowLeftRight,
  ShieldCheck,
  Settings,
  Users,
  Search,
  Plus,
  Upload,
  Bell,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  CheckCheck,
  Camera,
  QrCode,
  ChevronDown,
  Check,
  Smartphone,
} from 'lucide-react';
import { useHubActions, useHubSelector } from '@/lib/store';
import { FallbackImage } from './FallbackImage';
import { isRunningStandalone, triggerPwaInstallGuide } from './PwaInstallPrompt';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  matchExact?: boolean;
  matchPrefix?: string;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Workspace',
    items: [
      { label: 'Tổng quan', href: '/', icon: LayoutDashboard, matchExact: true },
      { label: 'Hoạt động gần đây', href: '/activities', icon: History },
    ],
  },
  {
    title: 'Product Management',
    items: [
      { label: 'Danh mục sản phẩm', href: '/products', icon: FolderTree, matchPrefix: '/products' },
      { label: 'Bộ sưu tập', href: '/collections', icon: Grid2x2 },
      { label: 'Thuộc tính', href: '/attributes', icon: SlidersHorizontal },
      { label: 'Dự án & Báo giá', href: '/projects', icon: FileSpreadsheet },
    ],
  },
  {
    title: 'Media Management',
    items: [
      { label: 'Kho lưu trữ Media', href: '/media', icon: Images, matchExact: true },
      { label: 'Duyệt & Đồng bộ mẫu', href: '/media/review', icon: CheckCircle2 },
    ],
  },
  {
    title: 'Data Management',
    items: [
      { label: 'Nhập / Xuất', href: '/import-export', icon: ArrowLeftRight },
      { label: 'Chất lượng dữ liệu', href: '/data-quality', icon: ShieldCheck },
    ],
  },
  {
    title: 'System',
    items: [
      { label: 'Cài đặt', href: '/settings', icon: Settings },
      { label: 'Quản lý người dùng', href: '/users', icon: Users },
    ],
  },
];

function getUserInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

function isNavActive(pathname: string, item: NavItem) {
  if (item.href.includes('#') || item.href.includes('?')) return false;
  if (item.matchExact) return pathname === item.href;
  if (item.matchPrefix) return pathname === item.matchPrefix || pathname.startsWith(`${item.matchPrefix}/`);
  return pathname === item.href;
}

const SidebarPendingBadge = memo(function SidebarPendingBadge() {
  const pendingMediaCount = useHubSelector((s) => {
    let count = 0;
    for (let i = 0; i < s.media.length; i += 1) {
      const item = s.media[i];
      const status =
        item.approvalStatus || (item.syncedToProduct || item.linkedSku ? 'approved' : 'pending');
      if (status === 'pending') count += 1;
    }
    return count;
  });

  if (pendingMediaCount <= 0) return null;
  return (
    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px] font-bold tabular-nums">
      {pendingMediaCount}
    </span>
  );
});

const SidebarInstallButton = memo(function SidebarInstallButton({
  onAfterClick,
}: {
  onAfterClick: () => void;
}) {
  const [standalone, setStandalone] = useState(true);

  useEffect(() => {
    setStandalone(isRunningStandalone());
    const onInstalled = () => setStandalone(true);
    window.addEventListener('appinstalled', onInstalled);
    return () => window.removeEventListener('appinstalled', onInstalled);
  }, []);

  if (standalone) return null;

  return (
    <div className="px-3 pt-2 shrink-0">
      <button
        type="button"
        onClick={() => {
          onAfterClick();
          triggerPwaInstallGuide();
        }}
        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md border border-white/15 bg-white/6 hover:bg-white/12 text-left text-[12px] font-medium text-white transition-colors"
      >
        <Smartphone className="w-4 h-4 text-sky-300 shrink-0" />
        <span className="truncate">Thêm vào màn hình chính</span>
      </button>
    </div>
  );
});

const SidebarUserCard = memo(function SidebarUserCard({
  onNavigate,
}: {
  onNavigate: () => void;
}) {
  const currentUser = useHubSelector((s) => s.currentUser);
  return (
    <div className="p-3 border-t border-white/10 shrink-0">
      <Link
        href="/users"
        onClick={onNavigate}
        className="flex items-center gap-3 p-2 rounded-md hover:bg-white/8 transition-colors"
      >
        {currentUser.avatar ? (
          <div className="w-8 h-8 rounded-full overflow-hidden shrink-0 border border-white/20">
            <FallbackImage
              src={currentUser.avatar}
              alt={currentUser.name}
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div className="w-8 h-8 rounded-full shrink-0 border border-white/20 bg-primary/80 text-white text-[11px] font-bold flex items-center justify-center">
            {currentUser.initials || getUserInitials(currentUser.name)}
          </div>
        )}
        <div className="min-w-0 leading-tight">
          <div className="text-[13px] font-semibold text-white truncate">
            {currentUser.name}
          </div>
          <div className="text-[11px] text-sidebar-muted truncate">
            {currentUser.role} · {currentUser.department}
          </div>
        </div>
      </Link>
    </div>
  );
});

const SidebarContent = memo(function SidebarContent({
  pathname,
  collapsed,
  isMobile,
  onToggleCollapse,
  onCloseMobile,
  onQuickUpload,
  onQuickVisualSearch,
}: {
  pathname: string;
  collapsed: boolean;
  isMobile: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onQuickUpload?: () => void;
  onQuickVisualSearch?: (tab: 'visual' | 'qr') => void;
}) {
  const expanded = !collapsed || isMobile;

  return (
    <div
      className={`flex flex-col h-full bg-sidebar text-white select-none ${
        isMobile ? 'pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]' : ''
      }`}
    >
      {/* Brand header */}
      <div className="h-14 sm:h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <Link
          href="/"
          onClick={onCloseMobile}
          className="flex items-center gap-3 min-w-0"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/va-mark.png"
            alt="Van Anh Interior & Design"
            className="w-9 h-9 rounded-lg object-cover shrink-0 border border-white/15 shadow-xs"
          />
          {expanded && (
            <div className="min-w-0 leading-tight">
              <div className="font-display font-bold text-[15px] tracking-tight truncate text-white">
                Van Anh
              </div>
              <div className="text-[10px] text-sidebar-muted tracking-[0.08em] uppercase truncate">
                Interior &amp; Design
              </div>
            </div>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Đóng menu"
            className="p-2 rounded-md text-sidebar-muted hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
            className="hidden lg:flex w-7 h-7 rounded-md items-center justify-center text-sidebar-muted hover:text-white hover:bg-white/10 transition-colors"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Mobile/Tablet quick actions inside drawer for narrow phones & Z Flip */}
      {isMobile && onQuickUpload && onQuickVisualSearch && (
        <div className="px-3 pt-3 pb-2 border-b border-white/10 grid grid-cols-3 gap-1.5 shrink-0 sm:hidden">
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onQuickUpload();
            }}
            className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-md bg-white/8 hover:bg-white/14 text-[10px] font-medium text-white"
          >
            <Upload className="w-4 h-4 text-sky-300" />
            <span className="truncate">Tải Media</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onQuickVisualSearch('visual');
            }}
            className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-md bg-white/8 hover:bg-white/14 text-[10px] font-medium text-white"
          >
            <Camera className="w-4 h-4 text-sky-300" />
            <span className="truncate">Tìm ảnh AI</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onQuickVisualSearch('qr');
            }}
            className="flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-md bg-white/8 hover:bg-white/14 text-[10px] font-medium text-white"
          >
            <QrCode className="w-4 h-4 text-sky-300" />
            <span className="truncate">Quét QR</span>
          </button>
        </div>
      )}

      {/* Nav groups */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            {expanded && (
              <div className="px-2.5 mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-sidebar-muted/75">
                {group.title}
              </div>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(pathname, item);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onCloseMobile}
                      title={!expanded ? item.label : undefined}
                      className={`flex items-center gap-3 px-2.5 py-2 rounded-md text-[13px] font-medium transition-colors ${
                        active
                          ? 'bg-primary text-white'
                          : 'text-sidebar-muted hover:text-white hover:bg-white/8'
                      } ${!expanded ? 'justify-center px-2' : ''}`}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      {expanded && (
                        <>
                          <span className="truncate flex-1">{item.label}</span>
                          {item.href === '/media/review' && <SidebarPendingBadge />}
                        </>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Bottom Install App Button (hidden once running as installed standalone app) */}
      {expanded && <SidebarInstallButton onAfterClick={onCloseMobile} />}

      {/* Bottom Workspace User card */}
      {expanded && <SidebarUserCard onNavigate={onCloseMobile} />}
    </div>
  );
});

const HeaderGlobalSearch = memo(function HeaderGlobalSearch() {
  const router = useRouter();
  const { openVisualSearch } = useHubActions();
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [searchFocused, setSearchFocused] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const isDropdownOpen = searchFocused && searchQuery.trim().length > 0;

  // Only read store slices inside dropdown when user is actively searching
  const products = useHubSelector((s) => (isDropdownOpen ? s.products : null));
  const media = useHubSelector((s) => (isDropdownOpen ? s.media : null));
  const projects = useHubSelector((s) => (isDropdownOpen ? s.projects : null));

  useEffect(() => {
    if (!searchFocused) return;
    function handleOutside(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [searchFocused]);

  const searchResults = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    if (!q || !products || !media || !projects) {
      return { products: [], media: [], projects: [] };
    }
    return {
      products: products
        .filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q)
        )
        .slice(0, 4),
      media: media
        .filter(
          (item) =>
            item.filename.toLowerCase().includes(q) ||
            (item.linkedSku || '').toLowerCase().includes(q)
        )
        .slice(0, 3),
      projects: projects
        .filter(
          (pr) =>
            pr.name.toLowerCase().includes(q) || pr.client.toLowerCase().includes(q)
        )
        .slice(0, 2),
    };
  }, [deferredSearchQuery, products, media, projects]);

  const hasResults =
    searchResults.products.length > 0 ||
    searchResults.media.length > 0 ||
    searchResults.projects.length > 0;

  return (
    <div ref={searchRef} className="relative flex-1 min-w-0">
      <Search className="w-4 h-4 text-on-surface-variant absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type="search"
        value={searchQuery}
        onFocus={() => setSearchFocused(true)}
        onChange={(e) => {
          setSearchQuery(e.target.value);
          setSearchFocused(true);
        }}
        placeholder="Tìm sản phẩm, media, BOQ..."
        className="w-full h-9 pl-8 sm:pl-9 pr-14 sm:pr-20 rounded-md bg-surface-container-low border border-outline-variant text-[13px] placeholder:text-on-surface-variant/75 focus:outline-none focus:bg-surface focus:border-primary transition-colors"
      />
      <div className="absolute right-1 sm:right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => openVisualSearch('visual')}
          title="Tìm sản phẩm bằng ảnh khách gửi / chụp ảnh"
          aria-label="Tìm bằng ảnh"
          className="w-7 h-7 rounded flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors"
        >
          <Camera className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => openVisualSearch('qr')}
          title="Quét mã QR mẫu Showroom"
          aria-label="Quét mã QR Showroom"
          className="w-7 h-7 rounded flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors"
        >
          <QrCode className="w-4 h-4" />
        </button>
      </div>

      <AnimatePresence>
        {isDropdownOpen && (
          <m.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-x-2.5 top-[calc(3.5rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-0 sm:top-full sm:mt-1.5 bg-surface border border-outline-variant rounded-md shadow-lg overflow-hidden z-40 max-h-[min(24rem,65dvh)] overflow-y-auto overscroll-contain"
          >
            {!hasResults ? (
              <div className="p-4 text-[13px] text-on-surface-variant text-center">
                Không tìm thấy kết quả phù hợp với &ldquo;{searchQuery}&rdquo;
              </div>
            ) : (
              <div className="divide-y divide-outline-variant">
                {searchResults.products.length > 0 && (
                  <div className="p-2">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Sản phẩm ({searchResults.products.length})
                    </div>
                    {searchResults.products.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          router.push(`/products/${p.id}`);
                          setSearchFocused(false);
                          setSearchQuery('');
                        }}
                        className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-surface-container-low text-left"
                      >
                        <div className="w-8 h-8 rounded overflow-hidden shrink-0 border border-outline-variant">
                          <FallbackImage src={p.image} alt={p.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-medium text-on-surface truncate">
                            {p.name}
                          </div>
                          <div className="text-[11px] font-mono text-on-surface-variant">
                            {p.sku} • {p.category}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.media.length > 0 && (
                  <div className="p-2">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Media ({searchResults.media.length})
                    </div>
                    {searchResults.media.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          router.push('/media');
                          setSearchFocused(false);
                          setSearchQuery('');
                        }}
                        className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-surface-container-low text-left"
                      >
                        <Images className="w-4 h-4 text-primary shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-[12px] font-mono text-on-surface truncate">
                            {item.filename}
                          </div>
                          <div className="text-[11px] text-on-surface-variant">
                            {item.categoryLabel}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                {searchResults.projects.length > 0 && (
                  <div className="p-2">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Dự án BOQ ({searchResults.projects.length})
                    </div>
                    {searchResults.projects.map((pr) => (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => {
                          router.push('/projects');
                          setSearchFocused(false);
                          setSearchQuery('');
                        }}
                        className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-surface-container-low text-left"
                      >
                        <FileSpreadsheet className="w-4 h-4 text-secondary shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-medium text-on-surface truncate">
                            {pr.name}
                          </div>
                          <div className="text-[11px] text-on-surface-variant">
                            {pr.client}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
});

const HeaderNotifications = memo(function HeaderNotifications() {
  const router = useRouter();
  const notifications = useHubSelector((s) => s.notifications);
  const { markAllNotificationsRead, markNotificationRead } = useHubActions();
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const unreadCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < notifications.length; i += 1) {
      if (!notifications[i].read) count += 1;
    }
    return count;
  }, [notifications]);

  useEffect(() => {
    if (!notifOpen) return;
    function handleOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [notifOpen]);

  return (
    <div ref={notifRef} className="relative">
      <button
        type="button"
        onClick={() => setNotifOpen((o) => !o)}
        aria-label="Thông báo"
        className="relative w-9 h-9 rounded-md border border-outline-variant bg-surface flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-error" />
        )}
      </button>

      <AnimatePresence>
        {notifOpen && (
          <m.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-x-2.5 top-[calc(3.5rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-80 bg-surface border border-outline-variant rounded-md shadow-lg overflow-hidden z-40"
          >
            <div className="px-4 py-2.5 border-b border-outline-variant flex items-center justify-between bg-surface-container-low">
              <span className="text-[13px] font-semibold text-on-surface">
                Thông báo ({unreadCount})
              </span>
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Đọc tất cả
              </button>
            </div>
            <div className="divide-y divide-outline-variant max-h-80 overflow-y-auto">
              {notifications.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    markNotificationRead(n.id);
                    setNotifOpen(false);
                    router.push(n.href);
                  }}
                  className={`w-full text-left px-4 py-3 hover:bg-surface-container-low transition-colors ${
                    !n.read ? 'bg-primary-container/40' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-on-surface truncate">
                      {n.title}
                    </span>
                    <span className="text-[10px] font-mono text-on-surface-variant shrink-0">
                      {n.time}
                    </span>
                  </div>
                  <p className="text-[12px] text-on-surface-variant mt-0.5 line-clamp-2">
                    {n.detail}
                  </p>
                </button>
              ))}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
});

const HeaderProfileSwitcher = memo(function HeaderProfileSwitcher() {
  const users = useHubSelector((s) => s.users);
  const currentUser = useHubSelector((s) => s.currentUser);
  const { switchActiveUser } = useHubActions();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const activeUsers = useMemo(
    () => users.filter((u) => u.status === 'active'),
    [users]
  );

  useEffect(() => {
    if (!profileOpen) return;
    function handleOutside(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [profileOpen]);

  return (
    <div ref={profileRef} className="relative pl-1.5 sm:pl-2 sm:ml-1 border-l border-outline-variant">
      <button
        type="button"
        onClick={() => setProfileOpen((o) => !o)}
        aria-label="Chuyển tài khoản làm việc"
        className="flex items-center gap-2 py-1 px-1 sm:px-1.5 rounded-md hover:bg-surface-container-low transition-colors"
      >
        {currentUser.avatar ? (
          <div className="w-8 h-8 rounded-full overflow-hidden border border-outline-variant shrink-0">
            <FallbackImage
              src={currentUser.avatar}
              alt={currentUser.name}
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div className="w-8 h-8 rounded-full border border-primary/30 bg-primary-container text-primary text-[11px] font-bold flex items-center justify-center shrink-0">
            {currentUser.initials || getUserInitials(currentUser.name)}
          </div>
        )}
        <div className="hidden md:block text-left leading-tight">
          <div className="text-[13px] font-semibold text-on-surface flex items-center gap-1">
            <span>{currentUser.name}</span>
            <ChevronDown className="w-3.5 h-3.5 text-on-surface-variant" />
          </div>
          <div className="text-[11px] text-on-surface-variant truncate max-w-[155px]">
            {currentUser.role === 'Admin' || currentUser.role === 'Product Manager'
              ? 'Quản lý'
              : 'Nhân viên'}{' '}
            · {currentUser.role}
          </div>
        </div>
      </button>

      <AnimatePresence>
        {profileOpen && (
          <m.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-x-2.5 top-[calc(3.5rem+env(safe-area-inset-top))] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1.5 sm:w-72 bg-surface border border-outline-variant rounded-md shadow-lg overflow-hidden z-40 max-h-[75dvh] overflow-y-auto overscroll-contain"
          >
            <div className="px-3.5 py-2.5 border-b border-outline-variant bg-surface-container-low">
              <div className="text-[12px] font-semibold text-on-surface">
                Chuyển vai trò thao tác
              </div>
              <div className="text-[11px] text-on-surface-variant">
                Chọn tài khoản Nhân viên để chụp/tải ảnh hoặc Quản lý để duyệt
              </div>
            </div>
            <div className="p-1.5 space-y-0.5">
              {activeUsers.map((u) => {
                const isSelected = u.id === currentUser.id;
                const isManager = u.role === 'Admin' || u.role === 'Product Manager';
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      switchActiveUser(u.id);
                      setProfileOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-left transition-colors ${
                      isSelected
                        ? 'bg-primary-container/60 text-on-surface'
                        : 'hover:bg-surface-container-low text-on-surface'
                    }`}
                  >
                    <div className="w-7 h-7 rounded-full bg-surface-container border border-outline-variant text-[10px] font-bold flex items-center justify-center shrink-0 text-primary">
                      {u.initials || getUserInitials(u.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-semibold truncate flex items-center gap-1.5">
                        <span>{u.name}</span>
                        <span
                          className={`text-[10px] font-semibold ${
                            isManager ? 'text-primary' : 'text-emerald-700'
                          }`}
                        >
                          · {isManager ? 'Quản lý' : 'Nhân viên'}
                        </span>
                      </div>
                      <div className="text-[11px] text-on-surface-variant truncate">
                        {u.role} · {u.department}
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-primary shrink-0" />}
                  </button>
                );
              })}
            </div>
            <div className="px-3.5 py-2 border-t border-outline-variant bg-surface-container-low flex items-center justify-between">
              <Link
                href="/activities"
                onClick={() => setProfileOpen(false)}
                className="text-[11px] font-semibold text-primary hover:underline"
              >
                Hoạt động gần đây
              </Link>
              <Link
                href="/users"
                onClick={() => setProfileOpen(false)}
                className="text-[11px] font-medium text-on-surface-variant hover:text-on-surface"
              >
                Quản lý tài khoản
              </Link>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
});

export function HubShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { setAddProductModalOpen, setUploadModalOpen, openVisualSearch } = useHubActions();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleToggleCollapse = useCallback(() => setCollapsed((c) => !c), []);
  const handleCloseMobile = useCallback(() => setMobileOpen(false), []);
  const handleQuickUpload = useCallback(() => setUploadModalOpen(true), [setUploadModalOpen]);

  return (
    <div className="min-h-[100dvh] flex bg-surface-container-low text-on-surface">
      {/* Desktop Sidebar (compact on iPad landscape, full on wide desktop) */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-[100dvh] transition-[width] duration-200 z-30 print:hidden ${
          collapsed ? 'w-[72px]' : 'w-60 xl:w-64'
        }`}
      >
        <SidebarContent
          pathname={pathname}
          collapsed={collapsed}
          isMobile={false}
          onToggleCollapse={handleToggleCollapse}
          onCloseMobile={handleCloseMobile}
        />
      </aside>

      {/* Mobile & Tablet Portrait Sidebar Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onClick={handleCloseMobile}
              className="fixed inset-0 bg-sidebar/60 z-40 lg:hidden print:hidden"
            />
            <m.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="fixed left-0 top-0 bottom-0 w-[min(17.5rem,84vw)] h-[100dvh] z-50 lg:hidden print:hidden"
            >
              <SidebarContent
                pathname={pathname}
                collapsed={collapsed}
                isMobile
                onToggleCollapse={handleToggleCollapse}
                onCloseMobile={handleCloseMobile}
                onQuickUpload={handleQuickUpload}
                onQuickVisualSearch={openVisualSearch}
              />
            </m.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Global Header with iPhone safe-area support */}
        <header className="sticky top-0 z-20 pt-[env(safe-area-inset-top)] bg-surface border-b border-outline-variant print:hidden">
          <div className="h-14 sm:h-16 px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-1.5 sm:gap-3">
            <div className="flex items-center gap-1.5 sm:gap-3 flex-1 min-w-0 max-w-xl">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Mở menu điều hướng"
                className="lg:hidden w-9 h-9 rounded-md flex items-center justify-center text-on-surface-variant hover:bg-surface-container shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>

              <HeaderGlobalSearch />
            </div>

            {/* Header Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setUploadModalOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-outline bg-surface text-[13px] font-medium text-on-surface hover:bg-surface-container-low transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Tải lên Media</span>
                <span className="md:hidden">Tải lên</span>
              </button>
              <button
                type="button"
                onClick={() => setAddProductModalOpen(true)}
                aria-label="Thêm sản phẩm"
                className="inline-flex items-center justify-center gap-1.5 w-9 sm:w-auto h-9 sm:px-3.5 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Thêm sản phẩm</span>
              </button>

              <HeaderNotifications />
              <HeaderProfileSwitcher />
            </div>
          </div>
        </header>

        {/* Main View Area */}
        <main className="flex-1 min-w-0 p-3 sm:p-4 lg:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="max-w-[1440px] mx-auto w-full min-w-0">{children}</div>
        </main>
      </div>
    </div>
  );
}
