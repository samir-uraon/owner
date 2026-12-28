
"use client";

import { useEffect, useRef, useState } from "react";
import {
  Map,
  Marker,
  NavigationControl,
  setWorkerUrl,
} from "maplibre-gl";

import "maplibre-gl/dist/maplibre-gl.css";

import { Box, Layers3 } from "lucide-react";

setWorkerUrl(
  new URL(
    "maplibre-gl/dist/maplibre-gl-worker.mjs",
    import.meta.url
  ).toString()
);

export default function MapPickerMap({
  position,
  onPositionChange,
  onReady,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);

  const callbacksRef = useRef({
    onPositionChange,
    onReady,
  });

  const [mapMode, setMapMode] = useState("2d");

  // Keep latest callbacks without recreating the map.
  useEffect(() => {
    callbacksRef.current = {
      onPositionChange,
      onReady,
    };
  }, [onPositionChange, onReady]);

  // Initialize MapLibre only once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const latitude = Number(position?.latitude);
    const longitude = Number(position?.longitude);

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      return;
    }

    const map = new Map({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [longitude, latitude],
      zoom: 16,
      pitch: 0,
      bearing: 0,
      maxPitch: 85,
      attributionControl: true,
    });

    mapRef.current = map;

    map.addControl(
      new NavigationControl({
        visualizePitch: true,
      }),
      "top-right"
    );

    const marker = new Marker({
      color: "#6C3CE9",
      draggable: true,
      anchor: "bottom",
    })
      .setLngLat([longitude, latitude])
      .addTo(map);

    markerRef.current = marker;

    // Update parent coordinates.
    const updatePosition = (lngLat) => {
      callbacksRef.current.onPositionChange?.({
        latitude: lngLat.lat,
        longitude: lngLat.lng,
      });
    };

    // Marker dragging.
    const handleDragEnd = () => {
      updatePosition(marker.getLngLat());
    };

    // Clicking anywhere on map.
    const handleMapClick = (event) => {
      marker.setLngLat(event.lngLat);

      updatePosition(event.lngLat);

      // Keep selected point centered.
      map.easeTo({
        center: [event.lngLat.lng, event.lngLat.lat],
        duration: 400,
      });
    };

    marker.on("dragend", handleDragEnd);
    map.on("click", handleMapClick);

    // Resize map when its container changes.
    const observer = new ResizeObserver(() => {
      requestAnimationFrame(() => {
        if (mapRef.current === map) {
          map.resize();
        }
      });
    });

    observer.observe(containerRef.current);

    const handleMapLoad = () => {
      map.resize();
      callbacksRef.current.onReady?.();
    };

    map.once("load", handleMapLoad);

    return () => {
      observer.disconnect();

      marker.off("dragend", handleDragEnd);
      map.off("click", handleMapClick);
      map.off("load", handleMapLoad);

      marker.remove();
      map.remove();

      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  // Synchronize external position changes:
  // Search, GPS and parent updates.
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;

    if (!map || !marker) return;

    const latitude = Number(position?.latitude);
    const longitude = Number(position?.longitude);

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return;
    }

    const current = marker.getLngLat();

    // Don't animate when the selected coordinates are unchanged.
    if (
      Math.abs(current.lat - latitude) < 0.0000001 &&
      Math.abs(current.lng - longitude) < 0.0000001
    ) {
      return;
    }

    // Move marker.
    marker.setLngLat([longitude, latitude]);

    // Move map to selected point.
    map.flyTo({
      center: [longitude, latitude],
      zoom: Math.max(map.getZoom(), 16),
      duration: 900,
      essential: true,
    });
  }, [position?.latitude, position?.longitude]);

  // 2D / 3D mode.
  const changeMapMode = (mode) => {
    const map = mapRef.current;

    if (!map || mode === mapMode) return;

    setMapMode(mode);

    if (mode === "3d") {
      map.easeTo({
        pitch: 60,
        bearing: -20,
        zoom: Math.max(map.getZoom(), 16),
        duration: 1000,
      });
    } else {
      map.easeTo({
        pitch: 0,
        bearing: 0,
        duration: 1000,
      });
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl">
      <div
        ref={containerRef}
        className="h-full w-full"
        style={{
          minHeight: "250px",
          background: "#f3f4f6",
        }}
      />

      {/* 2D / 3D Switch */}
      <div className="absolute left-3 top-3 z-10 flex items-center gap-1 rounded-xl border border-gray-200 bg-white/95 p-1 shadow-lg backdrop-blur">
        <button
          type="button"
          onClick={() => changeMapMode("2d")}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
            mapMode === "2d"
              ? "bg-[#6C3CE9] text-white shadow-sm"
              : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          <Layers3 size={15} />
          2D
        </button>

        <button
          type="button"
          onClick={() => changeMapMode("3d")}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
            mapMode === "3d"
              ? "bg-[#6C3CE9] text-white shadow-sm"
              : "text-gray-600 hover:bg-gray-100"
          }`}
        >
          <Box size={15} />
          3D
        </button>
      </div>
    </div>
  );
}
