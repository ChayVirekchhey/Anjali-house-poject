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

interface CommunityModuleProps {
  tab: 'news' | 'events' | 'gallery' | 'qa' | 'contact' | 'about';
}

export const CommunityModule: React.FC<CommunityModuleProps> = ({ tab }) => {
  const { lang, tr, user } = useApp();
  const isStaffOrAdmin = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [news, setNews] = useState<NewsItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [contacts, setContacts] = useState<ContactMessageItem[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // News form
  const [newsForm, setNewsForm] = useState({ title: '', title_km: '', summary: '', summary_km: '', category: 'Campus Update', image_url: '' });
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

  const handleCreateNews = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/news', { method: 'POST', body: JSON.stringify(newsForm) });
      setNewsForm({ title: '', title_km: '', summary: '', summary_km: '', category: 'Campus Update', image_url: '' });
      setNotice('News article published.');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish news');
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
    try {
      await apiRequest('/gallery', { method: 'POST', body: JSON.stringify(galleryForm) });
      setGalleryForm({ title: '', title_km: '', category: 'Campus', caption: '', image_url: '' });
      setNotice('Photo added to gallery.');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add photo');
    }
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/questions', { method: 'POST', body: JSON.stringify(qaForm) });
      setQaForm({ subject: '', question_text: '', is_private: false });
      setNotice('Question submitted.');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit question');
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
    try {
      await apiRequest('/contact', { method: 'POST', body: JSON.stringify(contactForm) });
      setContactForm({ ...contactForm, subject: '', message: '' });
      setNotice('Your message has been received by Anjali House.');
      await loadTab();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message');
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

      {/* NEWS */}
      {tab === 'news' && (
        <div className="space-y-5">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_news')}</h2>
          {isStaffOrAdmin && (
            <form
              onSubmit={handleCreateNews}
              className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Headline (EN)"
                  value={newsForm.title}
                  onChange={(e) => setNewsForm({ ...newsForm, title: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <input
                  type="text"
                  placeholder="Headline (KM)"
                  value={newsForm.title_km}
                  onChange={(e) => setNewsForm({ ...newsForm, title_km: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <input
                  type="text"
                  placeholder="Category"
                  value={newsForm.category}
                  onChange={(e) => setNewsForm({ ...newsForm, category: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  placeholder="Summary (EN)"
                  value={newsForm.summary}
                  onChange={(e) => setNewsForm({ ...newsForm, summary: e.target.value })}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" /> Publish
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {news.map((n) => (
              <article
                key={n.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col"
              >
                {n.image_url && (
                  <img
                    src={n.image_url}
                    alt={n.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-44 object-cover"
                  />
                )}
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {n.category} · {n.published_at}
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1.5">
                      {lang === 'km' && n.title_km ? n.title_km : n.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                      {lang === 'km' && n.content_km ? n.content_km : n.content || n.summary}
                    </p>
                  </div>
                  {isStaffOrAdmin && (
                    <div className="pt-4 flex justify-end">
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
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* EVENTS */}
      {tab === 'events' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_events')}</h2>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['all', 'upcoming', 'past'] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setEventScope(sc)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                    eventScope === sc ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {sc === 'all' ? tr('all') : sc === 'upcoming' ? 'Upcoming' : 'Past'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col"
              >
                {ev.cover_image_url && (
                  <img src={ev.cover_image_url} alt={ev.title} referrerPolicy="no-referrer" className="w-full h-44 object-cover" />
                )}
                <div className="p-5 space-y-2">
                  <div className="text-xs font-semibold" style={{ color: ev.category_color }}>
                    {lang === 'km' ? ev.category_name_km : ev.category_name} · {ev.start_date} · {ev.start_time}–{ev.end_time}
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {lang === 'km' && ev.title_km ? ev.title_km : ev.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {lang === 'km' && ev.description_km ? ev.description_km : ev.description}
                  </p>
                  <div className="text-xs text-slate-400 pt-1">{ev.location}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* GALLERY */}
      {tab === 'gallery' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_gallery')}</h2>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {['', 'Campus', 'Classrooms', 'Arts', 'Technology'].map((cat) => (
                <button
                  key={cat || 'ALL'}
                  type="button"
                  onClick={() => setGalleryCat(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                    galleryCat === cat ? 'bg-white dark:bg-slate-900 shadow-sm' : 'text-slate-500'
                  }`}
                >
                  {cat || tr('all')}
                </button>
              ))}
            </div>
          </div>

          {isStaffOrAdmin && (
            <form
              onSubmit={handleAddGallery}
              className="grid grid-cols-1 sm:grid-cols-5 gap-3 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              <input
                type="text"
                required
                placeholder="Photo Title"
                value={galleryForm.title}
                onChange={(e) => setGalleryForm({ ...galleryForm, title: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <select
                value={galleryForm.category}
                onChange={(e) => setGalleryForm({ ...galleryForm, category: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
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
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <label className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{galleryForm.image_url ? 'Image ready' : 'Choose image'}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleGalleryUpload} />
              </label>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#087A50] hover:bg-[#075638] text-white text-xs font-semibold"
              >
                Upload Photo
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredGallery.map((item) => (
              <div
                key={item.id}
                className="rounded-xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 group"
              >
                <button
                  type="button"
                  onClick={() => setLightboxItem(item)}
                  className="w-full text-left block"
                >
                  <div className="h-44 bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <ImageIcon className="w-8 h-8" />
                      </div>
                    )}
                  </div>
                  <div className="p-3.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-400">{item.category}</div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                        {lang === 'km' && item.title_km ? item.title_km : item.title}
                      </div>
                    </div>
                    {isStaffOrAdmin && (
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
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
                </button>
              </div>
            ))}
          </div>

          {lightboxItem && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
              <div className="max-w-3xl w-full bg-white dark:bg-slate-900 rounded-2xl overflow-hidden shadow-2xl">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-sm font-bold">{lang === 'km' ? lightboxItem.title_km : lightboxItem.title}</span>
                  <button type="button" onClick={() => setLightboxItem(null)} aria-label="Close lightbox">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <img src={lightboxItem.image_url} alt={lightboxItem.title} className="w-full max-h-[70vh] object-contain bg-black" />
                <div className="p-4 text-xs text-slate-600 dark:text-slate-300">
                  {lang === 'km' ? lightboxItem.caption_km : lightboxItem.caption}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Q&A */}
      {tab === 'qa' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_qa')}</h2>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setQaFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${qaFilter === 'all' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}
              >
                {tr('allQuestions')}
              </button>
              <button
                type="button"
                onClick={() => setQaFilter('mine')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md ${qaFilter === 'mine' ? 'bg-white dark:bg-slate-900 shadow-sm' : ''}`}
              >
                {tr('myQuestions')}
              </button>
            </div>
          </div>

          {isStaffOrAdmin ? (
            <form
              onSubmit={handleAskQuestion}
              className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Subject"
                  value={qaForm.subject}
                  onChange={(e) => setQaForm({ ...qaForm, subject: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 px-2">
                  <input
                    type="checkbox"
                    checked={qaForm.is_private}
                    onChange={(e) => setQaForm({ ...qaForm, is_private: e.target.checked })}
                  />
                  {tr('privateQuestion')}
                </label>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  placeholder="Write a school Q&A announcement..."
                  value={qaForm.question_text}
                  onChange={(e) => setQaForm({ ...qaForm, question_text: e.target.value })}
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1765D8] hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <MessageSquare className="w-4 h-4" />
                  {tr('askQuestion')}
                </button>
              </div>
            </form>
          ) : (
            <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/70 text-xs text-slate-600 dark:text-slate-300">
              {lang === 'km'
                ? 'គណនីសិស្ស និងមាតាបិតាអាចមើលសំណួរ-ចម្លើយផ្លូវការបានប៉ុណ្ណោះ។'
                : 'View-Only Mode: Browse official Anjali House Q&A updates below.'}
            </div>
          )}

          <div className="space-y-3">
            {questions.map((q) => (
              <div
                key={q.id}
                className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-500">
                      {q.author_name} · {q.is_private ? 'Private' : 'Public'} · {q.status}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{q.subject}</h3>
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums">{q.created_at.slice(0, 10)}</span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300">{q.question_text}</p>

                {q.admin_reply ? (
                  <div className="p-3.5 rounded-lg bg-[#E8F5EE] dark:bg-emerald-950/40 text-xs text-slate-800 dark:text-emerald-200">
                    <div className="font-semibold text-[#087A50] dark:text-emerald-400 mb-1">{tr('adminReply')}:</div>
                    {q.admin_reply}
                  </div>
                ) : isStaffOrAdmin ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Write official reply..."
                      value={replyDrafts[q.id] || ''}
                      onChange={(e) => setReplyDrafts({ ...replyDrafts, [q.id]: e.target.value })}
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleReplyQuestion(q.id)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#087A50] text-white text-xs font-semibold"
                    >
                      {tr('sendReply')}
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CONTACT */}
      {tab === 'contact' && (
        <div className="space-y-6">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_contact')}</h2>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
              <img src={ANJALI_LOGO_PATH} alt="Anjali House" className="h-12 w-auto object-contain" />
              <div className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                <div className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-[#087A50]" />
                  <span className="tabular-nums">{settings.phone || '+855 63 963 822'}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-[#1765D8]" />
                  <span>{settings.email || 'info@anjali-house.com'}</span>
                </div>
                <div className="text-xs text-slate-500 pt-2">
                  <strong>{tr('address')}:</strong> {settings.address || 'Wat Bo Village, Sala Kamreuk, Siem Reap, Cambodia'}
                </div>
                <div className="flex gap-3 pt-2 text-xs font-semibold">
                  <a href={settings.facebook || 'https://facebook.com'} target="_blank" rel="noopener noreferrer" className="text-[#1765D8] hover:underline">
                    Facebook
                  </a>
                  <a href={settings.telegram || 'https://t.me'} target="_blank" rel="noopener noreferrer" className="text-[#087A50] hover:underline">
                    Telegram
                  </a>
                </div>
              </div>
            </div>

            {isStaffOrAdmin ? (
              <form
                onSubmit={handleSendContact}
                className="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder={tr('fullName')}
                    value={contactForm.sender_name}
                    onChange={(e) => setContactForm({ ...contactForm, sender_name: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                  <input
                    type="email"
                    required
                    placeholder={tr('email')}
                    value={contactForm.sender_email}
                    onChange={(e) => setContactForm({ ...contactForm, sender_email: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                  />
                </div>
                <input
                  type="text"
                  required
                  placeholder="Subject"
                  value={contactForm.subject}
                  onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <textarea
                  rows={4}
                  required
                  placeholder="Message..."
                  value={contactForm.message}
                  onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1765D8] hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <Send className="w-4 h-4" />
                  {tr('sendMessage')}
                </button>
              </form>
            ) : (
              <div className="lg:col-span-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-center space-y-3">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {lang === 'km' ? 'ព័ត៌មានទំនាក់ទំនងសាលា (សម្រាប់តែមើល)' : 'Campus Directory (View-Only)'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {lang === 'km'
                    ? 'គណនីសិស្ស និងមាតាបិតាមានសិទ្ធិមើលព័ត៌មានប៉ុណ្ណោះ។ សូមទាក់ទងមកកាន់លេខទូរស័ព្ទ ឬអ៊ីមែលខាងឆ្វេងសម្រាប់ជំនួយ។'
                    : 'Student & Parent accounts have view-only access. Please reach Anjali House teachers or administrators using the campus phone or email shown.'}
                </p>
              </div>
            )}
          </div>

          {isStaffOrAdmin && contacts.length > 0 && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 font-semibold text-sm">
                Contact Inbox
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {contacts.map((c) => (
                  <div key={c.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {c.subject} — {c.sender_name} ({c.sender_email})
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 mt-1">{c.message}</p>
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
                      className="inline-flex items-center gap-1 text-[#087A50] font-semibold shrink-0"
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
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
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
                  <h2 className="text-2xl font-bold text-[#087A50] dark:text-emerald-400">{tr('appName')}</h2>
                  <p className="text-sm text-slate-500">{tr('tagline')} · {tr('locationSiemReap')}</p>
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
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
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
                <div className="px-6 py-2 rounded-full bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xs font-bold text-slate-900 dark:text-white">
                  Start
                </div>
                <ArrowDown className="w-4 h-4 text-slate-400" />
                <div className="px-5 py-2.5 rounded-xl bg-[#EAF2FF] dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center gap-2.5">
                  <Users className="w-4 h-4 text-[#1765D8]" />
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    ចូលប្រព័ន្ធ <span className="font-normal text-slate-600 dark:text-slate-300">(Login)</span>
                  </div>
                </div>
              </div>

              {/* Dual Authentication & Verification Paths */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
                {/* Left Branch: New Registration */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5 flex flex-col items-center text-center">
                  <div className="w-full max-w-xs px-4 py-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 flex items-center justify-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <UserPlus className="w-4 h-4 text-purple-600" />
                    <span>ចុះឈ្មោះថ្មី (Register)</span>
                  </div>
                  <ArrowDown className="w-4 h-4 text-slate-400" />
                  <div className="w-full max-w-xs px-4 py-2.5 rounded-xl bg-[#EAF2FF] dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 flex items-center justify-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                    <FileText className="w-4 h-4 text-[#1765D8]" />
                    <span>បញ្ចូលព័ត៌មាន (Name, Email, Class)</span>
                  </div>
                  <ArrowDown className="w-4 h-4 text-slate-400" />
                  <div className="w-full max-w-xs px-4 py-2.5 rounded-xl bg-[#E8F5EE] dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center gap-2 text-xs font-bold text-[#075638] dark:text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 text-[#087A50]" />
                    <span>បង្កើតគណនីជោគជ័យ (Verified)</span>
                  </div>
                </div>

                {/* Right Branch: Password Verification + Database */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5 flex flex-col items-center text-center">
                  <div className="w-full max-w-xs px-4 py-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 flex items-center justify-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <KeyRound className="w-4 h-4 text-purple-600" />
                    <span>បញ្ចូលពាក្យសម្ងាត់ (Password)</span>
                  </div>
                  <ArrowDown className="w-4 h-4 text-slate-400" />
                  <div className="w-full flex flex-wrap items-center justify-center gap-2">
                    <div className="px-4 py-2.5 rounded-xl bg-[#E8F5EE] dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-[#075638] dark:text-emerald-300">
                      ត្រឹមត្រូវទេ? (Correct?)
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 hidden sm:block" />
                    <div className="px-4 py-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 flex items-center gap-2 text-xs font-semibold text-sky-900 dark:text-sky-200">
                      <Database className="w-4 h-4 text-[#1765D8]" />
                      <span>មូលដ្ឋានទិន្នន័យ (SQLite DB)</span>
                    </div>
                  </div>
                  <div className="text-[11px] font-semibold text-[#087A50] dark:text-emerald-400 pt-1">
                    Yes / បាទ-ចាស → Dashboard Access Granted
                  </div>
                </div>
              </div>

              {/* Dashboard Main Menu -> 6 Core Operations -> End */}
              <div className="flex flex-col items-center gap-3 pt-1">
                <ArrowDown className="w-4 h-4 text-slate-400" />
                <div className="px-6 py-3 rounded-xl bg-[#EAF2FF] dark:bg-blue-950/60 border border-blue-300 dark:border-blue-800 flex items-center gap-2.5">
                  <LayoutDashboard className="w-4 h-4 text-[#1765D8]" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    ផ្ទាំងគ្រប់គ្រងមេ Dashboard (Main Menu)
                  </span>
                </div>
                <ArrowDown className="w-4 h-4 text-slate-400" />

                <div className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {[
                    { km: 'គ្រប់គ្រងសិស្ស', en: 'Manage Students', icon: <Users className="w-4 h-4 text-[#1765D8]" />, bg: 'bg-[#EAF2FF] dark:bg-blue-950/40 border-blue-200 dark:border-blue-900' },
                    { km: 'គ្រប់គ្រងវត្តមាន', en: 'Attendance', icon: <CheckSquare className="w-4 h-4 text-[#087A50]" />, bg: 'bg-[#E8F5EE] dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900' },
                    { km: 'គ្រប់គ្រងពិន្ទុ', en: 'Grades', icon: <Award className="w-4 h-4 text-purple-600" />, bg: 'bg-purple-50 dark:bg-purple-950/40 border-purple-200 dark:border-purple-900' },
                    { km: 'របាយការណ៍', en: 'Reports', icon: <BarChart3 className="w-4 h-4 text-amber-600" />, bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900' },
                    { km: 'ការកំណត់ប្រព័ន្ធ', en: 'Settings', icon: <Settings className="w-4 h-4 text-slate-700 dark:text-slate-300" />, bg: 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700' },
                    { km: 'ចេញពីប្រព័ន្ធ', en: 'Logout', icon: <LogOut className="w-4 h-4 text-rose-600" />, bg: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900' },
                  ].map((node) => (
                    <div
                      key={node.en}
                      className={`p-3 rounded-xl border text-center flex flex-col items-center justify-center gap-1.5 ${node.bg}`}
                    >
                      {node.icon}
                      <div className="text-[11px] font-bold text-slate-900 dark:text-white leading-tight">{node.km}</div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-tight">({node.en})</div>
                    </div>
                  ))}
                </div>

                <ArrowDown className="w-4 h-4 text-slate-400" />
                <div className="px-6 py-2 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-900 dark:text-rose-200">
                  End
                </div>
              </div>
            </div>
          </section>

          {/* Key Features, Architecture & Benefits Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Key Features */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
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
                    <div className="text-[11px] font-bold text-slate-900 dark:text-white">{f.km}</div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">{f.en}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Technology Stack */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
              <div className="bg-[#1765D8] text-white px-4 py-3 text-sm font-bold">
                បច្ចេកវិទ្យា | Technology Stack
              </div>
              <div className="p-4 space-y-3 text-xs">
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <Smartphone className="w-5 h-5 text-[#1765D8] shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Frontend</div>
                    <div className="text-slate-500 dark:text-slate-400">React Web &amp; Flutter Mobile App</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <LayoutDashboard className="w-5 h-5 text-rose-600 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Backend</div>
                    <div className="text-slate-500 dark:text-slate-400">Node.js &amp; Express REST API</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <Database className="w-5 h-5 text-sky-600 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Database</div>
                    <div className="text-slate-500 dark:text-slate-400">SQLite Relational Database</div>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                  <MapPin className="w-5 h-5 text-[#087A50] shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">Map &amp; Location</div>
                    <div className="text-slate-500 dark:text-slate-400">Google Maps Platform API</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Benefits */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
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
                      <div className="font-bold text-slate-900 dark:text-white">{b.km}</div>
                      <div className="text-slate-500 dark:text-slate-400">{b.en}</div>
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
