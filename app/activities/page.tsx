'use client';

import { useDeferredValue, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import {
  Search,
  Download,
  Plus,
  Package,
  Images,
  FileSpreadsheet,
  ArrowLeftRight,
  Settings,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  X,
  RotateCcw,
} from 'lucide-react';
import { useHub } from '@/lib/store';
import { downloadTextFile, formatNumber, toCsv } from '@/lib/format';
import type { ActivityLog } from '@/lib/types';
import { FallbackImage } from '@/components/FallbackImage';
import { MediaApprovalStatusText } from '@/components/StatusBadge';

type CategoryFilter = 'all' | 'photo_workflow' | ActivityLog['category'];

const CATEGORY_META: Record<
  ActivityLog['category'],
  {
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    textClass: string;
    defaultHref: string;
  }
> = {
  product: {
    label: 'Sản phẩm',
    shortLabel: 'Sản phẩm',
    icon: Package,
    textClass: 'text-primary',
    defaultHref: '/products',
  },
  media: {
    label: 'Media & 3D',
    shortLabel: 'Media & 3D',
    icon: Images,
    textClass: 'text-secondary',
    defaultHref: '/media',
  },
  boq: {
    label: 'Dự án & Báo giá',
    shortLabel: 'Báo giá',
    icon: FileSpreadsheet,
    textClass: 'text-emerald-700',
    defaultHref: '/projects',
  },
  data: {
    label: 'Nhập / Xuất',
    shortLabel: 'Dữ liệu',
    icon: ArrowLeftRight,
    textClass: 'text-amber-700',
    defaultHref: '/import-export',
  },
  system: {
    label: 'Hệ thống',
    shortLabel: 'Hệ thống',
    icon: Settings,
    textClass: 'text-on-surface-variant',
    defaultHref: '/settings',
  },
};

const QUICK_EVENT_PRESETS: Array<{
  label: string;
  category: ActivityLog['category'];
}> = [
  { label: 'Tạo sản phẩm mới', category: 'product' },
  { label: 'Phê duyệt mẫu', category: 'product' },
  { label: 'Cập nhật trạng thái kinh doanh', category: 'product' },
  { label: 'Thu thập mẫu mới', category: 'media' },
  { label: 'Hoàn thiện phối cảnh 3D', category: 'media' },
  { label: 'Cập nhật trạng thái báo giá', category: 'boq' },
  { label: 'Xuất / nhập tệp dữ liệu', category: 'data' },
  { label: 'Cập nhật quy tắc phê duyệt', category: 'system' },
];

const WEEKDAYS_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

function parseDateKey(dateStr: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateStr.trim());
  if (!match) return null;
  return {
    day: Number(match[1]),
    month: Number(match[2]),
    year: Number(match[3]),
  };
}

