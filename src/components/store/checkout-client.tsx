"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Script from "next/script";
import { CheckCircle2, CreditCard, Loader2, Lock, ShieldCheck, Truck } from "lucide-react";
import { useCallback, useMemo, useRef, useState } from "react";
import { useCart } from "@/components/store/cart-provider";
import { Button } from "@/components/ui/button";
import { formatShortInrFromPaise } from "@/lib/catalog";
import type { AddressDto } from "@/services/address.service";
import type { CartDto } from "@/services/cart.service";

interface RazorpaySuccessResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (res: { error?: { description?: string } }) => void) => void;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: { name: string; email: string; contact: string };
  theme: { color: string };
  handler: (response: RazorpaySuccessResponse) => void;
  modal?: { ondismiss?: () => void };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

interface CheckoutClientProps {
  initialCart: CartDto;
  savedAddresses: AddressDto[];
  user: {
    name: string;
    email: string;
  };
  codPolicy: {
    enabled: boolean;
    checkoutEnabled: boolean;
    maxPaise: number;
    maxFormatted: string;
    otpTtlMinutes: number;
    otpMaxAttempts: number;
  };
}

function generateClientIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `chk_${crypto.randomUUID().replace(/-/g, "")}`;
  }
  return `chk_${Date.now()}_${Math.random().toString(36).slice(2, 18)}`;
}

