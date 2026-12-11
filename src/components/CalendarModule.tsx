import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Calendar as CalendarIcon, ChevronLeft, ChevronRight, Clock, MapPin, Plus, Search, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ClassItem, EventCategoryItem, EventItem, TeacherItem } from '../types';
import { apiRequest } from '../utils/api';
import {
  compactErrors,
  hasFieldErrors,
  validateDateRange,
  validateRequired,
  validateTimeRangeSameDay,
  type FieldErrors,
} from '../utils/formValidation';

type CalendarViewMode = 'month' | 'week' | 'day' | 'agenda';

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CalendarModule: React.FC = () => {
  const { lang, tr, user } = useApp();
  const isStaffOrAdmin = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [cursorDate, setCursorDate] = useState(() => new Date('2026-12-05T00:00:00Z'));
  const [selectedDate, setSelectedDate] = useState('2026-12-12');

  const [events, setEvents] = useState<EventItem[]>([]);
  const [categories, setCategories] = useState<EventCategoryItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [teachers, setTeachers] = useState<TeacherItem[]>([]);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [activeEvent, setActiveEvent] = useState<EventItem | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formState, setFormState] = useState({
    title: '',
    title_km: '',
    description: '',
    description_km: '',
    category_id: '1',
    start_date: '2026-12-15',
    end_date: '2026-12-15',
    start_time: '09:00',
    end_time: '11:00',
    location: 'Anjali House Main Courtyard, Siem Reap',
    responsible_teacher_id: '',
    assigned_class_id: '',
    status: 'SCHEDULED',
    reminder_minutes: '60',
  });
  const [formErrors, setFormErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);

  const clearFormError = (key: string) => {
    setFormErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const loadData = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (categoryFilter) qs.set('categoryId', categoryFilter);

      const [evRes, catRes, clRes] = await Promise.all([
        apiRequest<{ items: EventItem[] }>(`/events?${qs.toString()}`),
        apiRequest<{ items: EventCategoryItem[] }>('/event-categories'),
        apiRequest<{ items: ClassItem[] }>('/classes'),
      ]);
      setEvents(evRes.items);
      setCategories(catRes.items);
      setClasses(clRes.items);
      if (isStaffOrAdmin) {
        const tRes = await apiRequest<{ items: TeacherItem[] }>('/teachers');
        setTeachers(tRes.items);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load calendar');
    }
  }, [search, categoryFilter, isStaffOrAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const year = cursorDate.getUTCFullYear();
  const month = cursorDate.getUTCMonth();

  const shiftCursor = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (viewMode === 'month' || viewMode === 'agenda') {
      next.setUTCMonth(next.getUTCMonth() + dir);
    } else if (viewMode === 'week') {
      next.setUTCDate(next.getUTCDate() + dir * 7);
    } else {
      next.setUTCDate(next.getUTCDate() + dir);
      setSelectedDate(next.toISOString().slice(0, 10));
    }
    setCursorDate(next);
  };

  const goToday = () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    setCursorDate(new Date(`${todayIso}T00:00:00Z`));
    setSelectedDate(todayIso);
  };

  const openNewEventModal = (dateStr?: string) => {
    setEditingId(null);
    setFormErrors({});
    const d = dateStr || selectedDate;
    setFormState({
      title: '',
      title_km: '',
      description: '',
      description_km: '',
      category_id: categories[0]?.id ? String(categories[0].id) : '1',
      start_date: d,
      end_date: d,
      start_time: '09:00',
      end_time: '11:00',
      location: 'Anjali House Campus, Siem Reap',
      responsible_teacher_id: '',
      assigned_class_id: '',
      status: 'SCHEDULED',
      reminder_minutes: '60',
    });
    setShowCreateModal(true);
  };

  const openEditEventModal = (ev: EventItem) => {
    setEditingId(ev.id);
    setFormErrors({});
    setFormState({
      title: ev.title,
      title_km: ev.title_km,
      description: ev.description,
      description_km: ev.description_km,
      category_id: String(ev.category_id),
      start_date: ev.start_date,
      end_date: ev.end_date,
      start_time: ev.start_time,
      end_time: ev.end_time,
      location: ev.location,
      responsible_teacher_id: ev.responsible_teacher_id ? String(ev.responsible_teacher_id) : '',
      assigned_class_id: ev.assigned_class_id ? String(ev.assigned_class_id) : '',
      status: ev.status,
      reminder_minutes: '60',
    });
    setActiveEvent(null);
    setShowCreateModal(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const errs = compactErrors({
      title: validateRequired(formState.title, lang, 'Event Title', 'ចំណងជើងព្រឹត្តិការណ៍'),
      location: validateRequired(formState.location, lang, 'Location', 'ទីតាំង'),
      end_date: validateDateRange(formState.start_date, formState.end_date, lang),
      end_time: validateTimeRangeSameDay(
        formState.start_date,
        formState.end_date,
        formState.start_time,
        formState.end_time,
        lang
      ),
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSaving(true);
    try {
      const payload = {
        ...formState,
        category_id: Number(formState.category_id),
        responsible_teacher_id: formState.responsible_teacher_id ? Number(formState.responsible_teacher_id) : null,
        assigned_class_id: formState.assigned_class_id ? Number(formState.assigned_class_id) : null,
        reminder_minutes: Number(formState.reminder_minutes),
      };
      if (editingId) {
        await apiRequest(`/events/${editingId}`, { method: 'PUT', body: JSON.stringify(payload) });
        setNotice(lang === 'km' ? 'បានកែប្រែព្រឹត្តិការណ៍ និងជូនដំណឹងរួចរាល់។' : 'Event updated and participants notified.');
      } else {
        await apiRequest('/events', { method: 'POST', body: JSON.stringify(payload) });
        setNotice(lang === 'km' ? 'បានបង្កើតព្រឹត្តិការណ៍ និងកំណត់ការរំលឹករួចរាល់។' : 'Event created and reminder scheduled.');
      }
      setShowCreateModal(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save event');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async (id: number) => {
    try {
      await apiRequest(`/events/${id}`, { method: 'DELETE' });
      setActiveEvent(null);
      setNotice('Event removed.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete event');
    }
  };

  const handleSetReminder = async (eventId: number, minutesBefore: number) => {
    try {
      const res = await apiRequest<{ remind_at: string }>(`/events/${eventId}/reminders`, {
        method: 'POST',
        body: JSON.stringify({ minutes_before: minutesBefore }),
      });
      setNotice(`Reminder set for ${res.remind_at} UTC.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to set reminder');
    }
  };

  const handleRunDueReminders = async () => {
    try {
      const res = await apiRequest<{ dispatched: number }>('/notifications/process-reminders', { method: 'POST' });
      setNotice(`Checked due reminders: ${res.dispatched} notification(s) dispatched.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reminder check failed');
    }
  };

  // Build month grid cells
  const firstDayOfMonth = new Date(Date.UTC(year, month, 1));
  const startDow = firstDayOfMonth.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const monthCells: Array<{ iso: string; day: number; inMonth: boolean }> = [];
  for (let i = 0; i < startDow; i++) {
    const prevDate = new Date(Date.UTC(year, month, -startDow + i + 1));
    monthCells.push({ iso: prevDate.toISOString().slice(0, 10), day: prevDate.getUTCDate(), inMonth: false });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(Date.UTC(year, month, d));
    monthCells.push({ iso: dt.toISOString().slice(0, 10), day: d, inMonth: true });
  }
  while (monthCells.length % 7 !== 0) {
    const nextIdx = monthCells.length - (startDow + daysInMonth) + 1;
    const nextDate = new Date(Date.UTC(year, month + 1, nextIdx));
    monthCells.push({ iso: nextDate.toISOString().slice(0, 10), day: nextDate.getUTCDate(), inMonth: false });
  }

  // Build week cells around cursorDate
  const weekStart = new Date(cursorDate);
  weekStart.setUTCDate(weekStart.getUTCDate() - weekStart.getUTCDay());
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart);
    d.setUTCDate(d.getUTCDate() + i);
    return { iso: d.toISOString().slice(0, 10), day: d.getUTCDate(), dow: DAYS_SHORT[i] };
  });

  const eventsOnDate = (iso: string) =>
    events.filter((ev) => ev.start_date <= iso && ev.end_date >= iso);

  const selectedDayEvents = eventsOnDate(selectedDate);
  const monthLabel = cursorDate.toLocaleDateString(lang === 'km' ? 'km-KH' : 'en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_calendar')}</h2>
          <p className="text-xs text-[#64716B] dark:text-[#89958E] tabular-nums mt-0.5">
            {events.length} {tr('nav_events')} · {categories.length} {tr('category')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10">
            {(['month', 'week', 'day', 'agenda'] as const).map((vm) => (
              <button
                key={vm}
                type="button"
                onClick={() => setViewMode(vm)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                  viewMode === vm
                    ? 'bg-[#087A50] text-white'
                    : 'text-[#64716B] dark:text-[#89958E]'
                }`}
              >
                {vm === 'month'
                  ? tr('monthView')
                  : vm === 'week'
                  ? tr('weekView')
                  : vm === 'day'
                  ? tr('dayView')
                  : tr('agendaView')}
              </button>
            ))}
          </div>

          {isStaffOrAdmin && (
            <>
              <button
                type="button"
                onClick={handleRunDueReminders}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Bell className="w-3.5 h-3.5 text-amber-600" />
                {tr('runReminders')}
              </button>
              <button
                type="button"
                onClick={() => openNewEventModal()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1765D8] hover:bg-blue-700 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                {tr('addEvent')}
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Search & Category Filter */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-white dark:bg-[#16221B] p-4 rounded-[20px] border border-[#202938]/8 dark:border-white/10">
        <div className="sm:col-span-5 relative">
          <Search className="w-4 h-4 text-[#89958E] absolute left-3.5 top-3" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr('search')}
            className="w-full pl-10 pr-3 py-2.5 rounded-full border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
          />
        </div>
        <div className="sm:col-span-4">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-full border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
          >
            <option value="">{tr('all')} {tr('category')}</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {lang === 'km' ? cat.name_km : cat.name}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => shiftCursor(-1)}
            aria-label="Previous period"
            className="p-2 rounded-full border border-[#202938]/12 dark:border-white/12 hover:bg-[#F7F9FC] dark:hover:bg-white/5"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="px-3.5 py-1.5 rounded-full border border-[#202938]/12 dark:border-white/12 text-xs font-semibold hover:bg-[#F7F9FC] dark:hover:bg-white/5"
          >
            {tr('today')}
          </button>
          <button
            type="button"
            onClick={() => shiftCursor(1)}
            aria-label="Next period"
            className="p-2 rounded-full border border-[#202938]/12 dark:border-white/12 hover:bg-[#F7F9FC] dark:hover:bg-white/5"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Split: Calendar Grid + Selected Date Side Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-[#202938] dark:text-white">{monthLabel}</h3>
            <span className="text-xs text-[#64716B] dark:text-[#89958E] tabular-nums">{selectedDate}</span>
          </div>

          {viewMode === 'month' && (
            <div>
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500 pb-2">
                {DAYS_SHORT.map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {monthCells.map((cell) => {
                  const dayEvents = eventsOnDate(cell.iso);
                  const isSelected = cell.iso === selectedDate;
                  const isToday = cell.iso === '2026-12-05';
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      onClick={() => setSelectedDate(cell.iso)}
                      className={`min-h-[82px] p-1.5 rounded-lg border text-left flex flex-col justify-between transition-colors ${
                        isSelected
                          ? 'border-[#1765D8] bg-[#EAF2FF] dark:bg-blue-950/40'
                          : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      } ${!cell.inMonth ? 'opacity-45' : ''}`}
                    >
                      <span
                        className={`text-xs font-semibold tabular-nums ${
                          isToday ? 'text-[#087A50] dark:text-emerald-400 underline' : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cell.day}
                      </span>
                      <div className="space-y-1 w-full">
                        {dayEvents.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            className="text-[10px] leading-tight truncate px-1 py-0.5 rounded text-white font-medium"
                            style={{ backgroundColor: ev.category_color }}
                          >
                            {lang === 'km' && ev.title_km ? ev.title_km : ev.title}
                          </div>
                        ))}
                        {dayEvents.length > 2 && (
                          <div className="text-[10px] text-slate-500 font-medium">+{dayEvents.length - 2} more</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === 'week' && (
            <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
              {weekDays.map((wd) => {
                const dayEvents = eventsOnDate(wd.iso);
                return (
                  <button
                    key={wd.iso}
                    type="button"
                    onClick={() => setSelectedDate(wd.iso)}
                    className={`p-3 rounded-xl border text-left min-h-[180px] flex flex-col gap-2 ${
                      wd.iso === selectedDate
                        ? 'border-[#1765D8] bg-[#EAF2FF]/60 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-500">
                      {wd.dow} · <span className="text-slate-900 dark:text-white tabular-nums">{wd.day}</span>
                    </div>
                    <div className="space-y-1.5">
                      {dayEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="p-1.5 rounded text-[11px] text-white font-medium"
                          style={{ backgroundColor: ev.category_color }}
                        >
                          <div className="truncate">{lang === 'km' ? ev.title_km : ev.title}</div>
                          <div className="opacity-85 tabular-nums">{ev.start_time}</div>
                        </div>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {viewMode === 'day' && (
            <div className="space-y-3">
              {selectedDayEvents.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">{tr('noRecords')}</p>
              ) : (
                selectedDayEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setActiveEvent(ev)}
                    className="w-full text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-start justify-between gap-4"
                  >
                    <div>
                      <div className="text-xs font-semibold" style={{ color: ev.category_color }}>
                        {lang === 'km' ? ev.category_name_km : ev.category_name}
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                        {lang === 'km' ? ev.title_km : ev.title}
                      </h4>
                      <div className="text-xs text-slate-500 mt-1">{ev.location}</div>
                    </div>
                    <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
                      {ev.start_time} – {ev.end_time}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}

          {viewMode === 'agenda' && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {events.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setActiveEvent(ev)}
                  className="w-full text-left py-3.5 px-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold" style={{ color: ev.category_color }}>
                        {lang === 'km' ? ev.category_name_km : ev.category_name}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-500">{ev.location}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                      {lang === 'km' ? ev.title_km : ev.title}
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-xs tabular-nums text-slate-600 dark:text-slate-300">
                    <div className="font-semibold">{ev.start_date}</div>
                    <div>{ev.start_time}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Panel: Selected Date & Category Legend */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-[#202938] dark:text-white flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-[#087A50]" />
                <span className="tabular-nums">{selectedDate}</span>
              </h3>
              {isStaffOrAdmin && (
                <button
                  type="button"
                  onClick={() => openNewEventModal(selectedDate)}
                  className="text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] hover:underline"
                >
                  + {tr('addEvent')}
                </button>
              )}
            </div>
            {selectedDayEvents.length === 0 ? (
              <p className="text-xs text-[#64716B] dark:text-[#89958E] py-4">{tr('noRecords')}</p>
            ) : (
              <div className="space-y-3">
                {selectedDayEvents.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setActiveEvent(ev)}
                    className="w-full text-left p-3 rounded-xl border border-[#202938]/10 dark:border-white/10 hover:border-[#087A50]/50 transition-colors"
                  >
                    <div className="text-[11px] font-semibold" style={{ color: ev.category_color }}>
                      {lang === 'km' ? ev.category_name_km : ev.category_name}
                    </div>
                    <div className="text-sm font-semibold text-[#202938] dark:text-white mt-0.5">
                      {lang === 'km' ? ev.title_km : ev.title}
                    </div>
                    <div className="text-xs text-[#64716B] dark:text-[#89958E] mt-1.5 space-y-1 tabular-nums">
                      <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{ev.start_time}–{ev.end_time}</span>
                      </div>
                      <div className="flex items-start gap-1.5 min-w-0">
                        <MapPin className="w-3 h-3 shrink-0 mt-0.5" />
                        <span className="leading-snug">{ev.location}</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-5">
            <h3 className="text-sm font-bold text-[#202938] dark:text-white mb-3">{tr('category')}</h3>
            <div className="grid grid-cols-2 gap-2">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(categoryFilter === String(cat.id) ? '' : String(cat.id))}
                  className={`flex items-center gap-2 text-left text-xs p-1.5 rounded-lg transition-colors ${
                    categoryFilter === String(cat.id) ? 'bg-slate-100 dark:bg-slate-800 font-semibold' : ''
                  }`}
                >
                  <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: cat.color }} />
                  <span className="truncate">{lang === 'km' ? cat.name_km : cat.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Event Details Modal */}
      {activeEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xl">
            {activeEvent.cover_image_url && (
              <img
                src={activeEvent.cover_image_url}
                alt={activeEvent.title}
                referrerPolicy="no-referrer"
                className="w-full h-44 object-cover"
              />
            )}
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold" style={{ color: activeEvent.category_color }}>
                    {lang === 'km' ? activeEvent.category_name_km : activeEvent.category_name} · {activeEvent.status}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-1">
                    {lang === 'km' ? activeEvent.title_km : activeEvent.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveEvent(null)}
                  aria-label="Close event details"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {lang === 'km' ? activeEvent.description_km : activeEvent.description}
              </p>

              <div className="text-xs space-y-1.5 text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-xl tabular-nums">
                <div><strong>{tr('date')}:</strong> {activeEvent.start_date} → {activeEvent.end_date}</div>
                <div><strong>{tr('time')}:</strong> {activeEvent.start_time} – {activeEvent.end_time}</div>
                <div><strong>{tr('locationLabel')}:</strong> {activeEvent.location}</div>
                {activeEvent.teacher_name && <div><strong>{tr('teacherLabel')}:</strong> {activeEvent.teacher_name}</div>}
                {activeEvent.class_name && <div><strong>{tr('classLabel')}:</strong> {activeEvent.class_name}</div>}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {isStaffOrAdmin ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSetReminder(activeEvent.id, 60)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                    >
                      <Bell className="w-3.5 h-3.5 text-amber-600" />
                      Remind 1h
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetReminder(activeEvent.id, 1440)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium"
                    >
                      1d before
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-500">
                    {lang === 'km' ? 'សម្រាប់តែមើលប៉ុណ្ណោះ' : 'View-Only Mode'}
                  </span>
                )}

                {isStaffOrAdmin && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditEventModal(activeEvent)}
                      className="px-3 py-1.5 rounded-lg bg-[#1765D8] text-white text-xs font-semibold"
                    >
                      {tr('edit')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteEvent(activeEvent.id)}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
                      aria-label="Delete event"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Event Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-lg font-bold">{editingId ? tr('edit') : tr('addEvent')}</h3>
              <button type="button" onClick={() => setShowCreateModal(false)} className="p-1.5 text-slate-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form noValidate onSubmit={handleSaveEvent} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">{tr('eventTitle')} *</label>
                  <input
                    type="text"
                    value={formState.title}
                    onChange={(e) => {
                      setFormState({ ...formState, title: e.target.value });
                      clearFormError('title');
                    }}
                    aria-invalid={Boolean(formErrors.title)}
                    className={`w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-800 text-sm ${
                      formErrors.title ? 'border-red-500 dark:border-red-400' : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {formErrors.title && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.title}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">{tr('eventTitleKm')}</label>
                  <input
                    type="text"
                    value={formState.title_km}
                    onChange={(e) => setFormState({ ...formState, title_km: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">{tr('category')}</label>
                  <select
                    value={formState.category_id}
                    onChange={(e) => setFormState({ ...formState, category_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {lang === 'km' ? cat.name_km : cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">{tr('locationLabel')} *</label>
                  <input
                    type="text"
                    value={formState.location}
                    onChange={(e) => {
                      setFormState({ ...formState, location: e.target.value });
                      clearFormError('location');
                    }}
                    aria-invalid={Boolean(formErrors.location)}
                    className={`w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-800 text-sm ${
                      formErrors.location ? 'border-red-500 dark:border-red-400' : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {formErrors.location && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.location}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">{tr('startDate')} *</label>
                  <input
                    type="date"
                    value={formState.start_date}
                    onChange={(e) => {
                      setFormState({ ...formState, start_date: e.target.value });
                      clearFormError('end_date');
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">{tr('endDate')} *</label>
                  <input
                    type="date"
                    value={formState.end_date}
                    onChange={(e) => {
                      setFormState({ ...formState, end_date: e.target.value });
                      clearFormError('end_date');
                    }}
                    aria-invalid={Boolean(formErrors.end_date)}
                    className={`w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-800 text-sm ${
                      formErrors.end_date ? 'border-red-500 dark:border-red-400' : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {formErrors.end_date && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.end_date}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">{tr('startTime')} *</label>
                  <input
                    type="time"
                    value={formState.start_time}
                    onChange={(e) => {
                      setFormState({ ...formState, start_time: e.target.value });
                      clearFormError('end_time');
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">{tr('endTime')} *</label>
                  <input
                    type="time"
                    value={formState.end_time}
                    onChange={(e) => {
                      setFormState({ ...formState, end_time: e.target.value });
                      clearFormError('end_time');
                    }}
                    aria-invalid={Boolean(formErrors.end_time)}
                    className={`w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-800 text-sm ${
                      formErrors.end_time ? 'border-red-500 dark:border-red-400' : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                  {formErrors.end_time && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.end_time}</p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">{tr('teacherLabel')}</label>
                  <select
                    value={formState.responsible_teacher_id}
                    onChange={(e) => setFormState({ ...formState, responsible_teacher_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    <option value="">All Staff</option>
                    {teachers.map((tc) => (
                      <option key={tc.id} value={tc.id}>{tc.full_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">{tr('classLabel')}</label>
                  <select
                    value={formState.assigned_class_id}
                    onChange={(e) => setFormState({ ...formState, assigned_class_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                  >
                    <option value="">All Classes</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Description</label>
                <textarea
                  rows={2}
                  value={formState.description}
                  onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="min-h-[40px] px-4 py-2 rounded-full border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  {tr('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[40px] px-5 py-2 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold disabled:opacity-60"
                >
                  {saving ? tr('loading') : tr('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
