"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Search,
  RefreshCw,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Stethoscope,
  Scissors,
  Sparkles,
  FlaskConical,
  Eye,
  X,
  LoaderCircle,
  Hash,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Power,
  BadgeCheck,
  ShieldAlert,
  FileText,
} from "lucide-react";
import { toast } from "react-hot-toast";

const CATEGORIES = [
  { value: "all", label: "All Businesses" },
  { value: "clinic", label: "Clinics" },
  { value: "saloon", label: "Salons" },
  { value: "beauty-parlour", label: "Beauty Parlours" },
  { value: "diagnostic-centre", label: "Diagnostic Centres" },
];

const CATEGORY_ICONS = {
  clinic: Stethoscope,
  saloon: Scissors,
  "beauty-parlour": Sparkles,
  "diagnostic-centre": FlaskConical,
};

const HIDDEN_FIELDS = new Set([
  "_id",
  "__v",
  "password",
  "passwordHash",
  "otp",
  "otpHash",
  "verificationToken",
  "secret",
  "apiKey",
  "accessToken",
  "refreshToken",
  "privateKey",
]);

const COORDINATE_FIELDS = [
  "lat",
  "latitude",
  "lng",
  "lon",
  "long",
  "longitude",
];

function formatLabel(value) {
  return String(value)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatValue(value) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (value instanceof Date) {
    return value.toLocaleString("en-IN");
  }

  if (typeof value === "object") {
    if (Array.isArray(value)) {
      return value.length ? `${value.length} items` : "Empty";
    }

    return "[Object]";
  }

  return String(value);
}

// ==========================================
// BUSINESS STATUS & VERIFICATION HELPERS
// ==========================================

function isBusinessActive(business) {
  if (business?.isActive === false) return false;

  const status = String(business?.status || "").toLowerCase();

  // Added "pending" so the Activate button appears for pending businesses
  if (
    status.includes("suspend") ||
    status.includes("inactive") ||
    status.includes("reject") ||
    status.includes("pending")
  ) {
    return false;
  }

  return true;
}

function isBusinessVerified(business) {
  return (
    business?.isVerify === true ||
    business?.details?.isVerify === true
  );
}

// ==========================================
// IMAGE & PDF HELPERS
// ==========================================

