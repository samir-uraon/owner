"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  MapPin,
  ImagePlus,
  X,
  MapPinned,
  Phone,
  UserRound,
  LoaderCircle,
  Plus,
  BriefcaseBusiness,
  Pencil,
  FileText,
} from "lucide-react";
import MapPicker from "@/components/MapPicker";

const DEFAULT_POSITION = {
  latitude: 22.4534,
  longitude: 86.9977,
};

const categories = {
  clinic: {
    title: "Clinic Details",
    description: "Add your clinic information and services.",
    businessLabel: "Clinic Name",
    nextRoute: "/owner/setup/clinic",
  },
  saloon: {
    title: "Salon Details",
    description: "Add your salon information and services.",
    businessLabel: "Salon Name",
    nextRoute: "/owner/setup/saloon",
  },
  "beauty-parlour": {
    title: "Beauty Parlour Details",
    description: "Add your beauty parlour information and services.",
    businessLabel: "Beauty Parlour Name",
    nextRoute: "/owner/setup/beauty-parlour",
  },
  "diagnostic-centre": {
    title: "Diagnostic Centre Details",
    description: "Add your diagnostic centre information and services.",
    businessLabel: "Diagnostic Centre Name",
    nextRoute: "/owner/setup/diagnostic-centre",
  },
};

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_PROOF_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
];

const MAX_PROOF_SIZE = 5 * 1024 * 1024;

