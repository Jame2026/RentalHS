"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { GeocodeResult } from "./geocodedAddress";

// Only the parts of the Google Maps API used here.
type LatLng = { lat: () => number; lng: () => number };
type MapEvent = { latLng: LatLng | null };
type GoogleMap = {
  addListener: (name: string, handler: (event: MapEvent) => void) => void;
  panTo: (point: Point) => void;
  setZoom: (zoom: number) => void;
};
type Marker = {
  addListener: (name: string, handler: (event: MapEvent) => void) => void;
  setPosition: (point: Point) => void;
  setMap: (map: GoogleMap | null) => void;
};
type Point = { lat: number; lng: number };
type Maps = {
  Map: new (node: HTMLElement, options: object) => GoogleMap;
  Marker: new (options: object) => Marker;
  Geocoder: new () => {
    geocode: (request: {
      location: Point;
      language: string;
    }) => Promise<{ results: GeocodeResult[] }>;
  };
};
declare global {
  interface Window {
    google?: { maps: Maps };
    rhmsMapsReady?: () => void;
    gm_authFailure?: () => void;
  }
}

const phnomPenh: Point = { lat: 11.5564, lng: 104.9282 };
let loading: Promise<Maps> | null = null;
// Google reports a bad key only once, so remember it between openings.
let keyRejected = false;

// The script is added once, and only when someone opens a map.
function loadMaps(key: string, language: string): Promise<Maps> {
  loading ??= new Promise<Maps>((resolve, reject) => {
    const script = document.createElement("script");
    const query = new URLSearchParams({
      key,
      language,
      loading: "async",
      libraries: "maps,marker,geocoding",
      callback: "rhmsMapsReady",
    });
    window.rhmsMapsReady = () => resolve(window.google!.maps);
    script.src = `https://maps.googleapis.com/maps/api/js?${query}`;
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("Google Maps did not load"));
    };
    document.head.append(script);
  });
  return loading;
}

// Both languages, because the address lists match one better than the other.
export async function reverseGeocode(
  apiKey: string,
  language: string,
  location: Point,
): Promise<GeocodeResult[]> {
  const maps = await loadMaps(apiKey, language);
  const geocoder = new maps.Geocoder();
  const answers = await Promise.all(
    ["en", "km"].map((code) =>
      geocoder.geocode({ location, language: code }),
    ),
  );
  return answers.flatMap((answer) => answer.results);
}

function toPoint(latitude: string, longitude: string): Point | null {
  if (!latitude.trim() || !longitude.trim()) return null;
  const point = { lat: Number(latitude), lng: Number(longitude) };
  return Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180
    ? point
    : null;
}

export function MapPicker({
  apiKey,
  latitude,
  longitude,
  onPick,
}: {
  apiKey: string;
  latitude: string;
  longitude: string;
  onPick: (latitude: number, longitude: number) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const node = useRef<HTMLDivElement>(null);
  const view = useRef<{ map: GoogleMap; marker: Marker } | null>(null);
  const pick = useRef(onPick);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(keyRejected);

  useEffect(() => {
    pick.current = onPick;
  }, [onPick]);

  useEffect(() => {
    let active = true;
    // Google calls this when it rejects the key.
    window.gm_authFailure = () => {
      keyRejected = true;
      setFailed(true);
    };
    loadMaps(apiKey, locale === "km" ? "km" : "en")
      .then((maps) => {
        if (!active || !node.current) return;
        const map = new maps.Map(node.current, {
          center: phnomPenh,
          zoom: 12,
          streetViewControl: false,
        });
        const marker = new maps.Marker({ draggable: true });
        const choose = ({ latLng }: MapEvent) => {
          if (latLng) pick.current(latLng.lat(), latLng.lng());
        };
        map.addListener("click", choose);
        marker.addListener("dragend", choose);
        view.current = { map, marker };
        setReady(true);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      view.current = null;
      window.gm_authFailure = () => {
        keyRejected = true;
      };
    };
  }, [apiKey, locale]);

  // Follows coordinates typed in the boxes or filled by the location button.
  useEffect(() => {
    const point = toPoint(latitude, longitude);
    if (!ready || !view.current) return;
    const { map, marker } = view.current;
    if (!point) return marker.setMap(null);
    marker.setPosition(point);
    marker.setMap(map);
    map.panTo(point);
  }, [ready, latitude, longitude]);

  // A point chosen before the map opened is shown up close.
  useEffect(() => {
    if (ready && toPoint(latitude, longitude)) view.current?.map.setZoom(17);
    // Only on first load, so later picks keep the visitor's zoom.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  return (
    <div className="grid gap-2">
      <p className="text-sm text-secondary-text khmer-safe" role="status">
        {failed ? t("propMapFailed") : t("propMapHint")}
      </p>
      <div
        ref={node}
        className="h-72 w-full overflow-hidden rounded-lg border border-base-300 bg-base-200"
      />
    </div>
  );
}