export function CheckoutClient({
  initialCart,
  savedAddresses,
  user,
  codPolicy,
}: CheckoutClientProps) {
  const router = useRouter();
  const { refreshCart } = useCart();

  const [addresses, setAddresses] = useState<AddressDto[]>(savedAddresses);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    savedAddresses.find((a) => a.isDefault)?.id ?? savedAddresses[0]?.id ?? "new",
  );

  // New address fields
  const [fullName, setFullName] = useState(user.name);
  const [phone, setPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [landmark, setLandmark] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [saveNewAddress, setSaveNewAddress] = useState(true);
  const [notes, setNotes] = useState("");

  const [paymentMethod, setPaymentMethod] = useState<"ONLINE" | "COD">("ONLINE");
  const [razorpayLoaded, setRazorpayLoaded] = useState(false);

  // COD OTP state
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [codVerificationToken, setCodVerificationToken] = useState<string | null>(null);
  const [verifiedPhoneLabel, setVerifiedPhoneLabel] = useState<string | null>(null);
  const [otpBusy, setOtpBusy] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Stable Idempotency-Key per checkout intent so retries never duplicate orders.
  const idempotencyKeyRef = useRef<string>(generateClientIdempotencyKey());
  const rotateIdempotencyKey = useCallback(() => {
    idempotencyKeyRef.current = generateClientIdempotencyKey();
  }, []);

  const codEligible = codPolicy.enabled && initialCart.totalPaise <= codPolicy.maxPaise;

  const activePhone = useMemo(() => {
    if (selectedAddressId !== "new") {
      return addresses.find((a) => a.id === selectedAddressId)?.phone ?? "";
    }
    return phone;
  }, [selectedAddressId, addresses, phone]);

  function resetCodVerification() {
    setOtpSentTo(null);
    setOtpCode("");
    setCodVerificationToken(null);
    setVerifiedPhoneLabel(null);
  }

  function buildAddressPayload() {
    if (selectedAddressId !== "new") {
      return { addressId: selectedAddressId };
    }
    return {
      address: {
        fullName: fullName.trim(),
        phone: phone.trim(),
        line1: line1.trim(),
        ...(line2.trim() ? { line2: line2.trim() } : {}),
        ...(landmark.trim() ? { landmark: landmark.trim() } : {}),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
      },
    };
  }

  async function maybePersistNewAddress(): Promise<{ addressId?: string }> {
    if (selectedAddressId !== "new" || !saveNewAddress) {
      return {};
    }
    const response = await fetch("/api/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: fullName.trim(),
        phone: phone.trim(),
        line1: line1.trim(),
        ...(line2.trim() ? { line2: line2.trim() } : {}),
        ...(landmark.trim() ? { landmark: landmark.trim() } : {}),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
        isDefault: addresses.length === 0,
      }),
    });
    if (!response.ok) {
      const json = (await response.json()) as { error?: { message?: string } };
      throw new Error(json.error?.message ?? "Please review your shipping address.");
    }
    const data = (await response.json()) as { address: AddressDto };
    setAddresses((prev) => [data.address, ...prev]);
    setSelectedAddressId(data.address.id);
    return { addressId: data.address.id };
  }

  async function handleSendCodOtp() {
    setError(null);
    setStatusMessage(null);
    if (!activePhone.trim()) {
      setError("Enter a valid 10-digit Indian mobile number to receive your COD OTP.");
      return;
    }

    setOtpBusy(true);
    try {
      const res = await fetch("/api/checkout/cod/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: activePhone.trim() }),
      });
      const json = (await res.json()) as {
        maskedPhone?: string;
        error?: { message?: string };
      };
      if (!res.ok) {
        setError(json.error?.message ?? "Could not send verification OTP.");
        return;
      }
      setOtpSentTo(json.maskedPhone ?? activePhone);
      setCodVerificationToken(null);
      setStatusMessage(
        `6-digit OTP sent to ${json.maskedPhone ?? "your mobile number"}. Valid for ${codPolicy.otpTtlMinutes} minutes.`,
      );
    } catch {
      setError("Network error while sending OTP. Please retry.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function handleVerifyCodOtp() {
    setError(null);
    setStatusMessage(null);
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError("Enter the 6-digit OTP code.");
      return;
    }

    setOtpBusy(true);
    try {
      const res = await fetch("/api/checkout/cod/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: activePhone.trim(), otp: otpCode.trim() }),
      });
      const json = (await res.json()) as {
        codVerificationToken?: string;
        verifiedPhone?: string;
        error?: { message?: string };
      };
      if (!res.ok || !json.codVerificationToken) {
        setError(json.error?.message ?? "OTP verification failed.");
        return;
      }
      setCodVerificationToken(json.codVerificationToken);
      setVerifiedPhoneLabel(json.verifiedPhone ?? activePhone);
      setStatusMessage("Mobile number verified for Cash on Delivery.");
    } catch {
      setError("Network error while verifying OTP.");
    } finally {
      setOtpBusy(false);
    }
  }

  async function handleSubmitOnlineCheckout() {
    let addressPayload = buildAddressPayload();
    if (selectedAddressId === "new" && saveNewAddress) {
      const saved = await maybePersistNewAddress();
      if (saved.addressId) {
        addressPayload = { addressId: saved.addressId };
      }
    }

    const res = await fetch("/api/checkout/razorpay/order", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKeyRef.current,
      },
      body: JSON.stringify({
        ...addressPayload,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      }),
    });

    const json = (await res.json()) as {
      order?: { orderNumber: string };
      razorpay?: { keyId: string; orderId: string; amountPaise: number; currency: string };
      error?: { message?: string };
    };
    if (!res.ok || !json.order || !json.razorpay) {
      throw new Error(json.error?.message ?? "Could not initialize online payment.");
    }

    if (!razorpayLoaded || !window.Razorpay) {
      throw new Error(
        "Razorpay checkout script is still loading. Please wait a second and try again.",
      );
    }

    const orderNumber = json.order.orderNumber;
    const rzp = new window.Razorpay({
      key: json.razorpay.keyId,
      amount: json.razorpay.amountPaise,
      currency: json.razorpay.currency,
      name: "Horology House",
      description: `Order ${orderNumber}`,
      order_id: json.razorpay.orderId,
      prefill: {
        name:
          selectedAddressId !== "new"
            ? (addresses.find((a) => a.id === selectedAddressId)?.fullName ?? user.name)
            : fullName,
        email: user.email,
        contact: activePhone.replace(/\D/g, "").slice(-10),
      },
      theme: { color: "#111111" },
      modal: {
        ondismiss: () => {
          setSubmitting(false);
          setStatusMessage(
            "Payment window closed before completion. You may retry safely without creating a duplicate order.",
          );
        },
      },
      handler: (paymentResult: RazorpaySuccessResponse) => {
        void (async () => {
          setStatusMessage("Verifying payment signature...");
          try {
            const verifyRes = await fetch("/api/payments/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpayOrderId: paymentResult.razorpay_order_id,
                razorpayPaymentId: paymentResult.razorpay_payment_id,
                razorpaySignature: paymentResult.razorpay_signature,
              }),
            });
            const verifyJson = (await verifyRes.json()) as {
              order?: { orderNumber: string };
              error?: { message?: string };
            };
            if (!verifyRes.ok || !verifyJson.order) {
              setError(
                verifyJson.error?.message ??
                  "Payment verification is still processing. Check your orders page shortly.",
              );
              setSubmitting(false);
              return;
            }
            await refreshCart();
            rotateIdempotencyKey();
            router.push(`/account/orders/${verifyJson.order.orderNumber}?placed=1`);
            router.refresh();
          } catch {
            setError(
              "Connection dropped during verification. Your payment webhook will confirm the order automatically.",
            );
            setSubmitting(false);
          }
        })();
      },
    });

    rzp.on("payment.failed", (failure) => {
      setSubmitting(false);
      setError(
        failure.error?.description ?? "Payment failed. Please retry or choose another method.",
      );
    });
    rzp.open();
  }

  async function handleSubmitCodCheckout() {
    if (!codVerificationToken) {
      throw new Error("Please verify your mobile number via OTP before placing a COD order.");
    }

    let addressPayload = buildAddressPayload();
    if (selectedAddressId === "new" && saveNewAddress) {
      const saved = await maybePersistNewAddress();
      if (saved.addressId) {
        addressPayload = { addressId: saved.addressId };
      }
    }

    const res = await fetch("/api/checkout/cod/place-order", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKeyRef.current,
      },
      body: JSON.stringify({
        ...addressPayload,
        codVerificationToken,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      }),
    });

    const json = (await res.json()) as {
      order?: { orderNumber: string };
      error?: { message?: string };
    };
    if (!res.ok || !json.order) {
      throw new Error(json.error?.message ?? "Could not place COD order.");
    }

    await refreshCart();
    rotateIdempotencyKey();
    router.push(`/account/orders/${json.order.orderNumber}?placed=1`);
    router.refresh();
  }

  async function handlePlaceOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    setError(null);
    setStatusMessage(null);
    setSubmitting(true);

    try {
      if (paymentMethod === "ONLINE") {
        await handleSubmitOnlineCheckout();
      } else {
        await handleSubmitCodCheckout();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to process checkout.");
      setSubmitting(false);
    }
  }

  return (
    <>
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
        onLoad={() => setRazorpayLoaded(true)}
      />

      <form
        onSubmit={(e) => void handlePlaceOrder(e)}
        className="grid grid-cols-1 gap-8 lg:grid-cols-12"
      >
        <div className="space-y-6 lg:col-span-7">
          {error && (
            <div
              role="alert"
              className="rounded-sm border border-foreground/30 bg-muted px-4 py-3 text-xs leading-relaxed text-foreground"
            >
              {error}
            </div>
          )}

          {statusMessage && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-sm border border-accent/60 bg-card px-4 py-3 text-xs leading-relaxed text-foreground"
            >
              <CheckCircle2
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text"
                aria-hidden="true"
              />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* Step 1: Delivery Address */}
          <section className="rounded-sm border border-border bg-card p-6">
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
              1. Delivery Address
            </h2>

            {addresses.length > 0 && (
              <div className="mt-4 space-y-2.5">
                {addresses.map((addr) => {
                  const selected = selectedAddressId === addr.id;
                  return (
                    <label
                      key={addr.id}
                      className={`flex cursor-pointer items-start gap-3 rounded-sm border p-4 text-xs transition-colors ${
                        selected ? "border-foreground bg-background" : "border-border bg-card"
                      }`}
                    >
                      <input
                        type="radio"
                        name="shippingAddress"
                        checked={selected}
                        onChange={() => {
                          setSelectedAddressId(addr.id);
                          resetCodVerification();
                          rotateIdempotencyKey();
                        }}
                        className="mt-0.5 accent-[#111111]"
                      />
                      <div className="space-y-0.5">
                        <p className="font-medium text-foreground">
                          {addr.fullName}
                          {addr.label ? ` · ${addr.label}` : ""}
                        </p>
                        <p className="text-muted-foreground">
                          {addr.line1}
                          {addr.line2 ? `, ${addr.line2}` : ""}
                        </p>
                        <p className="text-muted-foreground">
                          {addr.city}, {addr.state} &ndash; {addr.postalCode}
                        </p>
                        <p className="text-muted-foreground tabular-nums">{addr.phone}</p>
                      </div>
                    </label>
                  );
                })}

                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-sm border px-4 py-3 text-xs ${
                    selectedAddressId === "new"
                      ? "border-foreground bg-background"
                      : "border-border bg-card"
                  }`}
                >
                  <input
                    type="radio"
                    name="shippingAddress"
                    checked={selectedAddressId === "new"}
                    onChange={() => {
                      setSelectedAddressId("new");
                      resetCodVerification();
                      rotateIdempotencyKey();
                    }}
                    className="accent-[#111111]"
                  />
                  <span className="font-medium text-foreground">Deliver to a new address</span>
                </label>
              </div>
            )}

            {selectedAddressId === "new" && (
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="chk-fullname"
                    className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
                  >
                    Full Name
                  </label>
                  <input
                    id="chk-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground focus:border-foreground focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="chk-phone"
                    className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
                  >
                    Mobile Number (India)
                  </label>
                  <input
                    id="chk-phone"
                    type="tel"
                    required
                    placeholder="9876543210"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      resetCodVerification();
                    }}
                    className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="chk-line1"
                    className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
                  >
                    Street Address / House No.
                  </label>
                  <input
                    id="chk-line1"
                    type="text"
                    required
                    value={line1}
                    onChange={(e) => setLine1(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground focus:border-foreground focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="chk-line2"
                    className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
                  >
                    Apartment / Suite (Optional)
                  </label>
                  <input
                    id="chk-line2"
                    type="text"
                    value={line2}
                    onChange={(e) => setLine2(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground focus:border-foreground focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="chk-landmark"
                    className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
                  >
                    Landmark (Optional)
                  </label>
                  <input
                    id="chk-landmark"
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground focus:border-foreground focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="chk-city"
                    className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
                  >
                    City
                  </label>
                  <input
                    id="chk-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground focus:border-foreground focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="chk-state"
                    className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
                  >
                    State
                  </label>
                  <input
                    id="chk-state"
                    type="text"
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground focus:border-foreground focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="chk-pincode"
                    className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
                  >
                    Pincode (6 digits)
                  </label>
                  <input
                    id="chk-pincode"
                    type="text"
                    required
                    inputMode="numeric"
                    pattern="[1-9][0-9]{5}"
                    maxLength={6}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    className="mt-1.5 h-10 w-full rounded-sm border border-border bg-background px-3 text-sm text-foreground tabular-nums focus:border-foreground focus:outline-none"
                  />
                </div>
                <label className="flex items-center gap-2 self-end pb-2.5 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={saveNewAddress}
                    onChange={(e) => setSaveNewAddress(e.target.checked)}
                    className="accent-[#111111]"
                  />
                  Save address to my account
                </label>
              </div>
            )}

            <div className="mt-5 border-t border-border pt-4">
              <label
                htmlFor="chk-notes"
                className="block text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase"
              >
                Delivery Instructions (Optional)
              </label>
              <textarea
                id="chk-notes"
                rows={2}
                maxLength={400}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Preferred delivery window or gate instructions"
                className="mt-1.5 w-full rounded-sm border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
              />
            </div>
          </section>

          {/* Step 2: Payment Method */}
          <section className="rounded-sm border border-border bg-card p-6">
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
              2. Payment Method
            </h2>

            <div className="mt-4 space-y-3">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-sm border p-4 transition-colors ${
                  paymentMethod === "ONLINE"
                    ? "border-foreground bg-background"
                    : "border-border bg-card"
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === "ONLINE"}
                  onChange={() => {
                    setPaymentMethod("ONLINE");
                    rotateIdempotencyKey();
                  }}
                  className="mt-1 accent-[#111111]"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-foreground" aria-hidden="true" />
                    <span className="text-xs font-medium text-foreground">
                      Online Payment (UPI, Card, Netbanking)
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    Processed securely via Razorpay with server-side HMAC-SHA256 signature
                    verification and webhook reconciliation.
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 rounded-sm border p-4 transition-colors ${
                  !codEligible
                    ? "cursor-not-allowed border-border bg-muted/40 opacity-75"
                    : paymentMethod === "COD"
                      ? "cursor-pointer border-foreground bg-background"
                      : "cursor-pointer border-border bg-card"
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  disabled={!codEligible}
                  checked={paymentMethod === "COD"}
                  onChange={() => {
                    setPaymentMethod("COD");
                    rotateIdempotencyKey();
                  }}
                  className="mt-1 accent-[#111111]"
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <Truck className="h-4 w-4 text-foreground" aria-hidden="true" />
                    <span className="text-xs font-medium text-foreground">
                      Cash on Delivery (COD)
                    </span>
                  </div>
                  {codEligible ? (
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      Requires 6-digit SMS OTP verification (5-minute validity, max{" "}
                      {codPolicy.otpMaxAttempts} attempts). Available up to {codPolicy.maxFormatted}
                      .
                    </p>
                  ) : !codPolicy.enabled ? (
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      Cash on Delivery is temporarily unavailable. Please complete your order via
                      Online Payment.
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      Unavailable for orders above {codPolicy.maxFormatted}. Please complete this
                      high-value timepiece order via Online Payment.
                    </p>
                  )}
                </div>
              </label>
            </div>

            {paymentMethod === "COD" && codEligible && (
              <div className="mt-4 rounded-sm border border-border bg-background p-4">
                <p className="text-[11px] font-medium tracking-[0.12em] text-foreground uppercase">
                  COD Mobile OTP Verification
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  We will send a 6-digit verification code to{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {activePhone || "your delivery phone number"}
                  </span>
                  .
                </p>

                {codVerificationToken ? (
                  <div className="mt-3 flex items-center gap-2 text-xs text-foreground">
                    <CheckCircle2 className="h-4 w-4 text-accent-text" aria-hidden="true" />
                    <span>Verified ({verifiedPhoneLabel})</span>
                  </div>
                ) : (
                  <div className="mt-3 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={otpBusy}
                        onClick={() => void handleSendCodOtp()}
                      >
                        {otpBusy ? "Sending..." : otpSentTo ? "Resend OTP" : "Send 6-Digit OTP"}
                      </Button>
                    </div>
                    {otpSentTo && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          aria-label="Enter 6-digit COD OTP"
                          placeholder="Enter 6-digit OTP"
                          value={otpCode}
                          onChange={(e) =>
                            setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                          }
                          className="h-9 w-40 rounded-sm border border-border bg-card px-3 text-sm tracking-[0.2em] text-foreground tabular-nums focus:border-foreground focus:outline-none"
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={otpBusy || otpCode.length !== 6}
                          onClick={() => void handleVerifyCodOtp()}
                        >
                          Verify OTP
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Order Summary */}
        <aside className="lg:col-span-5">
          <div className="sticky top-20 rounded-sm border border-border bg-card p-6">
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.16em] text-foreground uppercase">
              Server-Verified Summary ({initialCart.itemCount})
            </h2>

            <ul className="mt-4 divide-y divide-border">
              {initialCart.items.map((item) => (
                <li key={item.id} className="flex gap-3 py-3 first:pt-0">
                  <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-sm border border-border bg-studio">
                    <Image
                      src={item.thumbnailUrl}
                      alt={item.thumbnailAlt}
                      fill
                      sizes="56px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                      {item.brand}
                    </p>
                    <p className="font-serif text-sm text-foreground">{item.name}</p>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      Qty {item.quantity} &times; {formatShortInrFromPaise(item.unitPricePaise)}
                    </p>
                  </div>
                  <p className="text-xs font-medium text-foreground tabular-nums">
                    {formatShortInrFromPaise(item.lineTotalPaise)}
                  </p>
                </li>
              ))}
            </ul>

            <dl className="mt-4 space-y-2 border-t border-border pt-4 text-xs">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Subtotal (incl. GST)</dt>
                <dd className="text-foreground tabular-nums">
                  {formatShortInrFromPaise(initialCart.subtotalPaise)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Included GST (18%)</dt>
                <dd className="text-foreground tabular-nums">
                  {formatShortInrFromPaise(initialCart.taxIncludedPaise)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Insured Courier</dt>
                <dd className="text-foreground">Complimentary</dd>
              </div>
              <div className="flex justify-between border-t border-border pt-3 text-sm font-medium text-foreground">
                <dt>Authoritative Total</dt>
                <dd className="tabular-nums">{formatShortInrFromPaise(initialCart.totalPaise)}</dd>
              </div>
            </dl>

            <Button
              type="submit"
              size="lg"
              disabled={submitting || (paymentMethod === "COD" && !codVerificationToken)}
              className="mt-6 w-full"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Processing...
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  {paymentMethod === "ONLINE"
                    ? `Pay ${formatShortInrFromPaise(initialCart.totalPaise)}`
                    : "Confirm COD Order"}
                </>
              )}
            </Button>

            <div className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
              <span>Prices and stock are re-verified atomically by our server at placement.</span>
            </div>

            <Link
              href="/watches"
              className="mt-3 block text-center text-[11px] text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Continue Browsing
            </Link>
          </div>
        </aside>
      </form>
    </>
  );
}
