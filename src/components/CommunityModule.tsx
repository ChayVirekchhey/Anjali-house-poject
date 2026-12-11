import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  Award,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  CheckSquare,
  Database,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Send,
  Settings,
  Smartphone,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ANJALI_LOGO_PATH } from '../i18n/translations';
import type { ContactMessageItem, EventItem, GalleryItem, NewsItem, QuestionItem } from '../types';
import { apiRequest, readFileAsDataUrl } from '../utils/api';
import { getUserInitials } from '../utils/dashboardHelpers';
import {
  compactErrors,
  hasFieldErrors,
  validateEmail,
  validateRequired,
  type FieldErrors,
} from '../utils/formValidation';
import { EmptyState, StatusBadge } from './ui/MobilePrimitives';
import {
  publishAnnouncementToFirestore,
  subscribePublishedAnnouncements,
  type FirestoreAnnouncement,
} from '../services/firestoreSync';

interface CommunityModuleProps {
  tab: 'news' | 'events' | 'gallery' | 'qa' | 'contact' | 'about';
}

export const CommunityModule: React.FC<CommunityModuleProps> = ({ tab }) => {
  const { lang, tr, user, firebaseUser, firebaseAuthReady } = useApp();
  const isStaffOrAdmin = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [news, setNews] = useState<NewsItem[]>([]);
  const [cloudNews, setCloudNews] = useState<FirestoreAnnouncement[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [contacts, setContacts] = useState<ContactMessageItem[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // News form & read tracking
  const [newsForm, setNewsForm] = useState({ title: '', title_km: '', summary: '', summary_km: '', category: 'Campus Update', image_url: '' });
  const [newsCatFilter, setNewsCatFilter] = useState('');
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null);
  const [readNewsIds, setReadNewsIds] = useState<number[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const parsed = JSON.parse(window.localStorage.getItem('anjali_read_news') || '[]');
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'number') : [];
    } catch {
      return [];
    }
  });
  // Gallery form & lightbox
  const [galleryCat, setGalleryCat] = useState('');
  const [galleryForm, setGalleryForm] = useState({ title: '', title_km: '', category: 'Campus', caption: '', image_url: '' });
  const [lightboxItem, setLightboxItem] = useState<GalleryItem | null>(null);
  // Q&A form
  const [qaFilter, setQaFilter] = useState<'all' | 'mine'>('all');
  const [qaForm, setQaForm] = useState({ subject: '', question_text: '', is_private: false });
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  // Contact form
  const [contactForm, setContactForm] = useState({
    sender_name: user?.full_name || '',
    sender_email: user?.email || '',
    sender_phone: user?.phone || '',
    subject: '',
    message: '',
  });
  // Event filter
  const [eventScope, setEventScope] = useState<'all' | 'upcoming' | 'past'>('all');
  const [formErrors, setFormErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const clearFieldError = (key: string) => {
    setFormErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  useEffect(() => {
    setFormErrors({});
  }, [tab]);

  const markNoticeRead = (id: number) => {
    setReadNewsIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('anjali_read_news', JSON.stringify(next));
      }
      return next;
    });
  };

  const loadTab = useCallback(async () => {
    setError('');
    try {
      if (tab === 'news') {
        const res = await apiRequest<{ items: NewsItem[] }>('/news');
        setNews(res.items);
      } else if (tab === 'events') {
        const res = await apiRequest<{ items: EventItem[] }>('/events');
        setEvents(res.items);
      } else if (tab === 'gallery') {
        const res = await apiRequest<{ items: GalleryItem[] }>('/gallery');
        setGallery(res.items);
      } else if (tab === 'qa') {
        const res = await apiRequest<{ items: QuestionItem[] }>(`/questions${qaFilter === 'mine' ? '?mine=1' : ''}`);
        setQuestions(res.items);
      } else if (tab === 'contact' || tab === 'about') {
        const sRes = await apiRequest<{ settings: Record<string, string> }>('/settings');
        setSettings(sRes.settings);
        if (tab === 'contact' && isStaffOrAdmin) {
          const cRes = await apiRequest<{ items: ContactMessageItem[] }>('/contact');
          setContacts(cRes.items);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    }
  }, [tab, qaFilter, isStaffOrAdmin]);

  useEffect(() => {
    loadTab();
  }, [loadTab]);

  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (tab !== 'news' || !firebaseAuthReady || !uid) {
      return;
    }
    const unsubscribe = subscribePublishedAnnouncements(
      (items) => setCloudNews(items),
      (err) => setError(err instanceof Error ? err.message : 'Failed to sync announcements')
    );
    return unsubscribe;
  }, [tab, firebaseAuthReady, firebaseUser?.uid]);

  const handleCreateNews = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const errs = compactErrors({
      news_title: validateRequired(newsForm.title, lang, 'Headline', 'ចំណងជើង'),
      news_summary: validateRequired(newsForm.summary, lang, 'Summary', 'សេចក្តីសង្ខេប'),
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      await apiRequest('/news', { method: 'POST', body: JSON.stringify(newsForm) });
      if (firebaseUser) {
        await publishAnnouncementToFirestore({
          title: newsForm.title,
          titleKm: newsForm.title_km || newsForm.title,
          body: newsForm.summary,
          bodyKm: newsForm.summary_km || newsForm.summary,
          category: newsForm.category,
          authorName: user?.full_name || firebaseUser.displayName || 'Staff',
        }).catch(() => undefined);
      }
      setNewsForm({ title: '', title_km: '', summary: '', summary_km: '', category: 'Campus Update', image_url: '' });
      setNotice('News article published.');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish news');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    setGalleryForm((prev) => ({ ...prev, image_url: dataUrl }));
  };

  const handleAddGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const errs = compactErrors({
      gallery_title: validateRequired(galleryForm.title, lang, 'Photo Title', 'ចំណងជើងរូបភាព'),
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      await apiRequest('/gallery', { method: 'POST', body: JSON.stringify(galleryForm) });
      setGalleryForm({ title: '', title_km: '', category: 'Campus', caption: '', image_url: '' });
      setNotice('Photo added to gallery.');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add photo');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const errs = compactErrors({
      qa_subject: validateRequired(qaForm.subject, lang, 'Subject', 'ប្រធានបទ'),
      qa_question: validateRequired(qaForm.question_text, lang, 'Message', 'សារ'),
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      await apiRequest('/questions', { method: 'POST', body: JSON.stringify(qaForm) });
      setQaForm({ subject: '', question_text: '', is_private: false });
      setNotice('Question submitted.');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit question');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplyQuestion = async (id: number) => {
    const reply = replyDrafts[id]?.trim();
    if (!reply) return;
    try {
      await apiRequest(`/questions/${id}/reply`, { method: 'POST', body: JSON.stringify({ admin_reply: reply }) });
      setNotice('Reply posted.');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post reply');
    }
  };

  const handleSendContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const errs = compactErrors({
      contact_name: validateRequired(contactForm.sender_name, lang, 'Full Name', 'ឈ្មោះពេញ'),
      contact_email: validateEmail(contactForm.sender_email, lang),
      contact_subject: validateRequired(contactForm.subject, lang, 'Subject', 'ប្រធានបទ'),
      contact_message: validateRequired(contactForm.message, lang, 'Message', 'សារ'),
    });
    setFormErrors(errs);
    if (hasFieldErrors(errs)) return;

    setSubmitting(true);
    try {
      await apiRequest('/contact', { method: 'POST', body: JSON.stringify(contactForm) });
      setContactForm({ ...contactForm, subject: '', message: '' });
      setNotice('Your message has been received by Anjali House.');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message');
    } finally {
      setSubmitting(false);
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const filteredEvents = events.filter((ev) => {
    if (eventScope === 'upcoming') return ev.end_date >= todayIso;
    if (eventScope === 'past') return ev.end_date < todayIso;
    return true;
  });

  const filteredGallery = gallery.filter((g) => !galleryCat || g.category === galleryCat);

  return (
    <div className="space-y-5">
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

      {/* NEWS / NOTICES */}
      {tab === 'news' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_news')}</h2>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {['', ...Array.from(new Set(news.map((item) => item.category).filter(Boolean)))].map((cat) => (
                <button
                  key={cat || 'ALL'}
                  type="button"
                  onClick={() => setNewsCatFilter(cat)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-full whitespace-nowrap shrink-0 border transition-colors ${
                    newsCatFilter === cat
                      ? 'bg-[#087A50] text-white border-[#087A50]'
                      : 'bg-white dark:bg-[#16221B] border-[#202938]/10 dark:border-white/10 text-[#64716B] dark:text-[#89958E] hover:text-[#202938] dark:hover:text-white'
                  }`}
                >
                  {cat || tr('all')}
                </button>
              ))}
            </div>
          </div>

          {isStaffOrAdmin && (
            <form
              noValidate
              onSubmit={handleCreateNews}
              className="p-4 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                <div>
                  <input
                    type="text"
                    placeholder="Headline (EN) *"
                    value={newsForm.title}
                    onChange={(e) => {
                      setNewsForm({ ...newsForm, title: e.target.value });
                      clearFieldError('news_title');
                    }}
                    aria-invalid={Boolean(formErrors.news_title)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.news_title ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {formErrors.news_title && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.news_title}</p>
                  )}
                </div>
                <input
                  type="text"
                  placeholder="Headline (KM)"
                  value={newsForm.title_km}
                  onChange={(e) => setNewsForm({ ...newsForm, title_km: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
                />
                <input
                  type="text"
                  placeholder="Category"
                  value={newsForm.category}
                  onChange={(e) => setNewsForm({ ...newsForm, category: e.target.value })}
                  className="px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-3 items-start">
                <div className="flex-1 w-full">
                  <input
                    type="text"
                    placeholder="Summary (EN) *"
                    value={newsForm.summary}
                    onChange={(e) => {
                      setNewsForm({ ...newsForm, summary: e.target.value });
                      clearFieldError('news_summary');
                    }}
                    aria-invalid={Boolean(formErrors.news_summary)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.news_summary ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {formErrors.news_summary && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.news_summary}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold disabled:opacity-60"
                >
                  <Plus className="w-4 h-4" /> {submitting ? tr('loading') : 'Publish'}
                </button>
              </div>
            </form>
          )}

          {news.filter((n) => !newsCatFilter || n.category === newsCatFilter).length === 0 ? (
            <EmptyState message={tr('noRecords')} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {news
                .filter((n) => !newsCatFilter || n.category === newsCatFilter)
                .map((n) => {
                  const isRead = readNewsIds.includes(n.id);
                  const isImportant = /urgent|important|health|safety|exam/i.test(n.category || '');
                  return (
                    <article
                      key={n.id}
                      className={`rounded-[20px] bg-white dark:bg-[#16221B] border overflow-hidden flex flex-col transition-colors ${
                        isRead
                          ? 'border-[#202938]/8 dark:border-white/10'
                          : 'border-[#087A50]/35 dark:border-[#CFFF35]/35 shadow-sm'
                      }`}
                    >
                      {n.image_url && (
                        <img
                          src={n.image_url}
                          alt={n.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-40 object-cover"
                        />
                      )}
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                isImportant
                                  ? 'bg-[#EAF2FF] dark:bg-[#1765D8]/25 text-[#1765D8] dark:text-blue-300'
                                  : 'bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-emerald-300'
                              }`}
                            >
                              {n.category}
                            </span>
                            {!isRead && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#CFFF35] text-[#202938] text-[10px] font-bold">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#075638]" />
                                {tr('unreadLabel')}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#64716B] dark:text-[#89958E] tabular-nums mt-2">
                            {n.published_at}
                          </div>
                          <h3 className="text-sm font-bold text-[#202938] dark:text-white mt-1 leading-snug">
                            {lang === 'km' && n.title_km ? n.title_km : n.title}
                          </h3>
                          <p className="text-xs text-[#64716B] dark:text-[#89958E] mt-1.5 leading-relaxed line-clamp-3">
                            {lang === 'km' && n.summary_km ? n.summary_km : n.summary || n.content}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-[#202938]/6 dark:border-white/8 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              markNoticeRead(n.id);
                              setSelectedNews(n);
                            }}
                            className="min-h-[36px] text-xs font-semibold text-[#087A50] dark:text-[#CFFF35] hover:underline"
                          >
                            {tr('readMore')}
                          </button>

                          <div className="flex items-center gap-3">
                            {!isRead && (
                              <button
                                type="button"
                                onClick={() => markNoticeRead(n.id)}
                                className="text-[11px] font-semibold text-[#64716B] dark:text-[#89958E] hover:text-[#202938] dark:hover:text-white"
                              >
                                {tr('markAsRead')}
                              </button>
                            )}
                            {isStaffOrAdmin && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiRequest(`/news/${n.id}`, { method: 'DELETE' });
                                  await loadTab();
                                }}
                                aria-label={`Delete news ${n.title}`}
                                className="text-xs text-red-600 hover:underline inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> {tr('delete')}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
            </div>
          )}

          {selectedNews && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
              role="dialog"
              aria-modal="true"
              aria-label={selectedNews.title}
            >
              <div className="w-full max-w-lg rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/15 overflow-hidden shadow-2xl">
                {selectedNews.image_url && (
                  <img
                    src={selectedNews.image_url}
                    alt={selectedNews.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-48 object-cover"
                  />
                )}
                <div className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#E8F5EE] dark:bg-[#087A50]/25 text-[#087A50] dark:text-emerald-300 text-[11px] font-semibold">
                      {selectedNews.category}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedNews(null)}
                      aria-label={tr('close')}
                      className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-full hover:bg-[#F7F9FC] dark:hover:bg-white/10"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <h3 className="text-base font-bold text-[#202938] dark:text-white">
                    {lang === 'km' && selectedNews.title_km ? selectedNews.title_km : selectedNews.title}
                  </h3>
                  <div className="text-[11px] text-[#64716B] dark:text-[#89958E] tabular-nums">
                    {selectedNews.published_at}
                  </div>
                  <p className="text-xs text-[#202938]/90 dark:text-white/85 leading-relaxed whitespace-pre-line">
                    {lang === 'km' && selectedNews.content_km
                      ? selectedNews.content_km
                      : selectedNews.content || selectedNews.summary}
                  </p>
                </div>
              </div>
            </div>
          )}

          {cloudNews.length > 0 && (
            <div className="space-y-3 pt-2">
              <h3 className="text-sm font-bold text-[#087A50] dark:text-[#CFFF35]">
                {tr('cloudAnnouncementsTitle')}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {cloudNews.map((cn) => (
                  <article
                    key={cn.id}
                    className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 p-4 space-y-1.5"
                  >
                    <div className="text-[11px] text-[#64716B] dark:text-[#89958E]">
                      {cn.category} · {cn.authorName}
                    </div>
                    <h4 className="text-sm font-bold text-[#202938] dark:text-white">
                      {lang === 'km' && cn.titleKm ? cn.titleKm : cn.title}
                    </h4>
                    <p className="text-xs text-[#64716B] dark:text-[#89958E] leading-relaxed">
                      {lang === 'km' && cn.bodyKm ? cn.bodyKm : cn.body}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* EVENTS */}
      {tab === 'events' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_events')}</h2>
            <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 rounded-full">
              {(['all', 'upcoming', 'past'] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setEventScope(sc)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                    eventScope === sc
                      ? 'bg-[#087A50] text-white'
                      : 'text-[#64716B] dark:text-[#89958E]'
                  }`}
                >
                  {sc === 'all' ? tr('all') : sc === 'upcoming' ? 'Upcoming' : 'Past'}
                </button>
              ))}
            </div>
          </div>

          {filteredEvents.length === 0 ? (
            <EmptyState message={tr('noRecords')} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-hidden flex flex-col"
                >
                  {ev.cover_image_url && (
                    <img src={ev.cover_image_url} alt={ev.title} referrerPolicy="no-referrer" className="w-full h-44 object-cover" />
                  )}
                  <div className="p-5 space-y-2">
                    <div className="text-xs font-semibold" style={{ color: ev.category_color || '#087A50' }}>
                      {lang === 'km' ? ev.category_name_km : ev.category_name} · {ev.start_date} · {ev.start_time}–{ev.end_time}
                    </div>
                    <h3 className="text-base font-bold text-[#202938] dark:text-white">
                      {lang === 'km' && ev.title_km ? ev.title_km : ev.title}
                    </h3>
                    <p className="text-xs text-[#64716B] dark:text-[#89958E] leading-relaxed">
                      {lang === 'km' && ev.description_km ? ev.description_km : ev.description}
                    </p>
                    <div className="text-xs text-[#64716B] dark:text-[#89958E] pt-1 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#087A50]" />
                      <span>{ev.location}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* GALLERY */}
      {tab === 'gallery' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_gallery')}</h2>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 rounded-full">
              {['', 'Campus', 'Classrooms', 'Arts', 'Technology'].map((cat) => (
                <button
                  key={cat || 'ALL'}
                  type="button"
                  onClick={() => setGalleryCat(cat)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                    galleryCat === cat
                      ? 'bg-[#087A50] text-white'
                      : 'text-[#64716B] dark:text-[#89958E]'
                  }`}
                >
                  {cat || tr('all')}
                </button>
              ))}
            </div>
          </div>

          {isStaffOrAdmin && (
            <form
              noValidate
              onSubmit={handleAddGallery}
              className="grid grid-cols-1 sm:grid-cols-5 gap-3 p-4 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 items-start"
            >
              <div>
                <input
                  type="text"
                  placeholder="Photo Title *"
                  value={galleryForm.title}
                  onChange={(e) => {
                    setGalleryForm({ ...galleryForm, title: e.target.value });
                    clearFieldError('gallery_title');
                  }}
                  aria-invalid={Boolean(formErrors.gallery_title)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                    formErrors.gallery_title ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                  }`}
                />
                {formErrors.gallery_title && (
                  <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.gallery_title}</p>
                )}
              </div>
              <select
                value={galleryForm.category}
                onChange={(e) => setGalleryForm({ ...galleryForm, category: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
              >
                <option value="Campus">Campus</option>
                <option value="Classrooms">Classrooms</option>
                <option value="Arts">Arts</option>
                <option value="Technology">Technology</option>
              </select>
              <input
                type="text"
                placeholder="Caption"
                value={galleryForm.caption}
                onChange={(e) => setGalleryForm({ ...galleryForm, caption: e.target.value })}
                className="px-3.5 py-2.5 rounded-xl border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white"
              />
              <label className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#202938]/15 dark:border-white/15 text-xs font-medium cursor-pointer text-[#202938] dark:text-white">
                {galleryForm.image_url ? (
                  <img src={galleryForm.image_url} alt="Preview" className="w-6 h-6 rounded object-cover shrink-0" />
                ) : (
                  <Upload className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">{galleryForm.image_url ? 'Image ready' : 'Choose image'}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleGalleryUpload} />
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold disabled:opacity-60"
              >
                {submitting ? tr('loading') : 'Upload Photo'}
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredGallery.map((item) => (
              <div
                key={item.id}
                className="rounded-[20px] overflow-hidden bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 group flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => setLightboxItem(item)}
                  aria-label={`Preview ${lang === 'km' && item.title_km ? item.title_km : item.title}`}
                  className="w-full text-left block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#087A50]"
                >
                  <div className="h-44 bg-[#F7F9FC] dark:bg-[#0B1510] overflow-hidden">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[#89958E]">
                        <ImageIcon className="w-8 h-8" />
                      </div>
                    )}
                  </div>
                </button>
                <div className="p-3.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setLightboxItem(item)}
                    className="min-w-0 flex-1 text-left focus:outline-none"
                  >
                    <div className="text-[11px] text-[#64716B] dark:text-[#89958E]">{item.category}</div>
                    <div className="text-sm font-semibold text-[#202938] dark:text-white mt-0.5 truncate">
                      {lang === 'km' && item.title_km ? item.title_km : item.title}
                    </div>
                  </button>
                  {isStaffOrAdmin && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/gallery/${item.id}`, { method: 'DELETE' });
                        await loadTab();
                      }}
                      aria-label={`Delete photo ${item.title}`}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {lightboxItem && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
              <div className="max-w-3xl w-full bg-white dark:bg-[#16221B] rounded-[24px] overflow-hidden shadow-2xl border border-[#202938]/10 dark:border-white/15">
                <div className="flex items-center justify-between px-4 py-3 border-b border-[#202938]/8 dark:border-white/10">
                  <span className="text-sm font-bold text-[#202938] dark:text-white">
                    {lang === 'km' ? lightboxItem.title_km : lightboxItem.title}
                  </span>
                  <button type="button" onClick={() => setLightboxItem(null)} aria-label="Close lightbox">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <img src={lightboxItem.image_url} alt={lightboxItem.title} className="w-full max-h-[70vh] object-contain bg-black" />
                <div className="p-4 text-xs text-[#64716B] dark:text-[#89958E]">
                  {lang === 'km' ? lightboxItem.caption_km : lightboxItem.caption}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MESSAGES & Q&A */}
      {tab === 'qa' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_qa')}</h2>
            <div className="inline-flex items-center gap-1 p-1 bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 rounded-full">
              <button
                type="button"
                onClick={() => setQaFilter('all')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                  qaFilter === 'all' ? 'bg-[#087A50] text-white' : 'text-[#64716B] dark:text-[#89958E]'
                }`}
              >
                {tr('allQuestions')}
              </button>
              <button
                type="button"
                onClick={() => setQaFilter('mine')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                  qaFilter === 'mine' ? 'bg-[#087A50] text-white' : 'text-[#64716B] dark:text-[#89958E]'
                }`}
              >
                {tr('myQuestions')}
              </button>
            </div>
          </div>

          {isStaffOrAdmin ? (
            <form
              noValidate
              onSubmit={handleAskQuestion}
              className="p-4 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/10 dark:border-white/10 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <div>
                  <input
                    type="text"
                    placeholder="Subject *"
                    value={qaForm.subject}
                    onChange={(e) => {
                      setQaForm({ ...qaForm, subject: e.target.value });
                      clearFieldError('qa_subject');
                    }}
                    aria-invalid={Boolean(formErrors.qa_subject)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.qa_subject ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {formErrors.qa_subject && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.qa_subject}</p>
                  )}
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-[#64716B] dark:text-[#89958E] px-2 py-2.5">
                  <input
                    type="checkbox"
                    checked={qaForm.is_private}
                    onChange={(e) => setQaForm({ ...qaForm, is_private: e.target.checked })}
                  />
                  {tr('privateQuestion')}
                </label>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 items-start">
                <div className="flex-1 w-full">
                  <input
                    type="text"
                    placeholder="Write a school Q&A announcement or message... *"
                    value={qaForm.question_text}
                    onChange={(e) => {
                      setQaForm({ ...qaForm, question_text: e.target.value });
                      clearFieldError('qa_question');
                    }}
                    aria-invalid={Boolean(formErrors.qa_question)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.qa_question ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {formErrors.qa_question && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.qa_question}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold disabled:opacity-60"
                >
                  <MessageSquare className="w-4 h-4" />
                  {submitting ? tr('loading') : tr('askQuestion')}
                </button>
              </div>
            </form>
          ) : (
            <div className="p-3.5 rounded-[18px] bg-[#E8F5EE] dark:bg-[#087A50]/20 border border-[#087A50]/20 text-xs text-[#075638] dark:text-emerald-300">
              {lang === 'km'
                ? 'គណនីសិស្ស និងមាតាបិតាអាចមើលសំណួរ-ចម្លើយផ្លូវការបានប៉ុណ្ណោះ។'
                : 'View-Only Mode: Browse official Anjali House Q&A updates below.'}
            </div>
          )}

          {questions.length === 0 ? (
            <EmptyState message={tr('noMessages')} />
          ) : (
            <div className="space-y-4">
              {questions.map((q) => {
                const isOpen = !q.admin_reply && q.status !== 'ANSWERED';
                return (
                  <div
                    key={q.id}
                    className={`p-4 rounded-[20px] bg-white dark:bg-[#16221B] border space-y-3 ${
                      isOpen
                        ? 'border-[#087A50]/35 dark:border-[#CFFF35]/35'
                        : 'border-[#202938]/8 dark:border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-full bg-[#E8F5EE] dark:bg-[#087A50]/30 text-[#087A50] dark:text-[#CFFF35] flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                          {getUserInitials(q.author_name || 'AH')}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-bold text-[#202938] dark:text-white leading-snug line-clamp-2">{q.subject}</h3>
                          <div className="text-[11px] text-[#64716B] dark:text-[#89958E] mt-0.5 truncate">
                            {q.author_name} · {q.is_private ? 'Private' : 'Public'}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <StatusBadge
                          status={isOpen ? 'OPEN' : 'ANSWERED'}
                          label={isOpen ? tr('unreadLabel') : q.status}
                        />
                        <span className="text-[10px] text-[#64716B] dark:text-[#89958E] tabular-nums">
                          {q.created_at.slice(0, 10)}
                        </span>
                      </div>
                    </div>

                    {/* Left-aligned question bubble */}
                    <div className="flex justify-start">
                      <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-[#F7F9FC] dark:bg-[#0B1510] border border-[#202938]/6 dark:border-white/8 px-3.5 py-2.5 text-xs text-[#202938] dark:text-white/90 leading-relaxed">
                        {q.question_text}
                      </div>
                    </div>

                    {/* Right-aligned official reply bubble */}
                    {q.admin_reply ? (
                      <div className="flex justify-end">
                        <div className="max-w-[90%] rounded-2xl rounded-tr-sm bg-[#E8F5EE] dark:bg-[#087A50]/30 border border-[#087A50]/20 px-3.5 py-2.5 text-xs text-[#075638] dark:text-emerald-200 leading-relaxed">
                          <div className="text-[11px] font-bold text-[#087A50] dark:text-[#CFFF35] mb-1">
                            {tr('adminReply')}
                          </div>
                          {q.admin_reply}
                        </div>
                      </div>
                    ) : isStaffOrAdmin ? (
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          placeholder={tr('replyPlaceholder')}
                          value={replyDrafts[q.id] || ''}
                          onChange={(e) => setReplyDrafts({ ...replyDrafts, [q.id]: e.target.value })}
                          className="flex-1 min-h-[40px] px-3.5 py-1.5 rounded-full border border-[#202938]/12 dark:border-white/12 bg-[#F7F9FC] dark:bg-[#0B1510] text-xs text-[#202938] dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleReplyQuestion(q.id)}
                          className="min-h-[40px] px-4 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold shrink-0"
                        >
                          {tr('sendReply')}
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* CONTACT */}
      {tab === 'contact' && (
        <div className="space-y-6">
          <h2 className="text-xl font-bold text-[#202938] dark:text-white">{tr('nav_contact')}</h2>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-6 space-y-4">
              <img src={ANJALI_LOGO_PATH} alt="Anjali House" className="h-12 w-auto object-contain" />
              <div className="space-y-2.5 text-sm text-[#202938] dark:text-white/90">
                <div className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-[#087A50]" />
                  <span className="tabular-nums">{settings.phone || '+855 63 963 822'}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-[#1765D8]" />
                  <span>{settings.email || 'info@anjali-house.com'}</span>
                </div>
                <div className="text-xs text-[#64716B] dark:text-[#89958E] pt-2">
                  <strong>{tr('address')}:</strong> {settings.address || 'Wat Bo Village, Sala Kamreuk, Siem Reap, Cambodia'}
                </div>
                <div className="flex gap-3 pt-2 text-xs font-semibold">
                  <a href={settings.facebook || 'https://facebook.com'} target="_blank" rel="noopener noreferrer" className="text-[#1765D8] hover:underline">
                    Facebook
                  </a>
                  <a href={settings.telegram || 'https://t.me'} target="_blank" rel="noopener noreferrer" className="text-[#087A50] dark:text-[#CFFF35] hover:underline">
                    Telegram
                  </a>
                </div>
              </div>
            </div>

            {isStaffOrAdmin ? (
              <form
                noValidate
                onSubmit={handleSendContact}
                className="lg:col-span-7 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-6 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                  <div>
                    <input
                      type="text"
                      placeholder={`${tr('fullName')} *`}
                      value={contactForm.sender_name}
                      onChange={(e) => {
                        setContactForm({ ...contactForm, sender_name: e.target.value });
                        clearFieldError('contact_name');
                      }}
                      aria-invalid={Boolean(formErrors.contact_name)}
                      className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                        formErrors.contact_name ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                      }`}
                    />
                    {formErrors.contact_name && (
                      <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.contact_name}</p>
                    )}
                  </div>
                  <div>
                    <input
                      type="email"
                      inputMode="email"
                      placeholder={`${tr('email')} *`}
                      value={contactForm.sender_email}
                      onChange={(e) => {
                        setContactForm({ ...contactForm, sender_email: e.target.value });
                        clearFieldError('contact_email');
                      }}
                      aria-invalid={Boolean(formErrors.contact_email)}
                      className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                        formErrors.contact_email ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                      }`}
                    />
                    {formErrors.contact_email && (
                      <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.contact_email}</p>
                    )}
                  </div>
                </div>
                <div>
                  <input
                    type="text"
                    placeholder="Subject *"
                    value={contactForm.subject}
                    onChange={(e) => {
                      setContactForm({ ...contactForm, subject: e.target.value });
                      clearFieldError('contact_subject');
                    }}
                    aria-invalid={Boolean(formErrors.contact_subject)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.contact_subject ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {formErrors.contact_subject && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.contact_subject}</p>
                  )}
                </div>
                <div>
                  <textarea
                    rows={4}
                    placeholder="Message... *"
                    value={contactForm.message}
                    onChange={(e) => {
                      setContactForm({ ...contactForm, message: e.target.value });
                      clearFieldError('contact_message');
                    }}
                    aria-invalid={Boolean(formErrors.contact_message)}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#F7F9FC] dark:bg-[#0B1510] text-sm text-[#202938] dark:text-white ${
                      formErrors.contact_message ? 'border-red-500 dark:border-red-400' : 'border-[#202938]/12 dark:border-white/12'
                    }`}
                  />
                  {formErrors.contact_message && (
                    <p className="mt-1 text-[11px] font-medium text-[#B93A25] dark:text-red-300">{formErrors.contact_message}</p>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? tr('loading') : tr('sendMessage')}
                </button>
              </form>
            ) : (
              <div className="lg:col-span-7 rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 p-6 flex flex-col justify-center space-y-3">
                <h3 className="text-base font-bold text-[#202938] dark:text-white">
                  {lang === 'km' ? 'ព័ត៌មានទំនាក់ទំនងសាលា (សម្រាប់តែមើល)' : 'Campus Directory (View-Only)'}
                </h3>
                <p className="text-xs text-[#64716B] dark:text-[#89958E] leading-relaxed">
                  {lang === 'km'
                    ? 'គណនីសិស្ស និងមាតាបិតាមានសិទ្ធិមើលព័ត៌មានប៉ុណ្ណោះ។ សូមទាក់ទងមកកាន់លេខទូរស័ព្ទ ឬអ៊ីមែលខាងឆ្វេងសម្រាប់ជំនួយ។'
                    : 'Student & Parent accounts have view-only access. Please reach Anjali House teachers or administrators using the campus phone or email shown.'}
                </p>
              </div>
            )}
          </div>

          {isStaffOrAdmin && contacts.length > 0 && (
            <div className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-hidden">
              <div className="px-5 py-3 border-b border-[#202938]/8 dark:border-white/10 font-semibold text-sm text-[#202938] dark:text-white">
                Contact Inbox
              </div>
              <div className="divide-y divide-[#202938]/6 dark:divide-white/8">
                {contacts.map((c) => (
                  <div key={c.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                    <div>
                      <div className="font-semibold text-[#202938] dark:text-white">
                        {c.subject} — {c.sender_name} ({c.sender_email})
                      </div>
                      <p className="text-[#64716B] dark:text-[#89958E] mt-1">{c.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/contact/${c.id}`, {
                          method: 'PUT',
                          body: JSON.stringify({ status: 'RESOLVED' }),
                        });
                        await loadTab();
                      }}
                      className="inline-flex items-center gap-1 text-[#087A50] dark:text-[#CFFF35] font-semibold shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" /> {c.status}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABOUT US */}
      {tab === 'about' && (
        <div className="space-y-6">
          <div className="rounded-[24px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-hidden">
            <img
              src="/src/assets/images/anjali_campus_hero_1796451008230.jpg"
              alt="Anjali House Campus"
              referrerPolicy="no-referrer"
              className="w-full h-64 object-cover"
            />
            <div className="p-6 sm:p-8 space-y-6">
              <div className="flex items-center gap-4">
                <img src={ANJALI_LOGO_PATH} alt="Anjali House Logo" className="h-14 w-auto object-contain" />
                <div>
                  <h2 className="text-2xl font-bold text-[#087A50] dark:text-[#CFFF35]">{tr('appName')}</h2>
                  <p className="text-sm text-[#64716B] dark:text-[#89958E]">{tr('tagline')} · {tr('locationSiemReap')}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">Mission</h3>
                  <p>
                    To provide underprivileged children in Siem Reap with free access to supplementary education,
                    creative arts, digital literacy, clean drinking water, daily nutritious meals, and healthcare in a
                    safe and nurturing environment.
                  </p>
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">Vision</h3>
                  <p>
                    Empowering Cambodia&apos;s next generation with knowledge, confidence, and practical life skills so
                    every child can thrive and break the cycle of poverty.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
                <div className="p-4 rounded-xl bg-[#E8F5EE] dark:bg-emerald-950/30">
                  <div className="font-bold text-[#075638] dark:text-emerald-300">English & Khmer Literacy</div>
                  <p className="mt-1 text-slate-600 dark:text-slate-400">Daily bilingual classes strengthening reading, writing, and communication.</p>
                </div>
                <div className="p-4 rounded-xl bg-[#EAF2FF] dark:bg-blue-950/30">
                  <div className="font-bold text-[#1765D8] dark:text-blue-300">Computer & Coding Lab</div>
                  <p className="mt-1 text-slate-600 dark:text-slate-400">Hands-on digital literacy, typing, and Scratch programming for youth.</p>
                </div>
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30">
                  <div className="font-bold text-amber-800 dark:text-amber-300">Creative Arts & Photography</div>
                  <p className="mt-1 text-slate-600 dark:text-slate-400">Workshops nurturing artistic expression, photography, and storytelling.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Bilingual System Flow Diagram */}
          <section className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-hidden">
            <div className="bg-[#1765D8] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold leading-tight">
                    ការគ្រប់គ្រងព័ត៌មានសិស្ស
                  </h3>
                  <p className="text-xs text-blue-100">Student Information Management System</p>
                </div>
              </div>
              <span className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white/15">
                {lang === 'km' ? 'ដ្យាក្រាមលំហូរប្រព័ន្ធ' : 'Flow Diagram'}
              </span>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Start -> Login */}
              <div className="flex flex-col items-center gap-2">
                <div className="px-6 py-2 rounded-full bg-[#EAF2FF] dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs font-bold text-[#202938] dark:text-white">
                  Start
                </div>
                <ArrowDown className="w-4 h-4 text-[#89958E]" />
                <div className="px-5 py-2.5 rounded-xl bg-[#EAF2FF] dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-[#1765D8]" />
                  <div className="text-xs font-bold text-[#202938] dark:text-white">
                    ចូលប្រព័ន្ធ <span className="font-normal text-[#64716B] dark:text-[#89958E]">(Login)</span>
                  </div>
                </div>
              </div>

              {/* Dual Authentication & Verification Paths */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
                {/* Left Branch: New Registration */}
                <div className="p-4 rounded-xl bg-[#F7F9FC] dark:bg-[#0B1510] border border-[#202938]/8 dark:border-white/10 space-y-2.5 flex flex-col items-center text-center">
                  <div className="w-full max-w-xs px-4 py-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 flex items-center justify-center gap-2 text-xs font-bold text-[#202938] dark:text-white">
                    <UserPlus className="w-4 h-4 text-purple-600" />
                    <span>ចុះឈ្មោះថ្មី (Register)</span>
                  </div>
                  <ArrowDown className="w-4 h-4 text-[#89958E]" />
                  <div className="w-full max-w-xs px-4 py-2.5 rounded-xl bg-[#EAF2FF] dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex items-center justify-center gap-2 text-xs font-semibold text-[#202938] dark:text-white">
                    <FileText className="w-4 h-4 text-[#1765D8]" />
                    <span>បញ្ចូលព័ត៌មាន (Name, Email, Class)</span>
                  </div>
                  <ArrowDown className="w-4 h-4 text-[#89958E]" />
                  <div className="w-full max-w-xs px-4 py-2.5 rounded-xl bg-[#E8F5EE] dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center gap-2 text-xs font-bold text-[#075638] dark:text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 text-[#087A50]" />
                    <span>បង្កើតគណនីជោគជ័យ (Verified)</span>
                  </div>
                </div>

                {/* Right Branch: Password Verification + Database */}
                <div className="p-4 rounded-xl bg-[#F7F9FC] dark:bg-[#0B1510] border border-[#202938]/8 dark:border-white/10 space-y-2.5 flex flex-col items-center text-center">
                  <div className="w-full max-w-xs px-4 py-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 flex items-center justify-center gap-2 text-xs font-bold text-[#202938] dark:text-white">
                    <KeyRound className="w-4 h-4 text-purple-600" />
                    <span>បញ្ចូលពាក្យសម្ងាត់ (Password)</span>
                  </div>
                  <ArrowDown className="w-4 h-4 text-[#89958E]" />
                  <div className="w-full flex flex-wrap items-center justify-center gap-2">
                    <div className="px-4 py-2.5 rounded-xl bg-[#E8F5EE] dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-[#075638] dark:text-emerald-300">
                      ត្រឹមត្រូវទេ? (Correct?)
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#89958E] hidden sm:block" />
                    <div className="px-4 py-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 flex items-center gap-2 text-xs font-semibold text-sky-900 dark:text-sky-200">
                      <Database className="w-4 h-4 text-[#1765D8]" />
                      <span>មូលដ្ឋានទិន្នន័យ (SQLite DB)</span>
                    </div>
                  </div>
                  <div className="text-[11px] font-semibold text-[#087A50] dark:text-[#CFFF35] pt-1">
                    Yes / បាទ-ចាស → Dashboard Access Granted
                  </div>
                </div>
              </div>

              {/* Dashboard Main Menu -> 6 Core Operations -> End */}
              <div className="flex flex-col items-center gap-3 pt-1">
                <ArrowDown className="w-4 h-4 text-[#89958E]" />
                <div className="px-6 py-3 rounded-xl bg-[#EAF2FF] dark:bg-blue-950/60 border border-blue-300 dark:border-blue-800 flex items-center gap-2.5">
                  <LayoutDashboard className="w-4 h-4 text-[#1765D8]" />
                  <span className="text-xs font-bold text-[#202938] dark:text-white">
                    ផ្ទាំងគ្រប់គ្រងមេ Dashboard (Main Menu)
                  </span>
                </div>
                <ArrowDown className="w-4 h-4 text-[#89958E]" />

                <div className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {[
                    { km: 'គ្រប់គ្រងសិស្ស', en: 'Manage Students', icon: <Users className="w-4 h-4 text-[#1765D8]" />, bg: 'bg-[#EAF2FF] dark:bg-blue-950/40 border-blue-200 dark:border-blue-900' },
                    { km: 'គ្រប់គ្រងវត្តមាន', en: 'Attendance', icon: <CheckSquare className="w-4 h-4 text-[#087A50]" />, bg: 'bg-[#E8F5EE] dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900' },
                    { km: 'គ្រប់គ្រងពិន្ទុ', en: 'Grades', icon: <Award className="w-4 h-4 text-purple-600" />, bg: 'bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-900' },
                    { km: 'របាយការណ៍', en: 'Reports', icon: <BarChart3 className="w-4 h-4 text-amber-600" />, bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900' },
                    { km: 'ការកំណត់ប្រព័ន្ធ', en: 'Settings', icon: <Settings className="w-4 h-4 text-[#202938] dark:text-white/80" />, bg: 'bg-[#F7F9FC] dark:bg-[#0B1510] border-[#202938]/12 dark:border-white/12' },
                    { km: 'ចេញពីប្រព័ន្ធ', en: 'Logout', icon: <LogOut className="w-4 h-4 text-rose-600" />, bg: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900' },
                  ].map((node) => (
                    <div
                      key={node.en}
                      className={`p-3 rounded-xl border text-center flex flex-col items-center justify-center gap-1.5 ${node.bg}`}
                    >
                      {node.icon}
                      <div className="text-[11px] font-bold text-[#202938] dark:text-white leading-tight">{node.km}</div>
                      <div className="text-[11px] text-[#64716B] dark:text-[#89958E] leading-tight">({node.en})</div>
                    </div>
                  ))}
                </div>

                <ArrowDown className="w-4 h-4 text-[#89958E]" />
                <div className="px-6 py-2 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-900 dark:text-rose-200">
                  End
                </div>
              </div>
            </div>
          </section>

          {/* Key Features, Architecture & Benefits Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Key Features */}
            <div className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-hidden">
              <div className="bg-[#1765D8] text-white px-4 py-3 text-sm font-bold">
                ពិសោធន៍សំខាន់ៗ | Key Features
              </div>
              <div className="p-4 grid grid-cols-2 gap-2.5 text-center">
                {[
                  { km: 'គ្រប់គ្រងសិស្ស', en: 'Student Management', icon: <Users className="w-5 h-5 text-[#1765D8]" />, bg: 'bg-[#EAF2FF] dark:bg-blue-950/40' },
                  { km: 'គ្រប់គ្រងវត្តមាន', en: 'Attendance', icon: <CheckSquare className="w-5 h-5 text-indigo-600" />, bg: 'bg-indigo-50 dark:bg-indigo-950/40' },
                  { km: 'គ្រប់គ្រងពិន្ទុ', en: 'Grades', icon: <Award className="w-5 h-5 text-[#087A50]" />, bg: 'bg-[#E8F5EE] dark:bg-emerald-950/40' },
                  { km: 'របាយការណ៍', en: 'Reports', icon: <BarChart3 className="w-5 h-5 text-amber-600" />, bg: 'bg-amber-50 dark:bg-amber-950/40' },
                  { km: 'ការកំណត់ប្រព័ន្ធ', en: 'Settings', icon: <Settings className="w-5 h-5 text-[#1765D8]" />, bg: 'bg-sky-50 dark:bg-sky-950/40' },
                  { km: 'ការជូនដំណឹង', en: 'Notifications', icon: <Bell className="w-5 h-5 text-rose-600" />, bg: 'bg-rose-50 dark:bg-rose-950/40' },
                ].map((f) => (
                  <div key={f.en} className={`p-3 rounded-xl flex flex-col items-center gap-1 ${f.bg}`}>
                    {f.icon}
                    <div className="text-[11px] font-bold text-[#202938] dark:text-white">{f.km}</div>
                    <div className="text-[11px] text-[#64716B] dark:text-[#89958E]">{f.en}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Technology Stack */}
            <div className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-hidden">
              <div className="bg-[#1765D8] text-white px-4 py-3 text-sm font-bold">
                បច្ចេកវិទ្យា | Technology Stack
              </div>
              <div className="p-4 space-y-3 text-xs">
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F7F9FC] dark:bg-[#0B1510]">
                  <Smartphone className="w-5 h-5 text-[#1765D8] shrink-0" />
                  <div>
                    <div className="font-bold text-[#202938] dark:text-white">Frontend</div>
                    <div className="text-[#64716B] dark:text-[#89958E]">React Web &amp; Flutter Mobile App</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F7F9FC] dark:bg-[#0B1510]">
                  <LayoutDashboard className="w-5 h-5 text-rose-600 shrink-0" />
                  <div>
                    <div className="font-bold text-[#202938] dark:text-white">Backend</div>
                    <div className="text-[#64716B] dark:text-[#89958E]">Node.js &amp; Express REST API</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F7F9FC] dark:bg-[#0B1510]">
                  <Database className="w-5 h-5 text-sky-600 shrink-0" />
                  <div>
                    <div className="font-bold text-[#202938] dark:text-white">Database</div>
                    <div className="text-[#64716B] dark:text-[#89958E]">SQLite Relational Database</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F7F9FC] dark:bg-[#0B1510]">
                  <MapPin className="w-5 h-5 text-[#087A50] shrink-0" />
                  <div>
                    <div className="font-bold text-[#202938] dark:text-white">Map &amp; Location</div>
                    <div className="text-[#64716B] dark:text-[#89958E]">Google Maps Platform API</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Benefits */}
            <div className="rounded-[20px] bg-white dark:bg-[#16221B] border border-[#202938]/8 dark:border-white/10 overflow-hidden">
              <div className="bg-[#1765D8] text-white px-4 py-3 text-sm font-bold">
                អត្ថប្រយោជន៍ | Benefits
              </div>
              <div className="p-4 space-y-3 text-xs">
                {[
                  { km: 'ងាយស្រួលប្រើ', en: 'Easy to Use' },
                  { km: 'មានសុវត្ថិភាពខ្ពស់', en: 'Highly Secure' },
                  { km: 'មានប្រសិទ្ធិភាព', en: 'High Performance' },
                  { km: 'ឆ្លើយតបលើទូរស័ព្ទ', en: 'Mobile Responsive' },
                  { km: 'គាំទ្រការអភិវឌ្ឍន៍បន្ថែម', en: 'Scalable for Future' },
                ].map((b) => (
                  <div key={b.en} className="flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-[#087A50] shrink-0" />
                    <div>
                      <div className="font-bold text-[#202938] dark:text-white">{b.km}</div>
                      <div className="text-[#64716B] dark:text-[#89958E]">{b.en}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
