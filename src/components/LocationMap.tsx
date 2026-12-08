import React, { useEffect, useState } from 'react';
import { APIProvider, AdvancedMarker, InfoWindow, Map as GoogleMap, Pin } from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin, Navigation } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { EventItem } from '../types';
import { apiRequest } from '../utils/api';

const CAMPUS_POS = { lat: 13.3633, lng: 103.8564 };

export const LocationMap: React.FC = () => {
  const { lang, tr } = useApp();
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || '';
  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedMarker, setSelectedMarker] = useState<{
    title: string;
    subtitle: string;
    lat: number;
    lng: number;
  } | null>({
    title: 'Anjali House NGO Campus',
    subtitle: 'Wat Bo Village, Sala Kamreuk, Siem Reap, Cambodia',
    lat: CAMPUS_POS.lat,
    lng: CAMPUS_POS.lng,
  });

  useEffect(() => {
    apiRequest<{ items: EventItem[] }>('/events')
      .then((res) => setEvents(res.items.slice(0, 6)))
      .catch(() => undefined);
  }, []);

  const openDirectionsUrl = (lat: number, lng: number) =>
    `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  const openPlaceUrl = (lat: number, lng: number) =>
    `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{tr('nav_location')}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Wat Bo Village, Sala Kamreuk Commune, Siem Reap, Cambodia (13.3633, 103.8564)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={openDirectionsUrl(CAMPUS_POS.lat, CAMPUS_POS.lng)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1765D8] hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <Navigation className="w-3.5 h-3.5" />
            {tr('getDirections')}
          </a>
          <a
            href={openPlaceUrl(CAMPUS_POS.lat, CAMPUS_POS.lng)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {tr('openInGoogleMaps')}
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[420px]">
          {apiKey ? (
            <div className="w-full h-[420px]">
              <APIProvider apiKey={apiKey} language={lang === 'km' ? 'km' : 'en'} region="KH">
                <GoogleMap
                  defaultCenter={CAMPUS_POS}
                  defaultZoom={15}
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  gestureHandling="greedy"
                  style={{ width: '100%', height: '100%' }}
                >
                  <AdvancedMarker
                    position={CAMPUS_POS}
                    onClick={() =>
                      setSelectedMarker({
                        title: 'Anjali House NGO Campus',
                        subtitle: 'Wat Bo Village, Sala Kamreuk, Siem Reap',
                        lat: CAMPUS_POS.lat,
                        lng: CAMPUS_POS.lng,
                      })
                    }
                  >
                    <Pin background="#087A50" glyphColor="#FFFFFF" borderColor="#075638" />
                  </AdvancedMarker>

                  {events.map((ev) => (
                    <AdvancedMarker
                      key={ev.id}
                      position={{ lat: ev.latitude || CAMPUS_POS.lat, lng: ev.longitude || CAMPUS_POS.lng }}
                      onClick={() =>
                        setSelectedMarker({
                          title: lang === 'km' && ev.title_km ? ev.title_km : ev.title,
                          subtitle: `${ev.start_date} · ${ev.location}`,
                          lat: ev.latitude || CAMPUS_POS.lat,
                          lng: ev.longitude || CAMPUS_POS.lng,
                        })
                      }
                    >
                      <Pin background="#1765D8" glyphColor="#FFFFFF" borderColor="#1E40AF" />
                    </AdvancedMarker>
                  ))}

                  {selectedMarker && (
                    <InfoWindow
                      position={{ lat: selectedMarker.lat, lng: selectedMarker.lng }}
                      onCloseClick={() => setSelectedMarker(null)}
                    >
                      <div className="p-1 text-slate-900 max-w-xs">
                        <div className="font-bold text-xs">{selectedMarker.title}</div>
                        <div className="text-[11px] text-slate-600 mt-0.5">{selectedMarker.subtitle}</div>
                      </div>
                    </InfoWindow>
                  )}
                </GoogleMap>
              </APIProvider>
            </div>
          ) : (
            <div className="h-[420px] flex flex-col justify-between p-6 bg-gradient-to-br from-[#E8F5EE] via-[#F7F9FC] to-[#EAF2FF] dark:from-slate-900 dark:via-slate-900 dark:to-slate-800">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-[#087A50] dark:text-emerald-400">
                    Siem Reap, Cambodia · GPS Coordinates
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-1">
                    Anjali House NGO Campus
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                    Wat Bo Village, Sala Kamreuk Commune, Siem Reap
                  </p>
                </div>
                <MapPin className="w-7 h-7 text-[#087A50] shrink-0" />
              </div>

              <div className="my-4 p-4 rounded-xl bg-white/90 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-700 text-xs space-y-2">
                <div className="font-semibold text-slate-900 dark:text-white">
                  Google Maps JavaScript API Configuration
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  Set <code className="font-mono-tabular">VITE_GOOGLE_MAPS_API_KEY</code> in your environment
                  secrets to render the live interactive Google Map with Advanced Markers directly inside this frame.
                </p>
                <div className="font-mono-tabular text-[11px] text-slate-500">
                  Latitude: 13.3633 · Longitude: 103.8564 · Region: KH
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={openPlaceUrl(CAMPUS_POS.lat, CAMPUS_POS.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#087A50] text-white text-xs font-semibold hover:bg-[#075638]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {tr('openInGoogleMaps')}
                </a>
                <a
                  href={openDirectionsUrl(CAMPUS_POS.lat, CAMPUS_POS.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  {tr('getDirections')}
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Event Locations List */}
        <div className="lg:col-span-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{tr('nav_events')} & {tr('locationLabel')}</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {events.map((ev) => (
              <div key={ev.id} className="py-3 space-y-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {lang === 'km' && ev.title_km ? ev.title_km : ev.title}
                </div>
                <div className="text-xs text-slate-500">{ev.location}</div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                  <span>{ev.start_date}</span>
                  <a
                    href={openDirectionsUrl(ev.latitude || CAMPUS_POS.lat, ev.longitude || CAMPUS_POS.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1765D8] font-medium hover:underline"
                  >
                    {tr('getDirections')}
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