function isPdfValue(label, value) {
  if (typeof value !== "string" || !value.trim()) {
    return false;
  }

  const url = value.trim();

  if (!/^https?:\/\//i.test(url)) {
    return false;
  }

  const pdfExtension = /\.pdf(?:[?#].*)?$/i.test(url);
  const pdfFormat = /[?&](?:format|fm)=pdf/i.test(url);
  const pdfInPath = /\/pdf\//i.test(url);

  return pdfExtension || pdfFormat || pdfInPath;
}

function isImageValue(label, value) {
  if (typeof value !== "string" || !value.trim()) {
    return false;
  }

  // Never treat PDF URLs as images
  if (isPdfValue(label, value)) {
    return false;
  }

  const url = value.trim();

  if (!/^https?:\/\//i.test(url)) {
    return false;
  }

  const fieldName = String(label || "").toLowerCase();

  const imageField =
    /image|photo|picture|avatar|logo|thumbnail|banner|signature|proof/.test(
      fieldName
    );

  const imageExtension =
    /\.(jpg|jpeg|png|gif|webp|avif|svg|bmp)(?:[?#].*)?$/i.test(url);

  const imageFormat =
    /[?&](?:format|fm)=(jpg|jpeg|png|gif|webp|avif)/i.test(url);

  return imageField || imageExtension || imageFormat;
}

function collectImages(data, parentLabel = "", images = [], depth = 0) {
  if (!data || depth > 8) {
    return images;
  }

  if (Array.isArray(data)) {
    data.forEach((item, index) => {
      if (typeof item === "string" && isImageValue(parentLabel, item)) {
        images.push({
          label: `${formatLabel(parentLabel)} ${index + 1}`,
          url: item,
        });
      } else if (item && typeof item === "object") {
        collectImages(item, parentLabel, images, depth + 1);
      }
    });

    return images;
  }

  if (typeof data !== "object") {
    return images;
  }

  Object.entries(data).forEach(([key, value]) => {
    if (HIDDEN_FIELDS.has(key)) return;

    if (typeof value === "string" && isImageValue(key, value)) {
      images.push({
        label: formatLabel(key),
        url: value,
      });
    } else if (value && typeof value === "object") {
      collectImages(value, key, images, depth + 1);
    }
  });

  return images;
}

function collectDocuments(data, parentLabel = "", docs = [], depth = 0) {
  if (!data || depth > 8) {
    return docs;
  }

  if (Array.isArray(data)) {
    data.forEach((item, index) => {
      if (typeof item === "string" && isPdfValue(parentLabel, item)) {
        docs.push({
          label: `${formatLabel(parentLabel)} ${index + 1}`,
          url: item,
        });
      } else if (item && typeof item === "object") {
        collectDocuments(item, parentLabel, docs, depth + 1);
      }
    });

    return docs;
  }

  if (typeof data !== "object") {
    return docs;
  }

  Object.entries(data).forEach(([key, value]) => {
    if (HIDDEN_FIELDS.has(key)) return;

    if (typeof value === "string" && isPdfValue(key, value)) {
      docs.push({
        label: formatLabel(key),
        url: value,
      });
    } else if (value && typeof value === "object") {
      collectDocuments(value, key, docs, depth + 1);
    }
  });

  return docs;
}

// ==========================================
// COORDINATE HELPERS
// ==========================================

function getCoordinatePair(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return null;
  }

  const entries = Object.entries(data);

  const latitude = entries.find(([key]) =>
    ["lat", "latitude"].includes(key.toLowerCase())
  )?.[1];

  const longitude = entries.find(([key]) =>
    ["lng", "lon", "long", "longitude"].includes(key.toLowerCase())
  )?.[1];

  if (
    latitude === undefined ||
    longitude === undefined ||
    latitude === null ||
    longitude === null ||
    latitude === "" ||
    longitude === ""
  ) {
    return null;
  }

  const lat = Number(latitude);
  const lng = Number(longitude);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }

  return { lat, lng };
}

function isCoordinateField(key) {
  return COORDINATE_FIELDS.includes(String(key).toLowerCase());
}

function getBusinessCoordinates(details) {
  if (!details) return null;

  return (
    getCoordinatePair(details) ||
    getCoordinatePair(details.location) ||
    getCoordinatePair(details.coordinates) ||
    getCoordinatePair(details.address)
  );
}

// ==========================================
// MAP NAVIGATION
// ==========================================

function CoordinateNavigation({ coordinates }) {
  if (!coordinates) return null;

  const mapUrl = `https://www.google.com/maps?q=${coordinates.lat},${coordinates.lng}`;

  return (
    <a
      href={mapUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#17152e] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800"
    >
      <MapPin size={16} />
      Navigate in Google Maps
      <ExternalLink size={14} />
    </a>
  );
}

// ==========================================
// PDF DOCUMENTS SECTION
// ==========================================

function BusinessDocumentsSection({ documents, onPreview }) {
  if (!documents.length) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-black">
            Documents & ID Proofs (PDF)
          </h3>
          <p className="mt-0.5 text-xs text-gray-500">
            Click a document to preview it inside the viewer
          </p>
        </div>

        <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
          {documents.length}{" "}
          {documents.length === 1 ? "document" : "documents"}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
        {documents.map((doc, index) => (
          <button
            key={`${doc.url}-${index}`}
            type="button"
            onClick={() => onPreview(doc)}
            className="group flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 text-left transition hover:border-violet-300 hover:bg-violet-50/50"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
              <FileText size={22} />
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-gray-900">
                {doc.label}
              </p>
              <p className="mt-0.5 text-xs font-medium text-violet-600 group-hover:underline">
                Click to preview PDF
              </p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

// ==========================================
// IMAGE GALLERY
// ==========================================

function BusinessImageGallery({ images }) {
  const [failedImages, setFailedImages] = useState([]);

  const validImages = images.filter(
    (image) => !failedImages.includes(image.url)
  );

  if (!validImages.length) {
    return (
      <div className="flex min-h-40 items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-gray-50">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-gray-400 shadow-sm">
            <ImageIcon size={23} />
          </div>
          <p className="mt-3 text-sm font-medium text-gray-500">
            No business images available
          </p>
        </div>
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
        <div>
          <h3 className="text-sm font-bold text-black">Business Images</h3>
          <p className="mt-0.5 text-xs text-gray-500">
            Images uploaded for this business
          </p>
        </div>

        <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
          {validImages.length}{" "}
          {validImages.length === 1 ? "image" : "images"}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4">
        {validImages.map((image, index) => (
          <a
            key={`${image.url}-${index}`}
            href={image.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative overflow-hidden rounded-xl border border-gray-200 bg-gray-50"
          >
            <img
              src={image.url}
              alt={image.label}
              loading="lazy"
              onError={() =>
                setFailedImages((current) => [...current, image.url])
              }
              className="h-36 w-full object-cover transition duration-300 group-hover:scale-105 sm:h-40"
            />

            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent px-3 pb-3 pt-8">
              <span className="truncate text-xs font-medium text-white">
                {image.label}
              </span>
              <ExternalLink
                size={14}
                className="shrink-0 text-white opacity-0 transition group-hover:opacity-100"
              />
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}

// ==========================================
// BUSINESS LOCATION
// ==========================================

function CoordinateDetails({ coordinates, address }) {
  if (!coordinates && !address) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
          <MapPin size={18} />
        </div>

        <div>
          <h3 className="text-sm font-bold text-black">Business Location</h3>
          <p className="text-xs text-gray-500">
            Registered business address and coordinates
          </p>
        </div>
      </div>

      <div className="space-y-4 p-4">
        {address && (
          <div>
            <p className="text-xs font-medium text-gray-500">Address</p>
            <p className="mt-1 text-sm font-semibold leading-6 text-black">
              {address}
            </p>
          </div>
        )}

        {coordinates ? (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-xs font-medium text-gray-500">Latitude</p>
                <p className="mt-1 break-all text-sm font-semibold text-black">
                  {coordinates.lat}
                </p>
              </div>

              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-xs font-medium text-gray-500">Longitude</p>
                <p className="mt-1 break-all text-sm font-semibold text-black">
                  {coordinates.lng}
                </p>
              </div>
            </div>

            <CoordinateNavigation coordinates={coordinates} />
          </>
        ) : (
          <p className="text-sm text-gray-500">
            Coordinates are not available.
          </p>
        )}
      </div>
    </section>
  );
}

// ==========================================
// DETAIL FIELD
// ==========================================

function DetailField({ label, value }) {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    typeof value === "object"
  ) {
    return null;
  }

  if (isImageValue(label, value) || isPdfValue(label, value)) {
    return null;
  }

  return (
    <div className="min-w-0 border-b border-gray-100 py-3 last:border-0">
      <p className="text-xs font-medium text-gray-500">
        {formatLabel(label)}
      </p>

      <p className="mt-1 break-words text-sm font-semibold text-black">
        {formatValue(value)}
      </p>
    </div>
  );
}

// ==========================================
// RECURSIVE DETAIL VALUE
// ==========================================

function DetailValue({ label, value }) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value !== "object") {
    return <DetailField label={label} value={value} />;
  }

  if (Array.isArray(value)) {
    if (!value.length) {
      return (
        <div className="py-3">
          <p className="text-xs font-medium text-gray-500">
            {formatLabel(label)}
          </p>
          <p className="mt-1 text-sm text-gray-500">No records available</p>
        </div>
      );
    }

    const objectItems = value.some(
      (item) => item !== null && typeof item === "object"
    );

    return (
      <div className="space-y-3 py-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-black">
            {formatLabel(label)}
          </h4>

          <span className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-semibold text-gray-700">
            {value.length} {value.length === 1 ? "item" : "items"}
          </span>
        </div>

        {objectItems ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {value.map((item, index) => (
              <div
                key={index}
                className="overflow-hidden rounded-xl border border-gray-200 bg-white"
              >
                <div className="border-b border-gray-100 bg-gray-50 px-4 py-3">
                  <h5 className="text-sm font-bold text-black">
                    {formatLabel(label)} #{index + 1}
                  </h5>
                </div>

                <div className="space-y-0 px-4 py-2">
                  {item && typeof item === "object" ? (
                    Object.entries(item)
                      .filter(
                        ([key, itemValue]) =>
                          !HIDDEN_FIELDS.has(key) &&
                          !isCoordinateField(key) &&
                          itemValue !== undefined &&
                          itemValue !== null &&
                          itemValue !== ""
                      )
                      .map(([key, itemValue]) => (
                        <DetailValue
                          key={key}
                          label={key}
                          value={itemValue}
                        />
                      ))
                  ) : (
                    <p className="py-3 text-sm font-medium text-black">
                      {formatValue(item)}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-x-6 rounded-xl border border-gray-200 bg-white px-4 sm:grid-cols-2 lg:grid-cols-3">
            {value.map((item, index) => (
              <DetailField
                key={index}
                label={`${formatLabel(label)} ${index + 1}`}
                value={item}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const coordinates = getCoordinatePair(value);

  const entries = Object.entries(value).filter(
    ([key, itemValue]) =>
      !HIDDEN_FIELDS.has(key) &&
      !isCoordinateField(key) &&
      itemValue !== undefined &&
      itemValue !== null &&
      itemValue !== ""
  );

  if (!entries.length && !coordinates) return null;

  return (
    <div className="space-y-3 py-3">
      <h4 className="text-sm font-bold text-black">{formatLabel(label)}</h4>

      <div className="rounded-xl border border-gray-200 bg-white px-4">
        <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map(([key, itemValue]) => (
            <div key={key} className="min-w-0">
              <DetailValue label={key} value={itemValue} />
            </div>
          ))}
        </div>

        {coordinates && (
          <div className="border-t border-gray-100 py-3">
            <p className="mb-2 text-xs font-medium text-gray-500">
              Location Coordinates
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold text-black">
                {coordinates.lat}, {coordinates.lng}
              </p>

              <CoordinateNavigation coordinates={coordinates} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ==========================================
// DETAIL SECTION
// ==========================================

function DetailSection({ title, data }) {
  if (!data || typeof data !== "object") {
    return null;
  }

  const coordinates = getCoordinatePair(data);

  const entries = Object.entries(data).filter(
    ([key, value]) =>
      !HIDDEN_FIELDS.has(key) &&
      !isCoordinateField(key) &&
      value !== undefined &&
      value !== null &&
      value !== ""
  );

  if (!entries.length && !coordinates) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
        <h3 className="text-sm font-bold text-black">{title}</h3>

        <span className="text-xs font-medium text-gray-500">
          {entries.length} fields
        </span>
      </div>

      <div className="divide-y divide-gray-100 px-4">
        {entries.map(([key, value]) => (
          <div key={key} className="min-w-0">
            <DetailValue label={key} value={value} />
          </div>
        ))}
      </div>

      {coordinates && (
        <div className="border-t border-gray-200 bg-gray-50 px-4 py-4">
          <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-gray-500">Latitude</p>
              <p className="mt-1 text-sm font-semibold text-black">
                {coordinates.lat}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-gray-500">Longitude</p>
              <p className="mt-1 text-sm font-semibold text-black">
                {coordinates.lng}
              </p>
            </div>
          </div>

          <CoordinateNavigation coordinates={coordinates} />
        </div>
      )}
    </section>
  );
}

// ==========================================
// MAIN PAGE
// ==========================================

export default function AdminBusinessesPage() {
  const [businesses, setBusinesses] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  const [loading, setLoading] = useState(true);

  const [showDetails, setShowDetails] = useState(false);
  const [selectedBusiness, setSelectedBusiness] = useState(null);
  const [businessDetails, setBusinessDetails] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // PDF PREVIEW MODAL STATE
  const [previewPdf, setPreviewPdf] = useState(null);

  // BUSINESS STATUS STATES
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  // BUSINESS VERIFICATION STATES
  const [verifyTarget, setVerifyTarget] = useState(null);
  const [verifyUpdating, setVerifyUpdating] = useState(false);

  // ==========================================
  // FETCH BUSINESSES
  // ==========================================

  const fetchBusinesses = useCallback(
    async (currentPage = page) => {
      try {
        setLoading(true);

        const params = new URLSearchParams({
          search,
          category,
          page: String(currentPage),
          limit: "10",
        });

        const response = await fetch(
          `/api/admin/businesses?${params.toString()}`,
          { cache: "no-store" }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Unable to load businesses");
        }

        setBusinesses(data.businesses || []);

        setPagination(
          data.pagination || {
            page: currentPage,
            limit: 10,
            total: 0,
            totalPages: 0,
          }
        );
      } catch (error) {
        toast.error(error.message || "Failed to load businesses");
      } finally {
        setLoading(false);
      }
    },
    [search, category, page]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchBusinesses(page);
    }, 300);

    return () => clearTimeout(timer);
  }, [fetchBusinesses, page]);

  const changeCategory = (value) => {
    setCategory(value);
    setPage(1);
  };

  const changeSearch = (value) => {
    setSearch(value);
    setPage(1);
  };

  const formatDate = (value) => {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  // ==========================================
  // STATUS STYLE
  // ==========================================

  const getStatusStyle = (status) => {
    const value = String(status || "").toLowerCase();

    // Check suspended/inactive BEFORE active.
    if (
      value.includes("suspend") ||
      value.includes("inactive") ||
      value.includes("reject")
    ) {
      return "bg-red-50 text-red-700";
    }

    if (value.includes("pending")) {
      return "bg-amber-50 text-amber-700";
    }

    if (value.includes("active") || value.includes("verified")) {
      return "bg-emerald-50 text-emerald-700";
    }

    return "bg-gray-100 text-gray-600";
  };

  const getVerifyStyle = (verified) =>
    verified
      ? "bg-blue-50 text-blue-700"
      : "bg-amber-50 text-amber-700";

  // ==========================================
  // FETCH BUSINESS DETAILS
  // ==========================================

  const handleViewDetails = async (business) => {
    setSelectedBusiness(business);
    setBusinessDetails(null);
    setShowDetails(true);
    setDetailLoading(true);

    try {
      const params = new URLSearchParams({
        id: business.id,
        category: business.category,
      });

      const response = await fetch(
        `/api/admin/businesses?${params.toString()}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to load business details");
      }

      setBusinessDetails(data.business);
    } catch (error) {
      toast.error(error.message || "Unable to load details");
    } finally {
      setDetailLoading(false);
    }
  };

  // ==========================================
  // SUSPEND / ACTIVATE BUSINESS
  // ==========================================

  const openStatusConfirmation = (business) => {
    if (!business || statusUpdating) return;

    setStatusTarget({
      id: business.id,
      category: business.category,
      name: business.name,
      isActive: isBusinessActive(business),
    });
  };

  const closeStatusConfirmation = () => {
    if (statusUpdating) return;
    setStatusTarget(null);
  };

  const handleBusinessStatusUpdate = async () => {
    if (!statusTarget || statusUpdating) return;

    try {
      setStatusUpdating(true);

      const action = statusTarget.isActive ? "suspend" : "activate";

      const response = await fetch("/api/admin/businesses", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: statusTarget.id,
          category: statusTarget.category,
          action,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to update business status"
        );
      }

      const updatedIsActive = data.isActive;
      const updatedStatus = updatedIsActive ? "Active" : "Suspended";

      // Update table immediately.
      setBusinesses((current) =>
        current.map((business) =>
          business.id === statusTarget.id &&
          business.category === statusTarget.category
            ? {
                ...business,
                isActive: updatedIsActive,
                status: updatedStatus,
              }
            : business
        )
      );

      // Update selected business.
      setSelectedBusiness((current) => {
        if (
          current?.id !== statusTarget.id ||
          current?.category !== statusTarget.category
        ) {
          return current;
        }

        return {
          ...current,
          isActive: updatedIsActive,
          status: updatedStatus,
        };
      });

      // Update business detail modal.
      setBusinessDetails((current) => {
        if (
          current?.id !== statusTarget.id ||
          current?.category !== statusTarget.category
        ) {
          return current;
        }

        return {
          ...current,
          isActive: updatedIsActive,
          status: updatedStatus,
          details: {
            ...current.details,
            isActive: updatedIsActive,
          },
        };
      });

      setStatusTarget(null);

      toast.success(
        data.message ||
          `Business ${updatedIsActive ? "activated" : "suspended"} successfully`
      );

      // Refresh the table with the latest database values.
      await fetchBusinesses(page);
    } catch (error) {
      console.error("Business status update error:", error);
      toast.error(error.message || "Failed to update business status");
    } finally {
      setStatusUpdating(false);
    }
  };

  // ==========================================
  // VERIFY / UNVERIFY BUSINESS
  // ==========================================

  const openVerifyConfirmation = (business) => {
    if (!business || verifyUpdating) return;

    setVerifyTarget({
      id: business.id,
      category: business.category,
      name: business.name,
      isVerified: isBusinessVerified(business),
    });
  };

  const closeVerifyConfirmation = () => {
    if (verifyUpdating) return;
    setVerifyTarget(null);
  };

  const handleBusinessVerifyUpdate = async () => {
    if (!verifyTarget || verifyUpdating) return;

    try {
      setVerifyUpdating(true);

      const action = verifyTarget.isVerified ? "unverify" : "verify";

      const response = await fetch("/api/admin/businesses", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          id: verifyTarget.id,
          category: verifyTarget.category,
          action,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to update verification status"
        );
      }

      const updatedIsVerify =
        typeof data.isVerify === "boolean"
          ? data.isVerify
          : !verifyTarget.isVerified;

      // Update table immediately.
      setBusinesses((current) =>
        current.map((business) =>
          business.id === verifyTarget.id &&
          business.category === verifyTarget.category
            ? {
                ...business,
                isVerify: updatedIsVerify,
                verificationStatus: updatedIsVerify
                  ? "Verified"
                  : "Unverified",
              }
            : business
        )
      );

      // Update selected business.
      setSelectedBusiness((current) => {
        if (
          current?.id !== verifyTarget.id ||
          current?.category !== verifyTarget.category
        ) {
          return current;
        }

        return {
          ...current,
          isVerify: updatedIsVerify,
          verificationStatus: updatedIsVerify
            ? "Verified"
            : "Unverified",
        };
      });

      // Update business detail modal.
      setBusinessDetails((current) => {
        if (
          current?.id !== verifyTarget.id ||
          current?.category !== verifyTarget.category
        ) {
          return current;
        }

        return {
          ...current,
          isVerify: updatedIsVerify,
          verificationStatus: updatedIsVerify
            ? "Verified"
            : "Unverified",
          details: {
            ...current.details,
            isVerify: updatedIsVerify,
          },
        };
      });

      setVerifyTarget(null);

      toast.success(
        data.message ||
          `Business ${
            updatedIsVerify ? "verified" : "marked as unverified"
          } successfully`
      );

      // Refresh the table with the latest database values.
      await fetchBusinesses(page);
    } catch (error) {
      console.error("Business verify update error:", error);
      toast.error(
        error.message || "Failed to update verification status"
      );
    } finally {
      setVerifyUpdating(false);
    }
  };

  const closeDetails = () => {
    setShowDetails(false);
    setSelectedBusiness(null);
    setBusinessDetails(null);
    setPreviewPdf(null);
  };

  const copyValue = async (value) => {
    try {
      await navigator.clipboard.writeText(String(value));
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Unable to copy");
    }
  };

  const details = businessDetails?.details;
  const topLevelCoordinates = getBusinessCoordinates(details);

  const businessAddress =
    businessDetails?.address ||
    details?.address ||
    details?.location?.address ||
    "";

  const businessImages = details ? collectImages(details) : [];
  const businessDocuments = details ? collectDocuments(details) : [];

  const detailBusinessActive = isBusinessActive(businessDetails);
  const detailBusinessVerified = isBusinessVerified(businessDetails);

  // ==========================================
  // RENDER
  // ==========================================

  return (
    <div className="min-h-screen bg-[#f7f8fc] p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* HEADER */}

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-violet-600">
              <Building2 size={17} />
              Platform Management
            </div>

            <h1 className="mt-2 text-2xl font-bold text-gray-900 sm:text-3xl">
              Businesses
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Manage and monitor all businesses registered on Zeriy.
            </p>
          </div>

          <button
            onClick={() => fetchBusinesses(page)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh
          </button>
        </div>

        {/* STATISTICS */}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Total matching businesses
            </p>

            <p className="mt-2 text-3xl font-bold text-gray-900">
              {pagination.total.toLocaleString("en-IN")}
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Current page</p>

            <p className="mt-2 text-3xl font-bold text-gray-900">
              {pagination.totalPages ? pagination.page : 0}
              <span className="ml-2 text-base font-medium text-gray-400">
                / {pagination.totalPages}
              </span>
            </p>
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">Showing on this page</p>

            <p className="mt-2 text-3xl font-bold text-gray-900">
              {businesses.length}
            </p>
          </div>
        </div>

        {/* FILTERS */}

        <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
              />

              <input
                value={search}
                onChange={(e) => changeSearch(e.target.value)}
                placeholder="Search business name, address or city..."
                className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
              />
            </div>

            <select
              value={category}
              onChange={(e) => changeCategory(e.target.value)}
              className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
            >
              {CATEGORIES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* BUSINESS TABLE */}

        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <h2 className="font-semibold text-gray-900">
              Business Directory
            </h2>

            <span className="text-xs text-gray-400">
              {pagination.total.toLocaleString("en-IN")} records
            </span>
          </div>

          {loading ? (
            <div className="flex min-h-64 items-center justify-center">
              <div className="flex items-center gap-3 text-sm text-gray-500">
                <RefreshCw
                  size={18}
                  className="animate-spin text-violet-600"
                />
                Loading businesses...
              </div>
            </div>
          ) : businesses.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-4 text-center">
              <div className="rounded-2xl bg-violet-50 p-4 text-violet-600">
                <Building2 size={30} />
              </div>

              <h3 className="mt-4 font-semibold text-gray-800">
                No businesses found
              </h3>

              <p className="mt-1 text-sm text-gray-500">
                Try changing your search or category filter.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[1280px] text-left">
                  <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                    <tr>
                      <th className="px-5 py-4 font-semibold">Business</th>
                      <th className="px-5 py-4 font-semibold">Category</th>
                      <th className="px-5 py-4 font-semibold">Location</th>
                      <th className="px-5 py-4 font-semibold">Status</th>
                      <th className="px-5 py-4 font-semibold">Verify Status</th>
                      <th className="px-5 py-4 font-semibold">Created</th>
                      <th className="px-5 py-4 font-semibold">Details</th>
                      <th className="px-5 py-4 font-semibold">Action</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-gray-100">
                    {businesses.map((business) => {
                      const CategoryIcon =
                        CATEGORY_ICONS[business.category] || Building2;

                      const active = isBusinessActive(business);
                      const verified = isBusinessVerified(business);

                      return (
                        <tr
                          key={`${business.category}-${business.id}`}
                          className="transition hover:bg-gray-50"
                        >
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                                <CategoryIcon size={19} />
                              </div>

                              <div>
                                <p className="font-semibold text-gray-900">
                                  {business.name}
                                </p>

                                <p className="mt-0.5 text-xs text-gray-400">
                                  ID: {business.id}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="px-5 py-4 text-sm text-gray-600">
                            {business.categoryLabel}
                          </td>

                          <td className="max-w-xs px-5 py-4">
                            <div className="flex items-start gap-2 text-sm text-gray-600">
                              <MapPin
                                size={15}
                                className="mt-0.5 shrink-0 text-gray-400"
                              />

                              <span className="line-clamp-2">
                                {business.address || business.city || "—"}
                              </span>
                            </div>
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getStatusStyle(
                                business.status
                              )}`}
                            >
                              {business.status || "Unknown"}
                            </span>
                          </td>

                          <td className="px-5 py-4">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${getVerifyStyle(
                                verified
                              )}`}
                            >
                              {verified ? (
                                <BadgeCheck size={14} />
                              ) : (
                                <ShieldAlert size={14} />
                              )}
                              {verified ? "Verified" : "Unverified"}
                            </span>
                          </td>

                          <td className="px-5 py-4 text-sm text-gray-500">
                            {formatDate(business.createdAt)}
                          </td>

                          {/* DETAILS COLUMN */}
                          <td className="px-5 py-4">
                            <button
                              onClick={() => handleViewDetails(business)}
                              className="inline-flex items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-4 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-100"
                            >
                              <Eye size={15} />
                              View Details
                            </button>
                          </td>

                          {/* ACTION COLUMN */}
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() =>
                                  openVerifyConfirmation(business)
                                }
                                disabled={verifyUpdating}
                                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold disabled:opacity-50 ${
                                  verified
                                    ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                                    : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                                }`}
                              >
                                {verified ? (
                                  <ShieldAlert size={15} />
                                ) : (
                                  <BadgeCheck size={15} />
                                )}
                                {verified ? "Unverify" : "Verify"}
                              </button>

                              <button
                                onClick={() =>
                                  openStatusConfirmation(business)
                                }
                                disabled={statusUpdating}
                                className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold disabled:opacity-50 ${
                                  active
                                    ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                                    : "border-green-200 bg-green-50 text-green-700 hover:bg-green-100"
                                }`}
                              >
                                <Power size={15} />
                                {active ? "Suspend" : "Activate"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* PAGINATION */}

              <div className="flex flex-col gap-3 border-t border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-gray-500">
                  Page {pagination.page} of {pagination.totalPages}
                </p>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      setPage((current) => Math.max(1, current - 1))
                    }
                    disabled={page <= 1 || loading}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={16} />
                    Previous
                  </button>

                  <button
                    onClick={() =>
                      setPage((current) =>
                        Math.min(pagination.totalPages, current + 1)
                      )
                    }
                    disabled={page >= pagination.totalPages || loading}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ==========================================
          BUSINESS DETAIL MODAL
      ========================================== */}

      {showDetails && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#090817]/65 p-3 backdrop-blur-sm sm:p-6"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeDetails();
          }}
        >
          <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/20 bg-white shadow-2xl">
            {/* MODAL HEADER */}

            <div className="shrink-0 border-b border-gray-200 bg-white px-5 py-5 sm:px-7">
              <div className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-700">
                    <Building2 size={22} />
                  </div>

                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold text-gray-900">
                      Business Details
                    </h2>

                    <p className="mt-1 truncate text-sm text-gray-500">
                      {selectedBusiness?.name || "Business information"}
                    </p>
                  </div>
                </div>

                <button
                  onClick={closeDetails}
                  className="shrink-0 rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900"
                  aria-label="Close details"
                >
                  <X size={19} />
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                <span className="rounded-lg bg-gray-100 px-3 py-1.5">
                  {selectedBusiness?.categoryLabel || "Business"}
                </span>

                <span className="rounded-lg bg-gray-100 px-3 py-1.5">
                  ID: {selectedBusiness?.id || "—"}
                </span>

                {(businessDetails?.status || selectedBusiness?.status) && (
                  <span
                    className={`rounded-lg px-3 py-1.5 font-semibold ${getStatusStyle(
                      businessDetails?.status || selectedBusiness?.status
                    )}`}
                  >
                    {businessDetails?.status || selectedBusiness?.status}
                  </span>
                )}

                <span
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold ${getVerifyStyle(
                    businessDetails
                      ? detailBusinessVerified
                      : isBusinessVerified(selectedBusiness)
                  )}`}
                >
                  {(
                    businessDetails
                      ? detailBusinessVerified
                      : isBusinessVerified(selectedBusiness)
                  ) ? (
                    <BadgeCheck size={14} />
                  ) : (
                    <ShieldAlert size={14} />
                  )}
                  {(
                    businessDetails
                      ? detailBusinessVerified
                      : isBusinessVerified(selectedBusiness)
                  )
                    ? "Verified"
                    : "Unverified"}
                </span>
              </div>
            </div>

            {/* MODAL CONTENT */}

            <div className="flex-1 overflow-y-auto bg-[#f7f8fc] p-4 sm:p-6">
              {detailLoading ? (
                <div className="flex min-h-72 items-center justify-center">
                  <div className="flex flex-col items-center gap-3">
                    <LoaderCircle
                      size={30}
                      className="animate-spin text-violet-600"
                    />

                    <p className="text-sm text-gray-600">
                      Loading business details...
                    </p>
                  </div>
                </div>
              ) : businessDetails ? (
                <div className="space-y-5">
                  {/* BUSINESS IMAGES */}

                  <BusinessImageGallery images={businessImages} />

                  {/* BUSINESS PDF DOCUMENTS */}

                  <BusinessDocumentsSection
                    documents={businessDocuments}
                    onPreview={(doc) => setPreviewPdf(doc)}
                  />

                  {/* BASIC INFORMATION */}

                  <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                    <div className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                        <Building2 size={18} />
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-black">
                          Basic Information
                        </h3>
                        <p className="text-xs text-gray-500">
                          Main business details
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-x-6 px-4 py-2 sm:grid-cols-2 lg:grid-cols-3">
                      <DetailField
                        label="Business Name"
                        value={businessDetails.name}
                      />

                      <DetailField
                        label="Category"
                        value={businessDetails.categoryLabel}
                      />

                      <DetailField
                        label="Status"
                        value={businessDetails.status}
                      />

                      <DetailField
                        label="Verification Status"
                        value={
                          detailBusinessVerified ? "Verified" : "Unverified"
                        }
                      />

                      <DetailField
                        label="Account Status"
                        value={detailBusinessActive ? "Active" : "Inactive"}
                      />

                      <DetailField
                        label="Business ID"
                        value={businessDetails.id}
                      />

                      <DetailField
                        label="Owner ID"
                        value={businessDetails.ownerId}
                      />

                      <DetailField
                        label="City"
                        value={businessDetails.city}
                      />

                      <DetailField
                        label="Created At"
                        value={formatDate(businessDetails.createdAt)}
                      />
                    </div>
                  </section>

                  {/* BUSINESS LOCATION */}

                  <CoordinateDetails
                    coordinates={topLevelCoordinates}
                    address={businessAddress}
                  />

                  {/* CONTACT INFORMATION */}

                  {details && (
                    <DetailSection
                      title="Contact Information"
                      data={{
                        phone: details.phone,
                        mobile: details.mobile,
                        email: details.email,
                        alternatePhone: details.alternatePhone,
                        website: details.website,
                      }}
                    />
                  )}

                  {/* ALL REMAINING DATABASE INFORMATION */}

                  {details &&
                    Object.entries(details)
                      .filter(
                        ([key]) =>
                          !HIDDEN_FIELDS.has(key) &&
                          !(
                            topLevelCoordinates && isCoordinateField(key)
                          ) &&
                          ![
                            "name",
                            "businessName",
                            "clinicName",
                            "saloonName",
                            "parlourName",
                            "diagnosticName",
                            "phone",
                            "mobile",
                            "email",
                            "alternatePhone",
                            "website",
                            "city",
                            "address",
                          ].includes(key)
                      )
                      .map(([key, value]) => {
                        if (
                          value === null ||
                          value === undefined ||
                          value === ""
                        ) {
                          return null;
                        }

                        if (
                          typeof value === "string" &&
                          (isImageValue(key, value) || isPdfValue(key, value))
                        ) {
                          return null;
                        }

                        if (typeof value !== "object") {
                          return (
                            <section
                              key={key}
                              className="rounded-2xl border border-gray-200 bg-white px-4 py-3"
                            >
                              <DetailField label={key} value={value} />
                            </section>
                          );
                        }

                        return (
                          <DetailSection
                            key={key}
                            title={formatLabel(key)}
                            data={
                              Array.isArray(value)
                                ? { [key]: value }
                                : value
                            }
                          />
                        );
                      })}

                  {/* RECORD INFORMATION */}

                  <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                    <div className="border-b border-gray-100 px-4 py-3">
                      <h3 className="text-sm font-bold text-black">
                        Record Information
                      </h3>
                    </div>

                    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-center gap-2">
                        <Hash
                          size={16}
                          className="shrink-0 text-gray-500"
                        />

                        <p className="break-all text-xs text-gray-600">
                          {businessDetails.id}
                        </p>
                      </div>

                      <button
                        onClick={() => copyValue(businessDetails.id)}
                        className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-gray-300 px-3 py-2 text-sm font-medium text-black transition hover:bg-gray-100"
                      >
                        <Copy size={14} />
                        Copy ID
                      </button>
                    </div>
                  </section>
                </div>
              ) : (
                <div className="flex min-h-72 flex-col items-center justify-center text-center">
                  <Building2 size={32} className="text-gray-400" />

                  <p className="mt-3 font-semibold text-black">
                    Unable to load business details
                  </p>

                  <p className="mt-1 text-sm text-gray-500">
                    Close this window and try again.
                  </p>

                  <button
                    onClick={() =>
                      selectedBusiness &&
                      handleViewDetails(selectedBusiness)
                    }
                    className="mt-4 rounded-xl border border-gray-300 px-4 py-2 text-sm font-medium text-black transition hover:bg-gray-100"
                  >
                    Try Again
                  </button>
                </div>
              )}
            </div>

            {/* MODAL FOOTER */}

            <div className="flex shrink-0 flex-col gap-3 border-t border-gray-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="hidden text-xs text-gray-500 sm:block">
                Business information from Zeriy database
              </p>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {businessDetails && (
                  <>
                    <button
                      onClick={() =>
                        openVerifyConfirmation({
                          ...businessDetails,
                          isVerify: detailBusinessVerified,
                        })
                      }
                      disabled={verifyUpdating}
                      className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                        detailBusinessVerified
                          ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                          : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                      }`}
                    >
                      {detailBusinessVerified ? (
                        <ShieldAlert size={15} />
                      ) : (
                        <BadgeCheck size={15} />
                      )}
                      {detailBusinessVerified
                        ? "Mark Unverified"
                        : "Verify Business"}
                    </button>

                    <button
                      onClick={() =>
                        openStatusConfirmation({
                          ...businessDetails,
                          isActive: detailBusinessActive,
                        })
                      }
                      disabled={statusUpdating}
                      className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                        detailBusinessActive
                          ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                          : "border-green-200 bg-green-50 text-green-700 hover:bg-green-100"
                      }`}
                    >
                      <Power size={15} />
                      {detailBusinessActive
                        ? "Suspend Business"
                        : "Activate Business"}
                    </button>
                  </>
                )}

                <button
                  onClick={closeDetails}
                  className="rounded-xl bg-[#17152e] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          PDF PREVIEW IFRAME MODAL
      ========================================== */}

      {previewPdf && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-6"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setPreviewPdf(null);
            }
          }}
        >
          <div className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/20 bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-gray-200 bg-white px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                  <FileText size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-base font-bold text-gray-900">
                    {previewPdf.label}
                  </h3>
                  <p className="text-xs text-gray-500">PDF Document Preview</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={previewPdf.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold text-gray-700 transition hover:bg-gray-100"
                >
                  <ExternalLink size={14} />
                  Open in new tab
                </a>

                <button
                  onClick={() => setPreviewPdf(null)}
                  className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900"
                  aria-label="Close PDF preview"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-gray-100">
              <iframe
                src={previewPdf.url}
                title={previewPdf.label}
                className="h-full w-full border-0"
              />
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          VERIFY / UNVERIFY CONFIRMATION MODAL
      ========================================== */}

      {verifyTarget && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              closeVerifyConfirmation();
            }
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <h3 className="text-base font-bold text-gray-900">
                {verifyTarget.isVerified
                  ? "Unverify Business"
                  : "Verify Business"}
              </h3>

              <button
                onClick={closeVerifyConfirmation}
                disabled={verifyUpdating}
                className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50"
                aria-label="Close confirmation"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5">
              <div
                className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl ${
                  verifyTarget.isVerified
                    ? "bg-amber-50 text-amber-600"
                    : "bg-blue-50 text-blue-600"
                }`}
              >
                {verifyTarget.isVerified ? (
                  <ShieldAlert size={23} />
                ) : (
                  <BadgeCheck size={23} />
                )}
              </div>

              <p className="text-sm leading-6 text-gray-700">
                {verifyTarget.isVerified
                  ? "Are you sure you want to remove verification from this business?"
                  : "Are you sure you want to mark this business as verified?"}
              </p>

              <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
                <p className="text-xs font-medium text-gray-500">
                  Business Name
                </p>
                <p className="mt-1 break-words text-sm font-semibold text-gray-900">
                  {verifyTarget.name || "Business"}
                </p>

                <p className="mt-2 text-xs font-medium text-gray-500">
                  Business ID
                </p>
                <p className="mt-1 break-all text-xs text-gray-700">
                  {verifyTarget.id}
                </p>
              </div>

              <p className="mt-4 text-xs leading-5 text-gray-500">
                {verifyTarget.isVerified
                  ? "This action will mark the business as unverified. You can verify it again later."
                  : "This action will mark the business as verified across the platform."}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-gray-200 bg-white px-5 py-4">
              <button
                onClick={closeVerifyConfirmation}
                disabled={verifyUpdating}
                className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                onClick={handleBusinessVerifyUpdate}
                disabled={verifyUpdating}
                className={`inline-flex min-w-32 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  verifyTarget.isVerified
                    ? "bg-amber-600 hover:bg-amber-700"
                    : "bg-blue-600 hover:bg-blue-700"
                }`}
              >
                {verifyUpdating ? (
                  <>
                    <LoaderCircle size={16} className="animate-spin" />
                    Updating...
                  </>
                ) : (
                  <>
                    {verifyTarget.isVerified ? (
                      <ShieldAlert size={16} />
                    ) : (
                      <BadgeCheck size={16} />
                    )}
                    {verifyTarget.isVerified ? "Unverify" : "Verify"}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          SUSPEND / ACTIVATE CONFIRMATION MODAL
      ========================================== */}

      {statusTarget && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              closeStatusConfirmation();
            }
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
              <h3 className="text-base font-bold text-gray-900">
                {statusTarget.isActive
                  ? "Suspend Business"
                  : "Activate Business"}
              </h3>

              <button
                onClick={closeStatusConfirmation}
                disabled={statusUpdating}
                className="rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50"
                aria-label="Close confirmation"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5">
              <div
                className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl ${
                  statusTarget.isActive
                    ? "bg-red-50 text-red-600"
                    : "bg-green-50 text-green-600"
                }`}
              >
                <Power size={23} />
              </div>

              <p className="text-sm leading-6 text-gray-700">
                {statusTarget.isActive
                  ? "Are you sure you want to suspend this business?"
                  : "Are you sure you want to activate this business?"}
              </p>

              <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
                <p className="text-xs font-medium text-gray-500">
                  Business Name
                </p>
                <p className="mt-1 break-words text-sm font-semibold text-gray-900">
                  {statusTarget.name || "Business"}
                </p>

                <p className="mt-2 text-xs font-medium text-gray-500">
                  Business ID
                </p>
                <p className="mt-1 break-all text-xs text-gray-700">
                  {statusTarget.id}
                </p>
              </div>

              <p className="mt-4 text-xs leading-5 text-gray-500">
                {statusTarget.isActive
                  ? "This action will mark the business as suspended. The business can be activated again later."
                  : "This action will reactivate the business and mark its account as active."}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-gray-200 bg-white px-5 py-4">
              <button
                onClick={closeStatusConfirmation}
                disabled={statusUpdating}
                className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                onClick={handleBusinessStatusUpdate}
                disabled={statusUpdating}
                className={`inline-flex min-w-32 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  statusTarget.isActive
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-green-600 hover:bg-green-700"
                }`}
              >
                {statusUpdating ? (
                  <>
                    <LoaderCircle size={16} className="animate-spin" />
                    Updating...
                  </>
                ) : (
                  <>
                    <Power size={16} />
                    {statusTarget.isActive ? "Suspend" : "Activate"}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}