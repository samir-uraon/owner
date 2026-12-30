
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

import {
  X,
  MapPin,
  Loader2,
  Check,
  LocateFixed,
  Navigation,
  Search,
  MapPinned,
} from "lucide-react";

import toast from "react-hot-toast";

const DEFAULT_POSITION = {
  latitude: 22.4534,
  longitude: 86.9977,
};

const MapPickerMap = dynamic(() => import("./MapPickerMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-gray-100">
      <Loader2 className="h-7 w-7 animate-spin text-violet-600" />
      <span className="ml-2 text-sm text-gray-600">
        Loading map...
      </span>
    </div>
  ),
});

function isValidPosition(position) {
  if (!position) return false;

  const lat = Number(position.latitude ?? position.lat);
  const lng = Number(
    position.longitude ?? position.lon ?? position.lng
  );

  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function getPosition(value) {
  if (!isValidPosition(value)) return DEFAULT_POSITION;

  return {
    latitude: Number(value.latitude ?? value.lat),
    longitude: Number(
      value.longitude ?? value.lon ?? value.lng
    ),
  };
}

function formatAddress(properties = {}) {
  const parts = [
    properties.name,
    properties.street,
    properties.housenumber,
    properties.suburb,
    properties.district,
    properties.city,
    properties.town,
    properties.village,
    properties.state,
    properties.postcode,
    properties.country,
  ].filter(Boolean);

  return [...new Set(parts)].join(", ");
}

export default function MapPicker({ value, onChange, onClose }) {
  const [position, setPosition] = useState(() =>
    getPosition(value)
  );

  const [address, setAddress] = useState(
    value?.address || "Jhargram, West Bengal, India"
  );

  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const reverseControllerRef = useRef(null);
  const reverseRequestRef = useRef(0);
  const searchControllerRef = useRef(null);
  const skipNextSearchRef = useRef(false);

  // Prevent background scrolling.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;

      reverseControllerRef.current?.abort();
      searchControllerRef.current?.abort();
    };
  }, []);

  // Synchronize parent position.
  useEffect(() => {
    if (!isValidPosition(value)) return;

    setPosition(getPosition(value));

    if (value?.address) {
      setAddress(value.address);
    }
  }, [
    value?.latitude,
    value?.longitude,
    value?.lat,
    value?.lng,
    value?.address,
  ]);

  // Reverse geocoding using Photon.
  const reverseGeocode = useCallback(async (lat, lng) => {
    reverseControllerRef.current?.abort();

    const controller = new AbortController();
    reverseControllerRef.current = controller;

    const requestId = ++reverseRequestRef.current;

    try {
      const response = await fetch(
        `https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`,
        { signal: controller.signal }
      );

      if (!response.ok) return;

      const data = await response.json();

      if (
        controller.signal.aborted ||
        requestId !== reverseRequestRef.current
      ) {
        return;
      }

      const formatted = formatAddress(
        data?.features?.[0]?.properties
      );

      if (formatted) {
        setAddress(formatted);
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error("Reverse geocoding error:", error);
      }
    }
  }, []);

  // Update position from map.
  const handlePositionChange = useCallback(
    (nextPosition) => {
      if (!isValidPosition(nextPosition)) return;

      const next = getPosition(nextPosition);

      setPosition(next);

      reverseGeocode(
        next.latitude,
        next.longitude
      );
    },
    [reverseGeocode]
  );

  // Search locations using Photon.
  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      setResults([]);
      setSearching(false);
      return;
    }

    const query = search.trim();

    if (query.length < 3) {
      setResults([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();

    searchControllerRef.current?.abort();
    searchControllerRef.current = controller;

    setResults([]);
    setSearching(true);

    const timer = setTimeout(async () => {
      try {
        const response = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(
            query
          )}&limit=6`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error("Location search failed");
        }

        const data = await response.json();

        if (!controller.signal.aborted) {
          setResults(data?.features || []);
        }
      } catch (error) {
        if (error.name !== "AbortError") {
          console.error("Location search error:", error);
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 450);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search]);

  // Select search result.
  const selectSearchResult = (feature) => {
    const coordinates = feature?.geometry?.coordinates;

    if (!coordinates || coordinates.length < 2) return;

    const next = {
      latitude: Number(coordinates[1]),
      longitude: Number(coordinates[0]),
    };

    if (!isValidPosition(next)) return;

    const selectedAddress =
      formatAddress(feature.properties) || search.trim();

    // Cancel pending requests.
    searchControllerRef.current?.abort();
    reverseControllerRef.current?.abort();

    setPosition(next);
    setAddress(selectedAddress);

    // Preserve selected address in search input.
    skipNextSearchRef.current = true;
    setSearch(selectedAddress);

    // Hide suggestions.
    setResults([]);
    setSearching(false);
  };

  // Detect current GPS location.
  const handleCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error(
        "Location is not supported by your browser."
      );
      return;
    }

    setLocating(true);

    navigator.geolocation.getCurrentPosition(
      async (result) => {
        const next = {
          latitude: result.coords.latitude,
          longitude: result.coords.longitude,
        };

        if (!isValidPosition(next)) {
          setLocating(false);
          toast.error("Invalid GPS coordinates.");
          return;
        }

        setPosition(next);

        await reverseGeocode(
          next.latitude,
          next.longitude
        );

        setLocating(false);
      },
      (error) => {
        console.error("GPS error:", error);

        setLocating(false);

        if (error.code === error.PERMISSION_DENIED) {
          toast.error("Please allow location permission.");
        } else if (error.code === error.TIMEOUT) {
          toast.error("Location request timed out.");
        } else {
          toast.error("Unable to detect your location.");
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  };

  // Confirm selected location.
  const handleSave = () => {
    if (!isValidPosition(position)) {
      toast.error("Please select a valid location.");
      return;
    }

    setSaving(true);

    try {
      onChange?.({
        latitude: position.latitude,
        longitude: position.longitude,
        lat: position.latitude,
        lng: position.longitude,
        address: address.trim(),
      });

      onClose?.();

      toast.success("Location Saved Successfully.");
    } catch (error) {
      console.error("Location save error:", error);
      toast.error("Unable to save location.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex h-[100dvh] w-screen flex-col overflow-hidden bg-white">

      {/* Header */}
      <header className="flex shrink-0 items-center justify-between border-b border-gray-100 px-2 py-2 pt-[max(12px,env(safe-area-inset-top))] sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
            <MapPinned size={21} />
          </div>

          <div className="min-w-0">
            <h2 className="text-base font-bold text-gray-900 sm:text-lg">
              Select Location
            </h2>

            <p className="hidden text-xs text-gray-500 sm:block">
              Search, move the map, or use your current location.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-gray-500 transition hover:bg-gray-100 hover:text-gray-900"
          aria-label="Close location picker"
        >
          <X size={21} />
        </button>
      </header>

      {/* Search */}
      <section className="relative z-[1000] w-full shrink-0 border-b border-gray-100 bg-white px-3 py-2 sm:px-4">
        <div className="flex w-full items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              type="text"
              value={search}
              onChange={(e) => {
                skipNextSearchRef.current = false;
                setSearch(e.target.value);
              }}
              placeholder="Search location..."
              autoComplete="off"
              className="h-10 w-full rounded-lg border border-gray-200 bg-gray-50 pl-9 pr-9 text-xs text-gray-800 outline-none transition focus:border-violet-500 focus:bg-white focus:ring-1 focus:ring-violet-100 sm:text-sm"
            />

            {searching ? (
              <Loader2
                size={15}
                className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-violet-600"
              />
            ) : search ? (
              <button
                type="button"
                onClick={() => {
                  searchControllerRef.current?.abort();
                  skipNextSearchRef.current = false;
                  setSearch("");
                  setResults([]);
                  setSearching(false);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-800"
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            ) : null}
          </div>
        </div>

        {/* Search Results */}
        {results.length > 0 && (
          <div className="absolute left-3 right-3 top-[calc(100%-1px)] z-[1100] max-h-52 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-xl sm:left-4 sm:right-4">
            {results.map((feature, index) => (
              <button
                key={`${feature.properties?.osm_id || index}-${index}`}
                type="button"
                onClick={() => selectSearchResult(feature)}
                className="flex w-full items-start gap-2 border-b border-gray-100 px-3 py-2.5 text-left last:border-0 hover:bg-violet-50"
              >
                <MapPin
                  size={15}
                  className="mt-0.5 shrink-0 text-violet-600"
                />

                <span className="min-w-0 text-xs text-gray-700 sm:text-sm">
                  {formatAddress(feature.properties) ||
                    "Selected location"}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Map */}
      <main className="relative z-0 min-h-0 w-full flex-1 overflow-hidden bg-gray-100">
        <div className="absolute inset-0 h-full w-full">
          <MapPickerMap
            position={position}
            onPositionChange={handlePositionChange}
            onReady={() => setMapReady(true)}
          />
        </div>

        {/* My Location */}
        <button
          type="button"
          onClick={handleCurrentLocation}
          disabled={locating}
          title="My Location"
          aria-label="Go to my current location"
          className="absolute right-15 sm:right-18 top-4 z-[1000] flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-violet-700 shadow-lg transition hover:bg-violet-50 active:scale-95 disabled:opacity-60"
        >
          {locating ? (
            <Loader2 size={19} className="animate-spin" />
          ) : (
            <LocateFixed size={19} />
          )}
        </button>
      </main>

      {/* Footer */}
      <footer className="relative z-[1000] w-full shrink-0 border-t border-gray-200 bg-white px-3 py-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-5">
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center">

          {/* Selected Address */}
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-violet-50 px-3 py-2">
            <Navigation
              size={18}
              className="shrink-0 text-violet-700"
            />

            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wide text-violet-700">
                Selected Address
              </p>

              <p className="truncate text-xs font-medium text-gray-800 sm:text-sm">
                {address || "Select location"}
              </p>

              <p className="truncate text-[9px] text-gray-500 sm:text-xs">
                {position.latitude.toFixed(6)},{" "}
                {position.longitude.toFixed(6)}
              </p>
            </div>
          </div>

          {/* Confirm */}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !mapReady}
            className="flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:min-w-[170px]"
          >
            {saving ? (
              <Loader2 size={17} className="animate-spin" />
            ) : (
              <Check size={18} />
            )}

            Confirm Location
          </button>
        </div>
      </footer>
    </div>
  );
}