function formatDateKey(year: number, month: number, day: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(day)}/${pad(month)}/${year}`;
}

interface CalendarCell {
  key: string;
  day: number;
  month: number;
  year: number;
  inCurrentMonth: boolean;
}

function buildCalendarCells(year: number, month: number): CalendarCell[] {
  const firstDayOfMonth = new Date(year, month - 1, 1);
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const prevMonthYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const daysInPrevMonth = new Date(prevMonthYear, prevMonth, 0).getDate();
  const nextMonthYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;

  const cells: CalendarCell[] = [];

  for (let i = startOffset - 1; i >= 0; i -= 1) {
    const day = daysInPrevMonth - i;
    cells.push({
      key: formatDateKey(prevMonthYear, prevMonth, day),
      day,
      month: prevMonth,
      year: prevMonthYear,
      inCurrentMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({
      key: formatDateKey(year, month, day),
      day,
      month,
      year,
      inCurrentMonth: true,
    });
  }

  let nextDay = 1;
  while (cells.length < 42) {
    cells.push({
      key: formatDateKey(nextMonthYear, nextMonth, nextDay),
      day: nextDay,
      month: nextMonth,
      year: nextMonthYear,
      inCurrentMonth: false,
    });
    nextDay += 1;
  }

  return cells;
}

function getDatePart(timestamp: string): string {
  return timestamp.split(' ')[0] || 'Khác';
}

function getTimePart(timestamp: string): string {
  return timestamp.split(' ')[1] || '';
}

function getDateGroupLabel(dateStr: string): string {
  if (dateStr === '29/12/2026') return 'Hôm nay · 29/12/2026';
  if (dateStr === '28/12/2026') return 'Hôm qua · 28/12/2026';
  return `Ngày ${dateStr}`;
}

export default function ActivitiesPage() {
  const { activities, media, currentUser, logActivity, pushToast } = useHub();

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [actorFilter, setActorFilter] = useState('ALL');

  const latestDateKey = useMemo(
    () => getDatePart(activities[0]?.timestamp || '29/12/2026'),
    [activities]
  );

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [calendarView, setCalendarView] = useState<{ year: number; month: number }>(() => {
    const parsed = parseDateKey(getDatePart(activities[0]?.timestamp || '29/12/2026'));
    return parsed ? { year: parsed.year, month: parsed.month } : { year: 2026, month: 12 };
  });

  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteAction, setNoteAction] = useState(QUICK_EVENT_PRESETS[0].label);
  const [noteTarget, setNoteTarget] = useState('');
  const [noteCategory, setNoteCategory] = useState<ActivityLog['category']>(
    QUICK_EVENT_PRESETS[0].category
  );

  const actors = useMemo(
    () => Array.from(new Set(activities.map((a) => a.actor))),
    [activities]
  );

  const isPhotoWorkflowActivity = (act: ActivityLog) => {
    if (act.mediaId || act.reviewStatus || act.thumbnail) return true;
    const text = `${act.action} ${act.detail || ''}`.toLowerCase();
    return (
      text.includes('ảnh') ||
      text.includes('video') ||
      text.includes('duyệt') ||
      text.includes('chụp') ||
      text.includes('upload')
    );
  };

  const photoWorkflowCount = useMemo(
    () => activities.filter(isPhotoWorkflowActivity).length,
    [activities]
  );

  const filteredWithoutDate = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return activities.filter((act) => {
      if (categoryFilter === 'photo_workflow') {
        if (!isPhotoWorkflowActivity(act)) return false;
      } else if (categoryFilter !== 'all' && act.category !== categoryFilter) {
        return false;
      }
      if (actorFilter !== 'ALL' && act.actor !== actorFilter) return false;
      if (
        q &&
        !act.actor.toLowerCase().includes(q) &&
        !act.action.toLowerCase().includes(q) &&
        !act.target.toLowerCase().includes(q) &&
        !(act.detail || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activities, deferredQuery, categoryFilter, actorFilter]);

  const dateCounts = useMemo(() => {
    const map = new Map<string, number>();
    filteredWithoutDate.forEach((act) => {
      const key = getDatePart(act.timestamp);
      map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [filteredWithoutDate]);

  const filtered = useMemo(() => {
    if (!selectedDate) return filteredWithoutDate;
    return filteredWithoutDate.filter((act) => getDatePart(act.timestamp) === selectedDate);
  }, [filteredWithoutDate, selectedDate]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, ActivityLog[]>();
    filtered.forEach((item) => {
      const key = getDatePart(item.timestamp);
      const list = map.get(key) || [];
      list.push(item);
      map.set(key, list);
    });
    return Array.from(map.entries());
  }, [filtered]);

  const todayCount = useMemo(
    () => activities.filter((a) => getDatePart(a.timestamp) === latestDateKey).length,
    [activities, latestDateKey]
  );

  const calendarCells = useMemo(
    () => buildCalendarCells(calendarView.year, calendarView.month),
    [calendarView.year, calendarView.month]
  );

  const monthActiveStats = useMemo(() => {
    let activeDays = 0;
    let totalEvents = 0;
    calendarCells.forEach((cell) => {
      if (!cell.inCurrentMonth) return;
      const count = dateCounts.get(cell.key) || 0;
      if (count > 0) {
        activeDays += 1;
        totalEvents += count;
      }
    });
    return { activeDays, totalEvents };
  }, [calendarCells, dateCounts]);

  const recentActiveDates = useMemo(() => {
    const entries: Array<{ key: string; shortLabel: string; count: number }> = [];
    dateCounts.forEach((count, key) => {
      entries.push({
        key,
        shortLabel: key.slice(0, 5),
        count,
      });
    });
    return entries.slice(0, 4);
  }, [dateCounts]);

  const handleSelectCalendarDate = (cell: CalendarCell) => {
    if (!cell.inCurrentMonth) {
      setCalendarView({ year: cell.year, month: cell.month });
    }
    setSelectedDate((curr) => (curr === cell.key ? null : cell.key));
  };

  const handlePrevMonth = () => {
    setCalendarView((curr) =>
      curr.month === 1
        ? { year: curr.year - 1, month: 12 }
        : { year: curr.year, month: curr.month - 1 }
    );
  };

  const handleNextMonth = () => {
    setCalendarView((curr) =>
      curr.month === 12
        ? { year: curr.year + 1, month: 1 }
        : { year: curr.year, month: curr.month + 1 }
    );
  };

  const handleJumpToday = () => {
    const parsed = parseDateKey(latestDateKey);
    if (parsed) {
      setCalendarView({ year: parsed.year, month: parsed.month });
    }
    setSelectedDate(latestDateKey);
  };

  const handleExportCsv = () => {
    const headers = ['Thời gian', 'Sự kiện', 'Đối tượng', 'Người thực hiện', 'Phân hệ'];
    const rows = filtered.map((a) => [
      a.timestamp,
      a.action,
      a.target,
      a.actor,
      CATEGORY_META[a.category].label,
    ]);
    const filename = `va-hoat-dong-${filtered.length}.csv`;
    downloadTextFile(filename, '\uFEFF' + toCsv(headers, rows), 'text/csv;charset=utf-8;');
    pushToast(`Đã xuất ${filtered.length} sự kiện ra tệp ${filename}`);
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTarget.trim()) return;
    logActivity(noteAction.trim(), noteTarget.trim(), noteCategory, currentUser.name, {
      role: currentUser.role,
      href: CATEGORY_META[noteCategory].defaultHref,
    });
    setNoteTarget('');
    setNoteModalOpen(false);
    pushToast('Đã ghi nhận sự kiện mới');
  };

  const resetFilters = () => {
    setQuery('');
    setCategoryFilter('all');
    setActorFilter('ALL');
    setSelectedDate(null);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16 }}
      className="space-y-5"
    >
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-[24px] leading-tight tracking-tight text-on-surface">
            Hoạt động gần đây
          </h1>
          <p className="text-[13px] text-on-surface-variant mt-0.5">
            Tổng hợp sự kiện chính trong hệ thống — nhấn trực tiếp vào từng mục để mở phân hệ xem chi tiết.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px] font-medium text-on-surface hover:bg-surface-container transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Xuất CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setNoteModalOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Ghi nhận sự kiện</span>
          </button>
        </div>
      </div>

      {/* Compact Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface border border-outline-variant rounded-md px-4 py-3.5 flex items-baseline justify-between gap-3">
          <span className="text-[12px] font-semibold text-on-surface-variant">Tổng sự kiện</span>
          <span className="font-display font-bold text-[24px] leading-none text-on-surface tabular-nums">
            {formatNumber(activities.length)}
          </span>
        </div>
        <div className="bg-surface border border-outline-variant rounded-md px-4 py-3.5 flex items-baseline justify-between gap-3">
          <span className="text-[12px] font-semibold text-on-surface-variant">
            Hôm nay ({latestDateKey})
          </span>
          <span className="font-display font-bold text-[24px] leading-none text-primary tabular-nums">
            {formatNumber(todayCount)}
          </span>
        </div>
        <div className="bg-surface border border-outline-variant rounded-md px-4 py-3.5 flex items-baseline justify-between gap-3">
          <span className="text-[12px] font-semibold text-on-surface-variant">Thành viên tham gia</span>
          <span className="font-display font-bold text-[24px] leading-none text-on-surface tabular-nums">
            {formatNumber(actors.length)}
          </span>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-surface border border-outline-variant rounded-md p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm sự kiện, sản phẩm, dự án hoặc thành viên..."
              className="w-full h-9 pl-9 pr-3 rounded-md border border-outline-variant bg-surface-container-low text-[13px] focus:outline-none focus:bg-surface focus:border-primary"
            />
          </div>

          <select
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            aria-label="Lọc theo thành viên"
            className="h-9 px-3 rounded-md border border-outline-variant bg-surface text-[13px] focus:outline-none focus:border-primary"
          >
            <option value="ALL">Tất cả thành viên</option>
            {actors.map((actor) => (
              <option key={actor} value={actor}>
                {actor}
              </option>
            ))}
          </select>
        </div>

        {/* Category Segmented Filter Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Tất cả (${activities.length})` },
                { id: 'photo_workflow', label: `Ảnh mẫu & Kiểm duyệt (${photoWorkflowCount})` },
                { id: 'product', label: 'Sản phẩm' },
                { id: 'media', label: 'Media & 3D' },
                { id: 'boq', label: 'Báo giá BOQ' },
                { id: 'data', label: 'Nhập / Xuất' },
                { id: 'system', label: 'Hệ thống' },
              ] as { id: CategoryFilter; label: string }[]
            ).map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`relative h-8 px-3 rounded-md text-[12px] font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'text-on-primary'
                      : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="activity-cat-tab"
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 rounded-md bg-primary -z-0"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {(query || categoryFilter !== 'all' || actorFilter !== 'ALL' || selectedDate !== null) && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-primary hover:underline whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Đặt lại bộ lọc
            </button>
          )}
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left 8 Cols: Crisp Scannable Activity Feed */}
        <div className="xl:col-span-8 bg-surface border border-outline-variant rounded-md overflow-hidden">
          {selectedDate && (
            <div className="px-5 py-3 bg-surface-container-low border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] text-on-surface">
                <CalendarDays className="w-4 h-4 text-primary shrink-0" />
                <span>
                  Ngày <strong className="font-mono tabular-nums">{selectedDate}</strong>
                </span>
                <span className="text-on-surface-variant" aria-hidden="true">·</span>
                <span className="text-[12px] font-mono text-on-surface-variant tabular-nums">
                  {filtered.length} sự kiện
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="text-[12px] font-semibold text-primary hover:underline whitespace-nowrap"
              >
                Hiển thị tất cả ngày
              </button>
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <div className="text-[15px] font-display font-bold text-on-surface">
                {selectedDate
                  ? `Không có sự kiện nào trong ngày ${selectedDate}`
                  : 'Không có sự kiện nào phù hợp'}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {selectedDate && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(null)}
                    className="h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
                  >
                    Xem tất cả các ngày
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`h-9 px-4 rounded-md text-[13px] font-semibold ${
                    selectedDate
                      ? 'border border-outline bg-surface text-on-surface hover:bg-surface-container'
                      : 'bg-primary text-on-primary hover:bg-secondary'
                  }`}
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-outline-variant">
              {groupedByDate.map(([dateKey, items]) => (
                <section key={dateKey}>
                  <div className="px-5 py-2.5 bg-surface-container-low/70 border-b border-outline-variant flex items-center justify-between">
                    <h2 className="font-display font-bold text-[13px] text-on-surface">
                      {getDateGroupLabel(dateKey)}
                    </h2>
                    <span className="text-[11px] font-mono text-on-surface-variant tabular-nums">
                      {items.length} sự kiện
                    </span>
                  </div>

                  <ul className="divide-y divide-outline-variant">
                    {items.map((act) => {
                      const meta = CATEGORY_META[act.category];
                      const Icon = meta.icon;
                      const linkedMedia = act.mediaId
                        ? media.find((m) => m.id === act.mediaId)
                        : undefined;
                      const liveStatus = linkedMedia?.approvalStatus || act.reviewStatus;
                      const liveNote = linkedMedia?.reviewNote || act.detail;
                      const isPendingReview = liveStatus === 'pending';
                      const href = act.href || meta.defaultHref;

                      return (
                        <li key={act.id} className="cv-auto-row">
                          <div className="group flex items-start justify-between gap-4 px-5 py-3.5 hover:bg-surface-container-low transition-colors">
                            <Link href={href} className="flex items-start gap-3.5 min-w-0 flex-1">
                              {act.thumbnail ? (
                                <div className="w-11 h-11 rounded-md overflow-hidden border border-outline-variant bg-surface-container shrink-0 mt-0.5">
                                  <FallbackImage
                                    src={act.thumbnail}
                                    alt={act.target}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              ) : (
                                <span
                                  aria-hidden="true"
                                  className={`w-9 h-9 rounded-md bg-surface-container-low border border-outline-variant/80 flex items-center justify-center shrink-0 mt-0.5 ${meta.textClass}`}
                                >
                                  <Icon className="w-4 h-4" />
                                </span>
                              )}

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-[14px] leading-snug">
                                  <span className="font-semibold text-on-surface">
                                    {act.action}
                                  </span>
                                  <span className="text-on-surface-variant" aria-hidden="true">
                                    —
                                  </span>
                                  <span className="font-semibold text-primary group-hover:underline truncate">
                                    {act.target}
                                  </span>
                                </div>
                                {liveNote && (
                                  <p className="mt-0.5 text-[12px] text-on-surface-variant line-clamp-2">
                                    {liveNote}
                                  </p>
                                )}
                                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-on-surface-variant">
                                  <span className="font-medium text-on-surface">{act.actor}</span>
                                  {act.role && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{act.role}</span>
                                    </>
                                  )}
                                  <span aria-hidden="true">·</span>
                                  <span className={`font-medium ${meta.textClass}`}>
                                    {meta.shortLabel}
                                  </span>
                                  {liveStatus && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <MediaApprovalStatusText
                                        status={liveStatus}
                                        note={liveNote}
                                        compact
                                      />
                                    </>
                                  )}
                                </div>
                              </div>
                            </Link>

                            <div className="flex items-center gap-3 shrink-0 mt-1">
                              <span className="font-mono text-[12px] text-on-surface-variant tabular-nums">
                                {getTimePart(act.timestamp)}
                              </span>
                              {isPendingReview ? (
                                <Link
                                  href="/media/review"
                                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md bg-primary text-on-primary text-[11px] font-semibold hover:bg-secondary transition-colors whitespace-nowrap"
                                >
                                  <span>Duyệt ngay</span>
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                </Link>
                              ) : (
                                <Link
                                  href={href}
                                  className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-on-surface-variant hover:text-primary transition-colors whitespace-nowrap"
                                >
                                  <span className="hidden sm:inline">Xem</span>
                                  <ArrowUpRight className="w-4 h-4" />
                                </Link>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>

        {/* Right 4 Cols: Sticky Mini Calendar */}
        <aside className="xl:col-span-4 xl:sticky xl:top-20">
          <section className="bg-surface border border-outline-variant rounded-md p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-outline-variant">
              <div className="flex items-center gap-2 min-w-0">
                <CalendarDays className="w-4 h-4 text-primary shrink-0" />
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-[15px] text-on-surface leading-tight">
                    Lịch đối chiếu
                  </h2>
                  <p className="text-[11px] font-mono text-on-surface-variant tabular-nums">
                    Tháng {String(calendarView.month).padStart(2, '0')}/{calendarView.year}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleJumpToday}
                  className="h-7 px-2 rounded border border-outline-variant bg-surface-container-low text-[11px] font-semibold text-on-surface hover:border-primary hover:text-primary transition-colors whitespace-nowrap"
                >
                  Hôm nay
                </button>
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Tháng trước"
                  className="w-7 h-7 rounded border border-outline-variant bg-surface flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Tháng sau"
                  className="w-7 h-7 rounded border border-outline-variant bg-surface flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAYS_VI.map((wd) => (
                <div
                  key={wd}
                  className="py-1 text-[11px] font-semibold text-on-surface-variant select-none"
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell) => {
                const count = dateCounts.get(cell.key) || 0;
                const isSelected = selectedDate === cell.key;
                const isToday = cell.key === latestDateKey;

                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => handleSelectCalendarDate(cell)}
                    title={
                      count > 0
                        ? `${cell.key}: ${count} sự kiện`
                        : `${cell.key}: Không có sự kiện`
                    }
                    aria-label={`${cell.key}, ${count} sự kiện`}
                    aria-pressed={isSelected}
                    className={`h-10 rounded-md flex flex-col items-center justify-center transition-colors ${
                      isSelected
                        ? 'bg-primary text-on-primary font-semibold'
                        : !cell.inCurrentMonth
                        ? 'text-on-surface-variant/35 hover:bg-surface-container-low'
                        : count > 0
                        ? 'bg-surface-container-low text-on-surface font-semibold hover:bg-primary-container/55'
                        : 'text-on-surface-variant hover:bg-surface-container-low'
                    } ${
                      isToday && !isSelected
                        ? 'ring-1 ring-inset ring-primary/65 text-primary font-semibold'
                        : ''
                    }`}
                  >
                    <span className="text-[12px] font-mono tabular-nums leading-none">
                      {cell.day}
                    </span>
                    <span
                      className={`mt-1 text-[9px] font-mono tabular-nums leading-none ${
                        count > 0
                          ? isSelected
                            ? 'text-on-primary/90'
                            : 'text-primary font-semibold'
                          : 'opacity-0'
                      }`}
                    >
                      {count > 0 ? count : '0'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Cross-Reference Summary Footer */}
            <div className="pt-3 border-t border-outline-variant space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="text-on-surface-variant">
                  {selectedDate ? (
                    <>
                      Đang chọn:{' '}
                      <span className="font-mono font-semibold text-on-surface tabular-nums">
                        {selectedDate}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="font-mono font-semibold text-on-surface tabular-nums">
                        {monthActiveStats.activeDays}
                      </span>{' '}
                      ngày có phát sinh ·{' '}
                      <span className="font-mono font-semibold text-on-surface tabular-nums">
                        {monthActiveStats.totalEvents}
                      </span>{' '}
                      sự kiện
                    </>
                  )}
                </span>
                {selectedDate && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(null)}
                    className="text-[12px] font-semibold text-primary hover:underline whitespace-nowrap"
                  >
                    Tất cả ngày
                  </button>
                )}
              </div>

              {recentActiveDates.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {recentActiveDates.map((item) => {
                    const active = selectedDate === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          const parsed = parseDateKey(item.key);
                          if (parsed) {
                            setCalendarView({ year: parsed.year, month: parsed.month });
                          }
                          setSelectedDate((curr) => (curr === item.key ? null : item.key));
                        }}
                        className={`h-7 px-2 rounded text-[11px] font-mono tabular-nums transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-primary text-on-primary font-semibold'
                            : 'bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
                        }`}
                      >
                        {item.shortLabel} ({item.count})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </aside>
      </div>

      {/* Concise Add Activity Modal */}
      <AnimatePresence>
        {noteModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setNoteModalOpen(false)}
            className="fixed inset-0 z-50 bg-sidebar/55 flex items-center justify-center p-4"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleAddNote}
              className="w-full max-w-md bg-surface rounded-lg border border-outline-variant shadow-lg overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-outline-variant bg-surface-container-low flex items-center justify-between">
                <h3 className="font-display font-bold text-[16px] text-on-surface">
                  Ghi nhận sự kiện mới
                </h3>
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(false)}
                  aria-label="Đóng"
                  className="p-1 rounded hover:bg-surface-container"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3.5">
                <label className="block">
                  <span className="text-[12px] font-semibold text-on-surface-variant">
                    Loại sự kiện
                  </span>
                  <select
                    value={noteAction}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNoteAction(val);
                      const preset = QUICK_EVENT_PRESETS.find((p) => p.label === val);
                      if (preset) setNoteCategory(preset.category);
                    }}
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px]"
                  >
                    {QUICK_EVENT_PRESETS.map((p) => (
                      <option key={p.label} value={p.label}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[12px] font-semibold text-on-surface-variant">
                    Đối tượng (Sản phẩm / Dự án / Tệp) *
                  </span>
                  <input
                    required
                    value={noteTarget}
                    onChange={(e) => setNoteTarget(e.target.value)}
                    placeholder="VD: Đèn thả mây tre hoặc Villa Thảo Điền Q2"
                    className="mt-1 w-full h-9 px-3 rounded-md border border-outline bg-surface text-[13px]"
                  />
                </label>
              </div>
              <div className="px-5 py-3 border-t border-outline-variant bg-surface-container-low flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(false)}
                  className="h-9 px-3.5 rounded-md border border-outline bg-surface text-[13px] font-medium"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 rounded-md bg-primary text-on-primary text-[13px] font-semibold hover:bg-secondary"
                >
                  Ghi nhận
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
