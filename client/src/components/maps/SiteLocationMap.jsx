import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed } from 'lucide-react';

// Default view: Ahmedabad, Gujarat, India (when no coordinates are set yet)
const DEFAULT_CENTER = [23.0225, 72.5714];

const pinIcon = L.divIcon({
  className: 'shramsetu-map-pin',
  html: `
    <div style="
      width: 22px;
      height: 22px;
      border-radius: 9999px;
      background: #d97706;
      border: 3px solid #ffffff;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.35);
    "></div>
  `,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

function isValidCoord(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export default function SiteLocationMap({
  latitude,
  longitude,
  radiusMeters = 100,
  onChange,
  readOnly = false,
  heightClass = 'h-64',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const circleRef = useRef(null);
  const onChangeRef = useRef(onChange);

  onChangeRef.current = onChange;

  const numLat = latitude === '' || latitude === null || latitude === undefined ? NaN : Number(latitude);
  const numLng = longitude === '' || longitude === null || longitude === undefined ? NaN : Number(longitude);
  const hasValidPoint = isValidCoord(numLat, numLng);
  const safeRadius = Number.isFinite(Number(radiusMeters)) && Number(radiusMeters) > 0
    ? Number(radiusMeters)
    : 100;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter = hasValidPoint ? [numLat, numLng] : DEFAULT_CENTER;
    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: hasValidPoint ? 16 : 12,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    if (!readOnly) {
      map.on('click', (e) => {
        const lat = Number(e.latlng.lat.toFixed(6));
        const lng = Number(e.latlng.lng.toFixed(6));
        onChangeRef.current?.({ latitude: lat, longitude: lng });
      });
    }

    mapRef.current = map;

    // Ensure tiles size correctly when rendered inside modals or hidden tabs.
    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
    // Initialize once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!hasValidPoint) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      if (circleRef.current) {
        circleRef.current.remove();
        circleRef.current = null;
      }
      return;
    }

    const latlng = [numLat, numLng];

    if (!markerRef.current) {
      const marker = L.marker(latlng, {
        icon: pinIcon,
        draggable: !readOnly,
      }).addTo(map);

      if (!readOnly) {
        marker.on('dragend', () => {
          const pos = marker.getLatLng();
          onChangeRef.current?.({
            latitude: Number(pos.lat.toFixed(6)),
            longitude: Number(pos.lng.toFixed(6)),
          });
        });
      }

      markerRef.current = marker;
    } else {
      markerRef.current.setLatLng(latlng);
    }

    if (!circleRef.current) {
      circleRef.current = L.circle(latlng, {
        radius: safeRadius,
        color: '#d97706',
        weight: 2,
        fillColor: '#f59e0b',
        fillOpacity: 0.2,
      }).addTo(map);
    } else {
      circleRef.current.setLatLng(latlng);
      circleRef.current.setRadius(safeRadius);
    }

    if (readOnly) {
      map.fitBounds(circleRef.current.getBounds(), {
        padding: [28, 28],
        maxZoom: 17,
      });
    } else {
      map.panTo(latlng, { animate: true });
    }
  }, [hasValidPoint, numLat, numLng, safeRadius, readOnly]);

  const handleLocateMe = () => {
    if (!navigator.geolocation || readOnly) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        onChangeRef.current?.({ latitude: lat, longitude: lng });
        mapRef.current?.setView([lat, lng], 17);
      },
      () => {
        // Ignore silently; user can still click directly on the map.
      }
    );
  };

  return (
    <div className="space-y-2">
      <div
        className={`relative w-full overflow-hidden rounded-lg border border-slate-300 ${heightClass}`}
      >
        <div ref={containerRef} className="h-full w-full z-0" />
        {!readOnly && (
          <button
            type="button"
            onClick={handleLocateMe}
            className="absolute right-2.5 top-2.5 z-[400] inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <LocateFixed className="h-3.5 w-3.5 text-amber-600" />
            Use my GPS
          </button>
        )}
      </div>
      {!readOnly && (
        <p className="text-xs text-slate-500">
          Click on the map or drag the orange pin to set the site location. The circle shows the{' '}
          <strong>{safeRadius}m</strong> attendance radius.
        </p>
      )}
    </div>
  );
}