function isValidPosition(latitude, longitude) {
  const lat = Number(latitude);
  const lng = Number(longitude);

  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function formatFileSize(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function BusinessDetailsForm() {
  const params = useParams();
  const router = useRouter();
  const { data: session, status } = useSession();

  const categoryId = Array.isArray(params?.category)
    ? params.category[0]
    : params?.category;

  const category = categories[categoryId];

  const ownerName = session?.user?.name || "";
  const role = String(session?.user?.role || "").toLowerCase();

  const [showMapPicker, setShowMapPicker] = useState(false);

  const [form, setForm] = useState({
    businessName: "",
    phone: "",
    address: "",
    city: "",
    pincode: "",
    latitude: DEFAULT_POSITION.latitude,
    longitude: DEFAULT_POSITION.longitude,
  });

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [locationSelected, setLocationSelected] = useState(false);

  // Two separate upload states: business image & identity proof
  const [businessImage, setBusinessImage] = useState(null);
  const [businessImagePreview, setBusinessImagePreview] = useState("");
  const [imageError, setImageError] = useState("");

  const [shopIdentityProof, setShopIdentityProof] = useState(null);
  const [proofPreview, setProofPreview] = useState("");
  const [proofError, setProofError] = useState("");

  const isAuthorized =
    status === "authenticated" &&
    !!session?.user &&
    role === "owner";

  // Authentication
  useEffect(() => {
    if (status === "loading") return;

    if (status === "unauthenticated" || role !== "owner") {
      router.replace("/signin");
    }
  }, [status, role, router]);

  // Update form fields
  const updateField = useCallback((name, value) => {
    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }, []);

  // Inline validation flags
  const phoneTrimmed = form.phone.trim();
  const isPhoneInvalid =
    phoneTrimmed.length > 0 && !/^[6-9]\d{9}$/.test(phoneTrimmed);

  const pincodeTrimmed = form.pincode.trim();
  const isPincodeInvalid =
    pincodeTrimmed.length > 0 && !/^\d{6}$/.test(pincodeTrimmed);

  const hasFieldError =
    isPhoneInvalid ||
    isPincodeInvalid ||
    Boolean(imageError) ||
    Boolean(proofError);

  const getInputClass = (isInvalid) =>
    `mt-2 w-full rounded-xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-4 ${
      isInvalid
        ? "border-red-500 focus:border-red-500 focus:ring-red-500/10"
        : "border-slate-200 focus:border-indigo-500 focus:ring-indigo-500/10"
    }`;

  // Track missing required fields
  const missingFields = useMemo(() => {
    const missing = [];
    if (!ownerName.trim()) missing.push("Owner name");
    if (!form.businessName.trim()) {
      missing.push(category?.businessLabel || "Business name");
    }
    if (!/^[6-9]\d{9}$/.test(phoneTrimmed)) {
      missing.push("Valid 10-digit phone");
    }
    if (!shopIdentityProof) missing.push("Identity proof");
    if (!form.address.trim()) missing.push("Full address");
    if (!form.city.trim()) missing.push("City");
    if (!/^\d{6}$/.test(pincodeTrimmed)) {
      missing.push("6-digit PIN code");
    }
    if (!locationSelected || !isValidPosition(form.latitude, form.longitude)) {
      missing.push("Map location");
    }
    return missing;
  }, [
    ownerName,
    form.businessName,
    form.address,
    form.city,
    form.latitude,
    form.longitude,
    phoneTrimmed,
    pincodeTrimmed,
    category,
    shopIdentityProof,
    locationSelected,
  ]);

  const isFormComplete =
    !!category &&
    missingFields.length === 0 &&
    !hasFieldError &&
    ALLOWED_PROOF_TYPES.includes(shopIdentityProof.type) &&
    shopIdentityProof.size <= MAX_PROOF_SIZE &&
    (!businessImage ||
      (ALLOWED_IMAGE_TYPES.includes(businessImage.type) &&
        businessImage.size <= MAX_IMAGE_SIZE));

  // Reusable file reader for image preview
  const readImagePreview = useCallback((file, onSuccess, onFail) => {
    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === "string") {
        onSuccess(reader.result);
      } else {
        onFail();
      }
    };

    reader.onerror = onFail;
    reader.readAsDataURL(file);
  }, []);

  // Business image upload (optional, image only)
  const handleImageChange = useCallback(
    (event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        setImageError("Please select a JPG, PNG, or WebP image.");
        return;
      }

      if (file.size > MAX_IMAGE_SIZE) {
        setImageError(
          `Image is ${formatFileSize(file.size)}. Maximum allowed size is 5 MB.`
        );
        return;
      }

      readImagePreview(
        file,
        (result) => {
          setBusinessImage(file);
          setBusinessImagePreview(result);
          setImageError("");
          setError("");
        },
        () => {
          setImageError("Unable to preview this image. Please try another.");
        }
      );
    },
    [readImagePreview]
  );

  const removeBusinessImage = useCallback(() => {
    setBusinessImage(null);
    setBusinessImagePreview("");
    setImageError("");
    setError("");
  }, []);

  // Shop identity proof upload (required, PDF or image)
  const handleProofChange = useCallback(
    (event) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      if (!ALLOWED_PROOF_TYPES.includes(file.type)) {
        setProofError("Please upload a PDF, JPG, PNG, or WebP document.");
        return;
      }

      if (file.size > MAX_PROOF_SIZE) {
        setProofError(
          `File is ${formatFileSize(file.size)}. Maximum allowed size is 5 MB.`
        );
        return;
      }

      if (file.type.startsWith("image/")) {
        readImagePreview(
          file,
          (result) => {
            setShopIdentityProof(file);
            setProofPreview(result);
            setProofError("");
            setError("");
          },
          () => {
            setProofError("Unable to preview this image. Please try another.");
          }
        );
      } else {
        setShopIdentityProof(file);
        setProofPreview("");
        setProofError("");
        setError("");
      }
    },
    [readImagePreview]
  );

  const removeShopIdentityProof = useCallback(() => {
    setShopIdentityProof(null);
    setProofPreview("");
    setProofError("");
    setError("");
  }, []);

  // Handle selected map location
  const handleMapChange = useCallback((selectedLocation) => {
    const latitude = Number(selectedLocation.latitude);
    const longitude = Number(selectedLocation.longitude);

    if (!isValidPosition(latitude, longitude)) {
      setError("Invalid map coordinates. Please select again.");
      return;
    }

    setForm((previous) => ({
      ...previous,
      latitude,
      longitude,
      address: selectedLocation.address || previous.address,
    }));

    setLocationSelected(true);
    setError("");
  }, []);

  // Submit business details
  const handleSubmit = useCallback(
    async (event) => {
      event.preventDefault();
      setError("");

      if (saving) return;

      if (!category) {
        setError("Invalid business category.");
        return;
      }

      if (status === "loading") {
        setError("Please wait while your account loads.");
        return;
      }

      if (!isAuthorized) {
        setError("Please sign in with an owner account.");
        router.replace("/signin");
        return;
      }

      if (!ownerName.trim()) {
        setError(
          "Your account name is unavailable. Update your profile and try again."
        );
        return;
      }

      const businessName = form.businessName.trim();
      const phone = form.phone.trim();
      const address = form.address.trim();
      const city = form.city.trim();
      const pincode = form.pincode.trim();

      if (!businessName || !phone || !address || !city || !pincode) {
        setError("Please complete all required fields.");
        return;
      }

      if (!/^[6-9]\d{9}$/.test(phone)) {
        setError("Enter a valid 10-digit Indian mobile number.");
        return;
      }

      if (!/^\d{6}$/.test(pincode)) {
        setError("Enter a valid 6-digit PIN code.");
        return;
      }

      if (
        !locationSelected ||
        !isValidPosition(form.latitude, form.longitude)
      ) {
        setError("Please select your business location on the map.");
        return;
      }

      if (businessImage) {
        if (!ALLOWED_IMAGE_TYPES.includes(businessImage.type)) {
          setImageError("Only JPG, PNG, and WebP images are allowed.");
          return;
        }

        if (businessImage.size > MAX_IMAGE_SIZE) {
          setImageError("Business image must be 5 MB or smaller.");
          return;
        }
      }

      if (!shopIdentityProof) {
        setProofError("Please upload your shop identity proof.");
        setError("Please upload your shop identity proof.");
        return;
      }

      if (!ALLOWED_PROOF_TYPES.includes(shopIdentityProof.type)) {
        setProofError("Invalid shop identity proof format.");
        return;
      }

      if (shopIdentityProof.size > MAX_PROOF_SIZE) {
        setProofError("Shop identity proof must not exceed 5 MB.");
        return;
      }

      if (imageError || proofError) {
        setError("Please fix the file upload errors before continuing.");
        return;
      }

      setSaving(true);

      try {
        const details = {
          ownerName: ownerName.trim(),
          businessName,
          phone,
          address: [address, city, pincode].join(", "),
          city,
          pincode,
          lat: Number(form.latitude),
          lng: Number(form.longitude),
          category: categoryId,
          categoryName: category.title,
        };

        const formData = new FormData();
        formData.append("details", JSON.stringify(details));

        if (businessImage) {
          formData.append("businessImage", businessImage);
        }

        formData.append("shopIdentityProof", shopIdentityProof);

        const response = await fetch("/api/owner/business", {
          method: "POST",
          body: formData,
        });

        let result;

        try {
          result = await response.json();
        } catch {
          throw new Error("The server returned an invalid response.");
        }

        if (!response.ok || !result.success) {
          throw new Error(
            result.message || "Unable to save business details."
          );
        }

        sessionStorage.setItem(
          "zeriy-business-details",
          JSON.stringify({
            ...details,
            businessId: result.businessId,
            imageUrl: result.imageUrl || "",
            proofUrl: result.proofUrl || "",
            businessImageName: businessImage?.name || "",
            shopIdentityProofName: shopIdentityProof.name,
          })
        );

        router.push(result.nextRoute || category.nextRoute);
      } catch (err) {
        setError(err.message || "Unable to save business details.");
        setSaving(false);
      }
    },
    [
      category,
      categoryId,
      form,
      ownerName,
      router,
      isAuthorized,
      status,
      businessImage,
      shopIdentityProof,
      imageError,
      proofError,
      locationSelected,
      saving,
    ]
  );

  if (status === "loading" || !session?.user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoaderCircle size={32} className="animate-spin text-indigo-600" />
      </main>
    );
  }

  if (role !== "owner") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">
            Owner access required
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Sign in with an owner account to set up your business.
          </p>

          <button
            type="button"
            onClick={() => router.replace("/signin")}
            className="mt-5 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700"
          >
            Go to sign in
          </button>
        </div>
      </main>
    );
  }

  if (!category) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">
            Invalid business category
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Please return to the category selection page.
          </p>

          <button
            type="button"
            onClick={() => router.push("/owner/setup")}
            className="mt-5 rounded-xl bg-indigo-600 px-5 py-3 font-semibold text-white hover:bg-indigo-700"
          >
            Back to categories
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:py-12">
      <div className="mx-auto max-w-3xl">
        <button
          type="button"
          onClick={() => router.back()}
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-indigo-600"
        >
          <ArrowLeft size={18} />
          Back
        </button>

        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-gradient-to-br from-indigo-50 to-white px-6 py-8 sm:px-9">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/20">
              <Building2 size={24} />
            </div>

            <p className="text-sm font-semibold text-indigo-600">
              Business setup · Step 1
            </p>

            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {category.title}
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              {category.description}
            </p>

            <div className="mt-6 flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                1
              </span>

              <span className="h-1 flex-1 rounded-full bg-indigo-200" />

              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-500">
                2
              </span>

              <span className="h-1 flex-1 rounded-full bg-indigo-200" />

              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-500">
                3
              </span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-8 p-6 sm:p-9">
            {/* Basic information */}
            <section>
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
                <BriefcaseBusiness size={19} className="text-indigo-600" />
                Basic information
              </h2>

              <div className="grid gap-5 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700 sm:col-span-2">
                  {category.businessLabel} *

                  <div className="relative">
                    <Building2
                      size={18}
                      className="absolute left-3.5 top-5 text-slate-400"
                    />

                    <input
                      className={`${getInputClass(false)} pl-10`}
                      placeholder={`Enter ${category.businessLabel.toLowerCase()}`}
                      value={form.businessName}
                      onChange={(e) =>
                        updateField("businessName", e.target.value)
                      }
                      autoComplete="organization"
                      maxLength={120}
                      required
                    />
                  </div>
                </label>

                <label className="text-sm font-medium text-slate-700">
                  Owner name *

                  <div className="relative">
                    <UserRound
                      size={18}
                      className="absolute left-3.5 top-5 text-slate-400"
                    />

                    <input
                      className={`${getInputClass(false)} pl-10`}
                      placeholder="Full name"
                      value={ownerName}
                      readOnly
                      required
                    />
                  </div>
                </label>

                <label className="text-sm font-medium text-slate-700">
                  Contact number *

                  <div className="relative">
                    <Phone
                      size={18}
                      className={`absolute left-3.5 top-5.5 ${
                        isPhoneInvalid ? "text-red-500" : "text-slate-400"
                      }`}
                    />

                    <input
                      className={`${getInputClass(isPhoneInvalid)} pl-10`}
                      placeholder="10-digit mobile number"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      value={form.phone}
                      onChange={(e) =>
                        updateField("phone", e.target.value.replace(/\D/g, ""))
                      }
                      required
                    />
                  </div>

                  {isPhoneInvalid && (
                    <p className="mt-1.5 text-xs font-medium text-red-600">
                      {phoneTrimmed.length !== 10
                        ? "Mobile number must be exactly 10 digits."
                        : "Enter a valid Indian mobile number starting with 6–9."}
                    </p>
                  )}
                </label>
              </div>
            </section>

            {/* Upload 1: Business image */}
            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">
                Business image
                <span className="ml-2 text-sm font-normal text-slate-400">
                  (Optional)
                </span>
              </h2>

              <p className="mb-4 text-sm text-slate-500">
                Upload a photo of your business. JPG, PNG or WebP, up to 5 MB.
              </p>

              {businessImagePreview ? (
                <div
                  className={`overflow-hidden rounded-2xl border bg-white ${
                    imageError ? "border-red-500" : "border-slate-200"
                  }`}
                >
                  <div className="relative flex min-h-48 w-full items-center justify-center bg-slate-100 p-3 sm:p-5">
                    <img
                      src={businessImagePreview}
                      alt="Business image preview"
                      className="block h-auto max-h-64 max-w-full rounded-xl object-contain"
                    />

                    <button
                      type="button"
                      onClick={removeBusinessImage}
                      aria-label="Remove business image"
                      className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md transition hover:bg-red-50 hover:text-red-600"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="flex flex-col gap-3 border-t border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                        <ImagePlus size={20} />
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">
                          {businessImage?.name}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          {businessImage ? formatFileSize(businessImage.size) : ""}
                        </p>
                      </div>
                    </div>

                    <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700">
                      <ImagePlus size={17} />
                      Replace image

                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={handleImageChange}
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <label
                  className={`group flex min-h-52 w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-8 text-center transition ${
                    imageError
                      ? "border-red-500 bg-red-50/60 hover:bg-red-50"
                      : "border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/50"
                  }`}
                >
                  <div
                    className={`mb-4 flex h-14 w-14 items-center justify-center rounded-2xl transition group-hover:scale-105 ${
                      imageError
                        ? "bg-red-100 text-red-600"
                        : "bg-indigo-100 text-indigo-600"
                    }`}
                  >
                    <ImagePlus size={27} />
                  </div>

                  <p className="text-sm font-semibold text-slate-800">
                    Click to upload your business image
                  </p>

                  <p className="mt-2 text-xs text-slate-500">
                    JPG, PNG or WebP
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    Maximum file size: 5 MB
                  </p>

                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleImageChange}
                  />
                </label>
              )}

              {imageError && (
                <p className="mt-2 text-xs font-medium text-red-600">
                  {imageError}
                </p>
              )}
            </section>

            {/* Upload 2: Business identity proof */}
            <section>
              <h2 className="mb-2 text-base font-bold text-slate-900">
                Business Identity Proof
                <span className="ml-2 text-sm font-normal text-red-500">
                  *
                </span>
              </h2>

              <p className="mb-4 text-sm text-slate-500">
                Upload a shop registration certificate, trade licence, or other
                valid business identity document. PDF, JPG, PNG or WebP, up to 5 MB.
              </p>

              {shopIdentityProof ? (
                <div
                  className={`overflow-hidden rounded-2xl border bg-white ${
                    proofError ? "border-red-500" : "border-slate-200"
                  }`}
                >
                  {proofPreview ? (
                    <div className="relative flex min-h-40 w-full items-center justify-center bg-slate-100 p-3 sm:p-5">
                      <img
                        src={proofPreview}
                        alt="Business identity proof preview"
                        className="block h-auto max-h-56 max-w-full rounded-xl object-contain"
                      />

                      <button
                        type="button"
                        onClick={removeShopIdentityProof}
                        aria-label="Remove identity proof"
                        className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md transition hover:bg-red-50 hover:text-red-600"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-3 border-t border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                        {proofPreview ? (
                          <ImagePlus size={20} />
                        ) : (
                          <FileText size={21} />
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">
                          {shopIdentityProof.name}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          {formatFileSize(shopIdentityProof.size)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700">
                        <Plus size={16} />
                        Replace file

                        <input
                          type="file"
                          accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={handleProofChange}
                        />
                      </label>

                      {!proofPreview && (
                        <button
                          type="button"
                          onClick={removeShopIdentityProof}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
                        >
                          <X size={16} />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <label
                  className={`flex min-h-48 w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-8 text-center transition ${
                    proofError
                      ? "border-red-500 bg-red-50/60 hover:bg-red-50"
                      : "border-slate-300 bg-slate-50 hover:border-indigo-400 hover:bg-indigo-50/50"
                  }`}
                >
                  <div
                    className={`mb-3 flex h-14 w-14 items-center justify-center rounded-2xl ${
                      proofError
                        ? "bg-red-100 text-red-600"
                        : "bg-indigo-100 text-indigo-600"
                    }`}
                  >
                    <Plus size={26} />
                  </div>

                  <p className="text-sm font-semibold text-slate-800">
                    Upload shop identity proof
                  </p>

                  <p className="mt-2 text-xs text-slate-500">
                    PDF, JPG, PNG or WebP · Maximum 5 MB
                  </p>

                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleProofChange}
                  />
                </label>
              )}

              {proofError && (
                <p className="mt-2 text-xs font-medium text-red-600">
                  {proofError}
                </p>
              )}
            </section>

            {/* Business address */}
            <section>
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
                <MapPin size={19} className="text-indigo-600" />
                Business address
              </h2>

              <label className="text-sm font-medium text-slate-700">
                Full address *

                <div className="relative">
                  <MapPin
                    size={18}
                    className="absolute left-3.5 top-5 text-slate-400"
                  />

                  <textarea
                    className={`${getInputClass(false)} min-h-24 resize-y pl-10`}
                    placeholder="Building, street, area"
                    value={form.address}
                    onChange={(e) => updateField("address", e.target.value)}
                    autoComplete="street-address"
                    maxLength={500}
                    required
                  />
                </div>
              </label>

              <div className="mt-4 grid gap-5 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  City *

                  <input
                    className={getInputClass(false)}
                    placeholder="Enter city"
                    value={form.city}
                    onChange={(e) => updateField("city", e.target.value)}
                    autoComplete="address-level2"
                    maxLength={100}
                    required
                  />
                </label>

                <label className="text-sm font-medium text-slate-700">
                  PIN code *

                  <input
                    className={getInputClass(isPincodeInvalid)}
                    placeholder="6-digit PIN code"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    value={form.pincode}
                    onChange={(e) =>
                      updateField("pincode", e.target.value.replace(/\D/g, ""))
                    }
                    required
                  />

                  {isPincodeInvalid && (
                    <p className="mt-1.5 text-xs font-medium text-red-600">
                      PIN code must be exactly 6 digits.
                    </p>
                  )}
                </label>
              </div>
            </section>

            {/* Map location */}
            <section>
              <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
                <MapPinned size={19} className="text-indigo-600" />
                Pin your business on the map
              </h2>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <MapPin size={21} />
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">
                        Selected business location
                      </p>

                      <p className="mt-1 break-all font-mono text-xs text-slate-500">
                        {Number(form.latitude).toFixed(6)},{" "}
                        {Number(form.longitude).toFixed(6)}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        {locationSelected
                          ? form.address || "Location selected on map."
                          : "Default location: Jhargram, West Bengal. Select your actual business location."}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setError("");
                      setShowMapPicker(true);
                    }}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 active:scale-[0.99]"
                  >
                    <Pencil size={17} />
                    Select on map
                  </button>
                </div>
              </div>
            </section>

            {/* Missing fields hint */}
            {missingFields.length > 0 && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                <span className="font-semibold">Still needed:</span>{" "}
                {missingFields.join(", ")}
              </p>
            )}

            {/* Error */}
            {error && (
              <p
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600"
              >
                {error}
              </p>
            )}

            {/* Actions */}
            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:justify-between">
              <button
                type="button"
                disabled={saving}
                onClick={() => router.push("/owner/setup")}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <X size={17} />
                Close
              </button>

              <button
                type="submit"
                disabled={saving || status === "loading" || !isFormComplete}
                className={`inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  hasFieldError
                    ? "bg-red-600 text-white shadow-lg shadow-red-600/20 hover:bg-red-700"
                    : isFormComplete
                    ? "bg-indigo-600 text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-700"
                    : "cursor-not-allowed bg-slate-400 text-slate-700"
                }`}
              >
                {saving ? (
                  <>
                    <LoaderCircle size={18} className="animate-spin" />
                    Saving details...
                  </>
                ) : (
                  <>
                    Save & Continue
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </div>

            <p className="text-center text-xs text-slate-400">
              Your business details will be saved before continuing to the next
              setup step.
            </p>
          </form>
        </div>
      </div>

      {/* Map picker */}
      {showMapPicker && (
        <MapPicker
          key="business-location-picker"
          value={{
            latitude: form.latitude,
            longitude: form.longitude,
            address: form.address,
          }}
          onChange={handleMapChange}
          onClose={() => setShowMapPicker(false)}
        />
      )}
    </main>
  );
}

export default function BusinessDetailsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <LoaderCircle size={32} className="animate-spin text-indigo-600" />
        </main>
      }
    >
      <BusinessDetailsForm />
    </Suspense>
  );
}