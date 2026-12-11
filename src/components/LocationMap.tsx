/// <reference types="google.maps" />
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiIsLoaded,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  Bike,
  Car,
  Compass,
  ExternalLink,
  Footprints,
  Loader2,
  MapPin,
  Navigation,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import type { EventItem, Language } from '../types';
import { apiRequest } from '../utils/api';
import {
  buildMapsDirectionsUrl,
  buildMapsSearchUrl,
  CAMPUS_POSITION,
  formatRouteDistance,
  formatRouteDuration,
  isQuotaExceededError,
  isValidCoordinate,
  serializeRouteEndpoint,
  type LatLngPoint,
} from '../utils/mapHelpers';

type SupportedTravelMode = 'DRIVING' | 'WALKING' | 'BICYCLING';

interface MapMarkerItem {
  id: string;
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
  kind: 'campus' | 'event' | 'origin';
}

interface RouteSummaryState {
  distanceMeters: number;
  durationMillis: number;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

interface SelectableMarkerProps {
  item: MapMarkerItem;
  isSelected: boolean;
  onSelect: (id: string | null) => void;
  onSetDestination?: (item: MapMarkerItem) => void;
  trGetDirections: string;
  trRouteHere: string;
}

const SelectableAdvancedMarker: React.FC<SelectableMarkerProps> = ({
  item,
  isSelected,
  onSelect,
  onSetDestination,
  trGetDirections,
  trRouteHere,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  const pinColors =
    item.kind === 'campus'
      ? { background: '#087A50', glyphColor: '#FFFFFF', borderColor: '#054F34' }
      : item.kind === 'origin'
        ? { background: '#F2B33D', glyphColor: '#1A1F1C', borderColor: '#B88218' }
        : { background: '#1765D8', glyphColor: '#FFFFFF', borderColor: '#124698' };

  const pinZIndex = item.kind === 'campus' ? 100 : item.kind === 'origin' ? 90 : 20;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: item.lat, lng: item.lng }}
        zIndex={pinZIndex}
        title={item.title}
        onClick={() => onSelect(item.id)}
      >
        <Pin
          background={pinColors.background}
          glyphColor={pinColors.glyphColor}
          borderColor={pinColors.borderColor}
          scale={item.kind === 'campus' ? 1.15 : 1}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={() => onSelect(null)}>
          <div className="p-1 text-[#1A1F1C] space-y-2">
            <div>
              <div className="font-bold text-xs leading-snug">{item.title}</div>
              <div className="text-[11px] text-[#5E6B64] mt-0.5 leading-snug">{item.subtitle}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {item.kind !== 'origin' && onSetDestination && (
                <button
                  type="button"
                  onClick={() => onSetDestination(item)}
                  className="px-2.5 py-1 rounded-full bg-[#1A1F1C] text-white text-[11px] font-semibold hover:bg-black"
                >
                  {trRouteHere}
                </button>
              )}
              <a
                href={buildMapsDirectionsUrl(item.lat, item.lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-[#087A50] hover:underline"
              >
                {trGetDirections}
              </a>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface RouteOverlayProps {
  origin: LatLngPoint | null;
  destination: LatLngPoint;
  travelMode: SupportedTravelMode;
  onStatusChange: (status: {
    loading: boolean;
    error: string | null;
    summary: RouteSummaryState | null;
  }) => void;
}

const RouteOverlay: React.FC<RouteOverlayProps> = ({
  origin,
  destination,
  travelMode,
  onStatusChange,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const originRef = useRef(origin);
  const destinationRef = useRef(destination);
  const onStatusChangeRef = useRef(onStatusChange);

  useEffect(() => {
    originRef.current = origin;
    destinationRef.current = destination;
    onStatusChangeRef.current = onStatusChange;
  });

  const originKey = serializeRouteEndpoint(origin);
  const destinationKey = serializeRouteEndpoint(destination);

  useEffect(() => {
    if (!originKey || !destinationKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onStatusChangeRef.current({ loading: false, error: null, summary: null });
      return;
    }

    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      onStatusChangeRef.current({ loading: false, error: null, summary: null });
      return;
    }

    const requestKey = `${originKey}->${destinationKey}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      if (!originRef.current) return;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: originRef.current,
        destination: destinationRef.current,
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onStatusChangeRef.current({ loading: true, error: null, summary: null });

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        const primaryRoute = routes?.[0];
        if (!primaryRoute) {
          onStatusChangeRef.current({
            loading: false,
            error: 'No route available between these points.',
            summary: null,
          });
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#087A50',
            strokeOpacity: 0.92,
            strokeWeight: 6,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 48);
        }

        onStatusChangeRef.current({
          loading: false,
          error: null,
          summary: {
            distanceMeters: primaryRoute.distanceMeters ?? 0,
            durationMillis: primaryRoute.durationMillis ?? 0,
          },
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (isQuotaExceededError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onStatusChangeRef.current({
          loading: false,
          error: err instanceof Error ? err.message : 'Unable to calculate route.',
          summary: null,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destinationKey, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
};

interface OriginAutocompleteProps {
  lang: Language;
  placeholder: string;
  onSelectOrigin: (point: LatLngPoint, label: string, viewport?: google.maps.LatLngBounds | null) => void;
}

const OriginAutocompleteInput: React.FC<OriginAutocompleteProps> = ({
  lang,
  placeholder,
  onSelectOrigin,
}) => {
  const placesLib = useMapsLibrary('places');
  const containerRef = useRef<HTMLDivElement>(null);
  const [inputValue, setInputValue] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [fetchingPlace, setFetchingPlace] = useState(false);

  const { suggestions, isLoading, error, retry, resetSession } = useAutocompleteSuggestions(inputValue, {
    includedRegionCodes: ['kh'],
    language: lang === 'km' ? 'km' : 'en',
    locationBias: {
      center: CAMPUS_POSITION,
      radius: 25000,
    },
  });

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const handleSelect = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    if (!placesLib || !suggestion.placePrediction) return;
    setFetchingPlace(true);
    setDropdownOpen(false);
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
      });
      if (place.location) {
        const lat = place.location.lat();
        const lng = place.location.lng();
        const label =
          place.displayName || place.formattedAddress || suggestion.placePrediction.text.text;
        onSelectOrigin({ lat, lng }, label, place.viewport ?? null);
        setInputValue(label);
      }
      resetSession();
    } catch (err: unknown) {
      if (isQuotaExceededError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      console.error('Place detail fetch halted:', err);
    } finally {
      setFetchingPlace(false);
    }
  };

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <div className="relative">
        <Search className="w-4 h-4 text-[#5E6B64] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={inputValue}
          onFocus={() => setDropdownOpen(true)}
          onChange={(e) => {
            setInputValue(e.target.value);
            setDropdownOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setDropdownOpen(false);
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          className="w-full min-h-[44px] pl-10 pr-10 py-2 rounded-full bg-[#EEF1EF] dark:bg-[#0E1411] border border-black/10 dark:border-white/10 text-xs text-[#1A1F1C] dark:text-[#F1F5F2] placeholder:text-[#5E6B64]"
        />
        {(isLoading || fetchingPlace) && (
          <Loader2 className="w-4 h-4 text-[#087A50] animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
        )}
        {inputValue && !isLoading && !fetchingPlace && (
          <button
            type="button"
            onClick={() => {
              setInputValue('');
              setDropdownOpen(false);
              resetSession();
            }}
            aria-label="Clear search"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full absolute right-1 top-1/2 -translate-y-1/2 text-[#5E6B64] hover:text-[#1A1F1C] dark:hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-2 px-3 py-2 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-[11px] text-[#B93A25] dark:text-red-300 flex items-center justify-between gap-2"
        >
          <span>{lang === 'km' ? 'មិនអាចស្វែងរកទីតាំងបានទេ។' : 'Place search failed.'}</span>
          <button type="button" onClick={retry} className="underline font-semibold">
            {lang === 'km' ? 'សាកល្បងម្តងទៀត' : 'Retry'}
          </button>
        </div>
      )}

      {dropdownOpen && suggestions.length > 0 && (
        <ul
          role="listbox"
          aria-label="Place suggestions"
          className="absolute z-30 left-0 right-0 mt-1.5 rounded-2xl bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/10 dark:border-white/12 shadow-lg overflow-hidden divide-y divide-black/6 dark:divide-white/8"
        >
          {suggestions.slice(0, 5).map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => {
                    void handleSelect(suggestion);
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 text-left text-xs text-[#1A1F1C] dark:text-[#F1F5F2] hover:bg-[#087A50]/8 dark:hover:bg-white/6 flex items-center gap-2.5"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#087A50] shrink-0" />
                  <span className="truncate">{pred.text.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

interface InteractiveMapContentProps {
  lang: Language;
  events: EventItem[];
  campusTitle: string;
  campusSubtitle: string;
  trGetDirections: string;
  trRouteToCampus: string;
  trMapSearchPlaceholder: string;
  trUseMyLocation: string;
  trClearRoute: string;
  trTravelDrive: string;
  trTravelWalk: string;
  trTravelBike: string;
  trRouteDistance: string;
  trRouteDuration: string;
  trCalculatingRoute: string;
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  destination: MapMarkerItem;
  onChangeDestination: (dest: MapMarkerItem) => void;
}

const InteractiveMapContent: React.FC<InteractiveMapContentProps> = ({
  lang,
  events,
  campusTitle,
  campusSubtitle,
  trGetDirections,
  trRouteToCampus,
  trMapSearchPlaceholder,
  trUseMyLocation,
  trClearRoute,
  trTravelDrive,
  trTravelWalk,
  trTravelBike,
  trRouteDistance,
  trRouteDuration,
  trCalculatingRoute,
  selectedId,
  onSelectId,
  destination,
  onChangeDestination,
}) => {
  const isLoaded = useApiIsLoaded();
  const loadingStatus = useApiLoadingStatus();
  const map = useMap();

  const [originPoint, setOriginPoint] = useState<(LatLngPoint & { label: string }) | null>(null);
  const [travelMode, setTravelMode] = useState<SupportedTravelMode>('DRIVING');
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [routeState, setRouteState] = useState<{
    loading: boolean;
    error: string | null;
    summary: RouteSummaryState | null;
  }>({ loading: false, error: null, summary: null });

  const apiFailed =
    loadingStatus === APILoadingStatus.FAILED || loadingStatus === APILoadingStatus.AUTH_FAILURE;

  useEffect(() => {
    if (loadingStatus === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }, [loadingStatus]);

  useEffect(() => {
    if (!map || originPoint) return;
    map.panTo({ lat: destination.lat, lng: destination.lng });
  }, [map, destination.lat, destination.lng, originPoint]);

  const handleSelectOrigin = useCallback(
    (point: LatLngPoint, label: string, viewport?: google.maps.LatLngBounds | null) => {
      setGeoError(null);
      setOriginPoint({ ...point, label });
      onSelectId('origin');
      if (map && viewport) {
        map.fitBounds(viewport);
      } else if (map) {
        map.panTo(point);
      }
    },
    [map, onSelectId]
  );

  const handleUseMyLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError(
        lang === 'km'
          ? 'កម្មវិធីរុករកមិនគាំទ្រទីតាំងបច្ចុប្បន្នទេ។'
          : 'Browser geolocation is unavailable on this device.'
      );
      return;
    }
    setGeoLoading(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLoading(false);
        const point = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setOriginPoint({
          ...point,
          label: lang === 'km' ? 'ទីតាំងបច្ចុប្បន្នរបស់ខ្ញុំ' : 'My Current Location',
        });
        onSelectId('origin');
      },
      () => {
        setGeoLoading(false);
        setGeoError(
          lang === 'km'
            ? 'មិនអាចទទួលបានទីតាំងបច្ចុប្បន្នទេ។ សូមស្វែងរកទីតាំងដោយដៃ។'
            : 'Location access was declined. Try searching a starting point instead.'
        );
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const markers: MapMarkerItem[] = [
    {
      id: 'campus',
      title: campusTitle,
      subtitle: campusSubtitle,
      lat: CAMPUS_POSITION.lat,
      lng: CAMPUS_POSITION.lng,
      kind: 'campus',
    },
    ...events.map((ev) => ({
      id: `event-${ev.id}`,
      title: lang === 'km' && ev.title_km ? ev.title_km : ev.title,
      subtitle: `${ev.start_date} · ${ev.location}`,
      lat: isValidCoordinate(ev.latitude, ev.longitude) ? ev.latitude : CAMPUS_POSITION.lat,
      lng: isValidCoordinate(ev.latitude, ev.longitude) ? ev.longitude : CAMPUS_POSITION.lng,
      kind: 'event' as const,
    })),
    ...(originPoint
      ? [
          {
            id: 'origin',
            title: originPoint.label,
            subtitle: `${originPoint.lat.toFixed(4)}, ${originPoint.lng.toFixed(4)}`,
            lat: originPoint.lat,
            lng: originPoint.lng,
            kind: 'origin' as const,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      {/* Route & Place Controls */}
      <div className="rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-4 sm:p-5 space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center">
          <OriginAutocompleteInput
            lang={lang}
            placeholder={trMapSearchPlaceholder}
            onSelectOrigin={handleSelectOrigin}
          />

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={geoLoading}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-full bg-white dark:bg-[#1D2722] border border-black/10 dark:border-white/12 text-xs font-semibold text-[#1A1F1C] dark:text-[#F1F5F2] hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-60"
            >
              {geoLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#087A50]" />
              ) : (
                <Compass className="w-3.5 h-3.5 text-[#087A50]" />
              )}
              <span>{trUseMyLocation}</span>
            </button>

            {originPoint && (
              <button
                type="button"
                onClick={() => {
                  setOriginPoint(null);
                  setRouteState({ loading: false, error: null, summary: null });
                  onSelectId('campus');
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-full bg-white dark:bg-[#1D2722] border border-black/10 dark:border-white/12 text-xs font-semibold text-[#5E6B64] dark:text-[#9BA8A1] hover:text-[#1A1F1C] dark:hover:text-white"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{trClearRoute}</span>
              </button>
            )}
          </div>
        </div>

        {/* Travel Modes & Active Route Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5" role="group" aria-label="Travel mode">
            {(
              [
                { id: 'DRIVING', label: trTravelDrive, icon: <Car className="w-3.5 h-3.5" /> },
                { id: 'WALKING', label: trTravelWalk, icon: <Footprints className="w-3.5 h-3.5" /> },
                { id: 'BICYCLING', label: trTravelBike, icon: <Bike className="w-3.5 h-3.5" /> },
              ] as const
            ).map((mode) => {
              const active = travelMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTravelMode(mode.id)}
                  className={`min-h-[44px] inline-flex items-center gap-1.5 px-3.5 rounded-full text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#1A1F1C] dark:bg-[#D6F545] text-white dark:text-[#1A1F1C]'
                      : 'bg-[#EEF1EF] dark:bg-[#0E1411] text-[#5E6B64] dark:text-[#9BA8A1] hover:text-[#1A1F1C] dark:hover:text-white'
                  }`}
                >
                  {mode.icon}
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>

          <div className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-[#D6F545] text-[#1A1F1C] font-semibold">
              {destination.title}
            </span>
            {routeState.loading && (
              <span className="inline-flex items-center gap-1.5 font-medium text-[#087A50]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {trCalculatingRoute}
              </span>
            )}
            {routeState.summary && !routeState.loading && (
              <span className="inline-flex items-center gap-3 font-semibold text-[#1A1F1C] dark:text-[#F1F5F2] tabular-nums">
                <span>
                  {trRouteDistance}: {formatRouteDistance(routeState.summary.distanceMeters, lang)}
                </span>
                <span>
                  {trRouteDuration}: {formatRouteDuration(routeState.summary.durationMillis, lang)}
                </span>
              </span>
            )}
          </div>
        </div>

        {(geoError || routeState.error) && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-[#B93A25] dark:text-red-300 flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{geoError || routeState.error}</span>
          </div>
        )}
      </div>

      {/* Map Viewport (Explicit Height Required for CF2) */}
      <div className="rounded-[24px] overflow-hidden border border-black/8 dark:border-white/10 bg-[#F8F9F8] dark:bg-[#161E1A] relative h-[440px] sm:h-[500px]">
        {apiFailed ? (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-[#B93A25]" />
            <div className="text-sm font-semibold text-[#1A1F1C] dark:text-[#F1F5F2]">
              {lang === 'km'
                ? 'មិនអាចផ្ទុកផែនទីអន្តរកម្មបានទេនៅពេលនេះ។'
                : 'Unable to load the interactive Google Map right now.'}
            </div>
            <p className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] max-w-md">
              {campusSubtitle} ({CAMPUS_POSITION.lat}, {CAMPUS_POSITION.lng})
            </p>
            <a
              href={buildMapsDirectionsUrl(destination.lat, destination.lng)}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-5 rounded-full bg-[#1A1F1C] dark:bg-[#D6F545] text-white dark:text-[#1A1F1C] text-xs font-semibold"
            >
              <Navigation className="w-3.5 h-3.5" />
              {trGetDirections}
            </a>
          </div>
        ) : (
          <>
            {!isLoaded && (
              <div
                aria-label="Loading map"
                className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#EEF1EF] dark:bg-[#0E1411] gap-2"
              >
                <Loader2 className="w-6 h-6 animate-spin text-[#087A50]" />
                <span className="text-xs font-medium text-[#5E6B64] dark:text-[#9BA8A1]">
                  {lang === 'km' ? 'កំពុងផ្ទុកផែនទី...' : 'Loading Google Maps...'}
                </span>
              </div>
            )}

            <GoogleMap
              defaultCenter={CAMPUS_POSITION}
              defaultZoom={15}
              mapId="DEMO_MAP_ID"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              gestureHandling="greedy"
              style={{ width: '100%', height: '100%' }}
            >
              {markers.map((item) => (
                <SelectableAdvancedMarker
                  key={item.id}
                  item={item}
                  isSelected={selectedId === item.id}
                  onSelect={onSelectId}
                  onSetDestination={(target) => onChangeDestination(target)}
                  trGetDirections={trGetDirections}
                  trRouteHere={trRouteToCampus}
                />
              ))}

              <RouteOverlay
                origin={originPoint ? { lat: originPoint.lat, lng: originPoint.lng } : null}
                destination={{ lat: destination.lat, lng: destination.lng }}
                travelMode={travelMode}
                onStatusChange={setRouteState}
              />
            </GoogleMap>
          </>
        )}
      </div>
    </div>
  );
};

export const LocationMap: React.FC = () => {
  const { lang, tr } = useApp();
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || '';

  const campusTitle = lang === 'km' ? 'សាលា អញ្ជលី ហៅស៍ (Anjali House)' : 'Anjali House NGO Campus';
  const campusSubtitle =
    lang === 'km'
      ? 'ភូមិវត្តបូព៌ សង្កាត់សាលាកំរើក ខេត្តសៀមរាប'
      : 'Wat Bo Village, Sala Kamreuk, Siem Reap, Cambodia';

  const campusMarker: MapMarkerItem = {
    id: 'campus',
    title: campusTitle,
    subtitle: campusSubtitle,
    lat: CAMPUS_POSITION.lat,
    lng: CAMPUS_POSITION.lng,
    kind: 'campus',
  };

  const [events, setEvents] = useState<EventItem[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>('campus');
  const [destination, setDestination] = useState<MapMarkerItem>(campusMarker);

  useEffect(() => {
    setLoadingEvents(true);
    apiRequest<{ items: EventItem[] }>('/events')
      .then((res) => setEvents(res.items.slice(0, 6)))
      .catch(() => undefined)
      .finally(() => setLoadingEvents(false));
  }, []);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-[#D6F545] text-[#1A1F1C] text-[11px] font-bold">
              {tr('mapCampusBadge')}
            </span>
            <span className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] tabular-nums">
              {CAMPUS_POSITION.lat}, {CAMPUS_POSITION.lng}
            </span>
          </div>
          <h2 className="text-xl font-bold text-[#1A1F1C] dark:text-[#F1F5F2]">{tr('nav_location')}</h2>
          <p className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] mt-0.5">{campusSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={buildMapsDirectionsUrl(destination.lat, destination.lng)}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-5 rounded-full bg-[#1A1F1C] dark:bg-[#D6F545] text-white dark:text-[#1A1F1C] text-xs font-semibold hover:opacity-90"
          >
            <Navigation className="w-3.5 h-3.5" />
            {tr('getDirections')}
          </a>
          <a
            href={buildMapsSearchUrl(destination.lat, destination.lng)}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-5 rounded-full bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/10 dark:border-white/12 text-xs font-semibold text-[#1A1F1C] dark:text-[#F1F5F2] hover:bg-black/5 dark:hover:bg-white/5"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#087A50]" />
            {tr('openInGoogleMaps')}
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          {apiKey ? (
            <APIProvider
              apiKey={apiKey}
              libraries={['marker', 'places', 'routes']}
              language={lang === 'km' ? 'km' : 'en'}
              region="KH"
            >
              <InteractiveMapContent
                lang={lang}
                events={events}
                campusTitle={campusTitle}
                campusSubtitle={campusSubtitle}
                trGetDirections={tr('getDirections')}
                trRouteToCampus={tr('routeToCampus')}
                trMapSearchPlaceholder={tr('mapSearchPlaceholder')}
                trUseMyLocation={tr('useMyLocation')}
                trClearRoute={tr('clearRoute')}
                trTravelDrive={tr('travelModeDrive')}
                trTravelWalk={tr('travelModeWalk')}
                trTravelBike={tr('travelModeBike')}
                trRouteDistance={tr('routeDistance')}
                trRouteDuration={tr('routeDuration')}
                trCalculatingRoute={tr('calculatingRoute')}
                selectedId={selectedId}
                onSelectId={setSelectedId}
                destination={destination}
                onChangeDestination={setDestination}
              />
            </APIProvider>
          ) : (
            <div className="rounded-[24px] overflow-hidden border border-black/8 dark:border-white/10 h-[440px] flex flex-col justify-between p-6 bg-gradient-to-br from-[#087A50]/12 via-[#F8F9F8] to-[#D6F545]/20 dark:from-[#087A50]/20 dark:via-[#161E1A] dark:to-[#161E1A]">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#D6F545] text-[#1A1F1C] text-[11px] font-bold">
                    {tr('locationSiemReap')}
                  </span>
                  <h3 className="text-lg font-bold text-[#1A1F1C] dark:text-[#F1F5F2] mt-2">{campusTitle}</h3>
                  <p className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] mt-1">{campusSubtitle}</p>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-[#087A50] text-white flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/85 dark:bg-[#0E1411]/85 border border-black/8 dark:border-white/10 text-xs space-y-1.5">
                <div className="font-semibold text-[#1A1F1C] dark:text-[#F1F5F2]">{tr('mapKeyMissingTitle')}</div>
                <p className="text-[#5E6B64] dark:text-[#9BA8A1] leading-relaxed">
                  {lang === 'km'
                    ? 'កូដផែនទីអន្តរកម្ម Google Maps រួចរាល់សម្រាប់សាលា អញ្ជលី ហៅស៍។ អ្នកអាចបើកទិសដៅនៅខាងក្រោមបានភ្លាមៗ។'
                    : 'Configure VITE_GOOGLE_MAPS_API_KEY in environment secrets to render the embedded interactive campus map, place search, and route lines.'}
                </p>
                <div className="font-mono text-[11px] text-[#5E6B64] tabular-nums">
                  {CAMPUS_POSITION.lat}, {CAMPUS_POSITION.lng} · KH
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={buildMapsSearchUrl(CAMPUS_POSITION.lat, CAMPUS_POSITION.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-5 rounded-full bg-[#1A1F1C] dark:bg-[#D6F545] text-white dark:text-[#1A1F1C] text-xs font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  {tr('openInGoogleMaps')}
                </a>
                <a
                  href={buildMapsDirectionsUrl(CAMPUS_POSITION.lat, CAMPUS_POSITION.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] inline-flex items-center gap-1.5 px-5 rounded-full bg-white dark:bg-[#1D2722] border border-black/10 dark:border-white/12 text-xs font-semibold"
                >
                  <Navigation className="w-3.5 h-3.5 text-[#087A50]" />
                  {tr('getDirections')}
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Campus & Event Locations List */}
        <div className="lg:col-span-4 rounded-[24px] bg-[#F8F9F8] dark:bg-[#161E1A] border border-black/8 dark:border-white/10 p-5 sm:p-6 space-y-4">
          <h3 className="text-sm font-bold text-[#1A1F1C] dark:text-[#F1F5F2]">
            {tr('nav_events')} & {tr('locationLabel')}
          </h3>

          {/* Primary Campus Card */}
          <div className="p-3.5 rounded-2xl bg-[#087A50]/8 dark:bg-[#087A50]/18 border border-[#087A50]/20 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[#087A50] dark:text-[#34D399]">{campusTitle}</div>
                <div className="text-[11px] text-[#5E6B64] dark:text-[#9BA8A1] mt-0.5">{campusSubtitle}</div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-[#D6F545] text-[#1A1F1C] text-[10px] font-bold shrink-0">
                NGO
              </span>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setDestination(campusMarker);
                  setSelectedId('campus');
                }}
                className="min-h-[36px] px-3 rounded-full bg-[#1A1F1C] dark:bg-[#D6F545] text-white dark:text-[#1A1F1C] text-[11px] font-semibold"
              >
                {tr('routeToCampus')}
              </button>
              <a
                href={buildMapsDirectionsUrl(CAMPUS_POSITION.lat, CAMPUS_POSITION.lng)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-[#087A50] dark:text-[#34D399] hover:underline"
              >
                {tr('getDirections')}
              </a>
            </div>
          </div>

          {loadingEvents ? (
            <div className="space-y-3" aria-label={tr('loading')}>
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-14 rounded-2xl bg-black/5 dark:bg-white/5 animate-pulse" />
              ))}
            </div>
          ) : events.length === 0 ? (
            <p className="text-xs text-[#5E6B64] dark:text-[#9BA8A1] py-4 text-center">{tr('noRecords')}</p>
          ) : (
            <div className="divide-y divide-black/6 dark:divide-white/8">
              {events.map((ev) => {
                const evLat = isValidCoordinate(ev.latitude, ev.longitude) ? ev.latitude : CAMPUS_POSITION.lat;
                const evLng = isValidCoordinate(ev.latitude, ev.longitude) ? ev.longitude : CAMPUS_POSITION.lng;
                const evTitle = lang === 'km' && ev.title_km ? ev.title_km : ev.title;
                const isActive = selectedId === `event-${ev.id}` || destination.id === `event-${ev.id}`;
                return (
                  <div
                    key={ev.id}
                    className={`py-3 space-y-1.5 ${isActive ? 'text-[#087A50] dark:text-[#D6F545]' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const markerItem: MapMarkerItem = {
                          id: `event-${ev.id}`,
                          title: evTitle,
                          subtitle: `${ev.start_date} · ${ev.location}`,
                          lat: evLat,
                          lng: evLng,
                          kind: 'event',
                        };
                        setSelectedId(markerItem.id);
                        setDestination(markerItem);
                      }}
                      className="text-left w-full group"
                    >
                      <div className="text-xs font-semibold text-[#1A1F1C] dark:text-[#F1F5F2] group-hover:text-[#087A50] dark:group-hover:text-[#D6F545]">
                        {evTitle}
                      </div>
                      <div className="text-[11px] text-[#5E6B64] dark:text-[#9BA8A1] mt-0.5">{ev.location}</div>
                    </button>
                    <div className="flex items-center justify-between text-[11px] text-[#5E6B64] dark:text-[#9BA8A1] tabular-nums">
                      <span>{ev.start_date}</span>
                      <a
                        href={buildMapsDirectionsUrl(evLat, evLng)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#087A50] dark:text-[#34D399] font-semibold hover:underline"
                      >
                        {tr('getDirections')}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
