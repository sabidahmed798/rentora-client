"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { CircleCheckIcon, ImageIcon, UploadIcon } from "lucide-react";
import { cn } from "cn";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useRouter } from "next/navigation";
import { getTokenFromClient } from "@/lib/getTokenFromClient";

const API_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";

const categories = [
  "Accessories",
  "Audio",
  "Computer Parts",
  "Computers",
  "Electronics",
  "Furniture",
  "Mobile",
  "Networking",
  "Office",
  "Storage",
  "Wearables",
];
const conditions = ["Like new", "Good", "Fair"];
const rentTypes = ["Daily", "Weekly", "Monthly"];

const labelClasses = "mb-1.5 block text-sm font-medium text-foreground";

const selectClasses =
  "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const cardClasses = "rounded-2xl border border-border bg-card p-6";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_DIMENSION = 1280;

type Preview = {
  name: string;
  category: string;
  location: string;
  rentType: string;
};

const emptyPreview: Preview = {
  name: "",
  category: "",
  location: "",
  rentType: "Daily",
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Image failed to load"));
    image.src = src;
  });
}

/**
 * Downscale the picked file and re-encode it as a JPEG data URL so the JSON
 * payload stays small enough for the server's body limit.
 */
async function fileToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);

  try {
    const image = await loadImage(objectUrl);

    const scale = Math.min(
      1,
      MAX_IMAGE_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not supported in this browser");

    // Flatten transparency onto white so photos don't turn black.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);

    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function SectionHeading({
  number,
  title,
  description,
}: {
  number: number;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
        {number}
      </span>

      <div>
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

function SegmentedControl({
  legend,
  name,
  options,
  defaultValue,
  onChange,
}: {
  legend: string;
  name: string;
  options: string[];
  defaultValue: string;
  onChange?: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className={labelClasses}>{legend}</legend>

      <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
        {options.map((option) => (
          <label
            key={option}
            className="cursor-pointer rounded-md px-3 py-2 text-center text-sm font-medium text-muted-foreground transition has-[:checked]:bg-primary has-[:checked]:text-primary-foreground"
          >
            <input
              type="radio"
              name={name}
              value={option}
              defaultChecked={option === defaultValue}
              className="sr-only"
              onChange={(event) => onChange?.(event.target.value)}
            />

            {option}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function AddEquipmentForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const [submitted, setSubmitted] = useState<Record<string, string> | null>(
    null,
  );

  const [preview, setPreview] = useState<Preview>(emptyPreview);

  const [imageDataUrl, setImageDataUrl] = useState("");
  const [imageProcessing, setImageProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleImageFile(file: File) {
    setImageError(null);

    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setImageError("Upload a JPG, PNG or WEBP image.");
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setImageError("That image is over the 5MB limit.");
      return;
    }

    try {
      setImageProcessing(true);
      setImageDataUrl(await fileToDataUrl(file));
    } catch {
      setImageError("That image couldn't be processed. Try another file.");
    } finally {
      setImageProcessing(false);
    }
  }

  function resetForm() {
    formRef.current?.reset();

    setPreview(emptyPreview);
    setImageDataUrl("");
    setImageProcessing(false);
    setIsDragging(false);
    setImageError(null);
    setError(null);
    setSubmitted(null);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (loading || imageProcessing) return;

    setError(null);

    const formData = new FormData(event.currentTarget);

    // Convert FormData into a normal JavaScript object
    const productData = Object.fromEntries(formData.entries());

    // The image lives in state as a base64 data URL, not as a form field.
    if (imageDataUrl) {
      productData.image = imageDataUrl;
    }

    try {
      setLoading(true);

      // The backend requires an owner JWT — attach it so the server can
      // stamp ownership from the verified identity, not the form.
      const token = await getTokenFromClient().catch(() => null);

      const response = await fetch(`${API_URL}/product`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(productData),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to create product");
      }

      console.log("Product saved successfully:", result);

      const submittedData: Record<string, string> = {};

      Object.entries(productData).forEach(([key, value]) => {
        submittedData[key] = typeof value === "string" ? value : value.name;
      });

      setSubmitted(submittedData);

      const name =
        typeof productData.name === "string" ? productData.name.trim() : "";

      toast.add({
        type: "success",
        title: "Equipment submitted",
        description: name
          ? `${name} is now pending admin approval.`
          : "Your listing is now pending admin approval.",
      });

      router.push("/dashboard/owner/my-equipment");
    } catch (err) {
      console.error("Product submission error:", err);

      const message =
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again.";

      setError(message);

      toast.add({
        type: "error",
        title: "Couldn't submit equipment",
        description: message,
      });
    } finally {
      setLoading(false);
    }
  }

  if (submitted) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-border bg-card p-8 text-center">
        <CircleCheckIcon
          aria-hidden
          className="mx-auto size-10 text-emerald-600"
        />

        <h2 className="mt-4 text-xl font-semibold text-foreground">
          Your equipment has been submitted
        </h2>

        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
          New listings start as{" "}
          <span className="font-medium text-foreground">Pending</span> until an
          admin approves them. You can track their status from your dashboard.
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/dashboard/owner/my-equipment"
            className={buttonVariants({ size: "lg" })}
          >
            View my equipment
          </Link>

          <Button variant="outline" size="lg" onClick={resetForm}>
            Add another item
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]"
    >
      {/* Basic Information */}

      <div className="space-y-6">
        <section className={cardClasses}>
          <SectionHeading
            number={1}
            title="Basic information"
            description="Tell renters what you are offering."
          />

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="name" className={labelClasses}>
                Equipment name
              </label>

              <Input
                id="name"
                name="name"
                required
                placeholder="e.g. Mini Excavator 1.8t"
                value={preview.name}
                onChange={(event) =>
                  setPreview((current) => ({
                    ...current,
                    name: event.target.value,
                  }))
                }
              />
            </div>

            <div>
              <label htmlFor="category" className={labelClasses}>
                Category
              </label>

              <select
                id="category"
                name="category"
                required
                defaultValue=""
                className={selectClasses}
                onChange={(event) =>
                  setPreview((current) => ({
                    ...current,
                    category: event.target.value,
                  }))
                }
              >
                <option value="" disabled>
                  Select category
                </option>

                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="brand" className={labelClasses}>
                Brand
              </label>

              <Input id="brand" name="brand" placeholder="e.g. Kubota" />
            </div>

            <div>
              <label htmlFor="model" className={labelClasses}>
                Model
              </label>

              <Input id="model" name="model" placeholder="e.g. KX030-4" />
            </div>

            <div className="sm:col-span-2">
              <SegmentedControl
                legend="Equipment condition"
                name="condition"
                options={conditions}
                defaultValue="Good"
              />
            </div>
          </div>
        </section>

        {/* Pricing */}

        <section className={cardClasses}>
          <SectionHeading
            number={2}
            title="Pricing and availability"
            description="Set your rates and how many units you can rent."
          />

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="price" className={labelClasses}>
                Rental price
              </label>

              <div className="relative">
                <span
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground"
                >
                  $
                </span>

                <Input
                  id="price"
                  name="price"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  placeholder="0.00"
                  className="pl-7"
                />
              </div>
            </div>

            <div>
              <label htmlFor="quantity" className={labelClasses}>
                Available quantity
              </label>

              <Input
                id="quantity"
                name="quantity"
                type="number"
                min="1"
                required
                defaultValue={1}
              />
            </div>

            <div className="sm:col-span-2">
              <SegmentedControl
                legend="Rent type"
                name="rentType"
                options={rentTypes}
                defaultValue="Daily"
                onChange={(value) =>
                  setPreview((current) => ({
                    ...current,
                    rentType: value,
                  }))
                }
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="location" className={labelClasses}>
                Location
              </label>

              <Input
                id="location"
                name="location"
                required
                placeholder="e.g. City, area"
                value={preview.location}
                onChange={(event) =>
                  setPreview((current) => ({
                    ...current,
                    location: event.target.value,
                  }))
                }
              />
            </div>
          </div>
        </section>

        {/* Description */}

        <section className={cardClasses}>
          <SectionHeading
            number={3}
            title="Description and terms"
            description="Share details, condition and rental rules."
          />

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor="description" className={labelClasses}>
                Description
              </label>

              <Textarea
                id="description"
                name="description"
                required
                rows={5}
                placeholder="What is it, what is included, how is it used?"
              />
            </div>

            <div>
              <label htmlFor="terms" className={labelClasses}>
                Rental terms and conditions
              </label>

              <Textarea
                id="terms"
                name="terms"
                rows={5}
                placeholder="Deposit, damage policy, return time"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Image and Preview */}

      <aside className="space-y-6 lg:sticky lg:top-6">
        <section className={cardClasses}>
          <h2 className="mb-4 text-sm font-semibold text-foreground">
            Equipment image
          </h2>

          <div
            role="button"
            tabIndex={0}
            aria-label={
              imageDataUrl ? "Change equipment image" : "Upload equipment image"
            }
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(event) => {
              const next = event.relatedTarget;
              if (next instanceof Node && event.currentTarget.contains(next)) {
                return;
              }
              setIsDragging(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);

              const file = event.dataTransfer.files?.[0];
              if (file) void handleImageFile(file);
            }}
            className={cn(
              "group relative flex h-32 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-lg border-2 border-dashed px-4 text-center transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
              isDragging
                ? "border-primary bg-primary/10"
                : "border-primary/30 bg-primary/5 hover:border-primary/50 hover:bg-primary/10",
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleImageFile(file);
                event.target.value = "";
              }}
            />

            {imageProcessing ? (
              <span className="text-sm font-medium text-muted-foreground">
                Processing image…
              </span>
            ) : imageDataUrl ? (
              <>
                <img
                  src={imageDataUrl}
                  alt="Selected equipment"
                  className="absolute inset-0 size-full object-cover"
                />

                <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-sm font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                  Change image
                </span>
              </>
            ) : (
              <>
                <UploadIcon aria-hidden className="size-5 text-primary" />

                <span className="mt-1.5 text-sm font-medium text-foreground">
                  Click to upload image
                </span>

                <span className="mt-0.5 text-xs text-muted-foreground">
                  JPG, PNG or WEBP under 5MB
                </span>
              </>
            )}
          </div>

          {imageError && (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {imageError}
            </p>
          )}
        </section>

        <section className={cardClasses}>
          <p className="mb-3 text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            Listing preview
          </p>

          <div className="overflow-hidden rounded-xl border border-border">
            <div className="relative flex aspect-[16/9] items-center justify-center bg-primary/10">
              {imageDataUrl ? (
                <img
                  src={imageDataUrl}
                  alt="Listing preview"
                  className="absolute inset-0 size-full object-cover"
                />
              ) : (
                <ImageIcon aria-hidden className="size-8 text-primary" />
              )}
            </div>

            <div className="p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-md bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground">
                  {preview.category || "Category"}
                </span>

                <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                  Pending
                </span>
              </div>

              <p className="mt-2 truncate text-sm font-semibold text-foreground">
                {preview.name || "Equipment name"}
              </p>

              <p className="truncate text-xs text-muted-foreground">
                {preview.location || "Location"} · {preview.rentType}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
            New listings start as <span className="font-semibold">Pending</span>{" "}
            until an admin approves them.
          </div>

          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

          <Button
            type="submit"
            size="lg"
            disabled={loading || imageProcessing}
            className="mt-4 h-11 w-full px-6"
          >
            {loading ? "Submitting..." : "Submit for approval"}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="lg"
            className="mt-2 h-11 w-full"
            onClick={resetForm}
            disabled={loading}
          >
            Cancel
          </Button>
        </section>
      </aside>
    </form>
  );
}
