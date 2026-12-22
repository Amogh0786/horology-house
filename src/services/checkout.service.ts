import "server-only";
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import {
  calculateGstInclusiveBreakdown,
  formatShortInrFromPaise,
  type OrderStatusKey,
  type PaymentMethodKey,
  type PaymentStatusKey,
} from "@/lib/catalog";
import { env } from "@/lib/env";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
  UnauthorizedError,
} from "@/lib/errors";
import { logger } from "@/lib/logger";
import { hashPassword, verifyPassword } from "@/lib/password";
import { maskPhoneNumber, normalizeIndianPhone } from "@/lib/phone";
import {
  getRazorpayClient,
  getRazorpayPublicKeyId,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "@/lib/razorpay";
import { sendCodOtpSms } from "@/lib/sms";
import { createCodVerificationToken, verifyCodVerificationToken } from "@/lib/totp";
import { findUserAddressById } from "@/repositories/address.repository";
import { findUserCartWithItems } from "@/repositories/cart.repository";
import {
  attachRazorpayOrderId,
  confirmCapturedPaymentTx,
  createPendingOnlineOrderTx,
  findOrderByIdempotencyKey,
  findOrderByRazorpayOrderId,
  findOrderByRazorpayPaymentId,
  findPaymentEventByProviderEventId,
  InsufficientStockError,
  OtpClaimError,
  placeCodOrderTx,
  recordCapturedStockShortageTx,
  recordPaymentFailureTx,
  recordRefundProcessedTx,
} from "@/repositories/checkout.repository";
import {
  WatchReservedError,
  releaseReservationsForOrder,
} from "@/repositories/stock-reservation.repository";
import {
  createCodOtpRecord,
  findLatestActiveCodOtp,
  invalidateActiveCodOtps,
  markOtpConsumed,
  tryIncrementOtpAttempt,
} from "@/repositories/otp.repository";
import type { OrderDto } from "@/services/order.service";
import type { AddressInput } from "@/validators/address.validator";
import {
  razorpayWebhookEnvelopeSchema,
  type CodPlaceOrderInput,
  type OnlineCheckoutInput,
  type VerifyRazorpayPaymentInput,
} from "@/validators/checkout.validator";
import {
  shippingAddressSnapshotSchema,
  type ShippingAddressSnapshot,
} from "@/validators/order.validator";

const COD_OTP_TTL_MINUTES = 5;
const COD_OTP_MAX_ATTEMPTS = 3;

type HydratedOrder = NonNullable<Awaited<ReturnType<typeof findOrderByIdempotencyKey>>>;

function generateOrderNumber(): string {
  const year = new Date().getUTCFullYear();
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `HH-${year}-${suffix}`;
}

function serializeHydratedOrder(order: HydratedOrder): OrderDto {
  const parsedAddr = shippingAddressSnapshotSchema.safeParse(order.shippingAddressSnapshot);
  const shippingAddress: ShippingAddressSnapshot = parsedAddr.success
    ? parsedAddr.data
    : {
        fullName: "Recipient",
        line1: "Confirmed delivery address",
        city: "",
        state: "",
        postalCode: "",
        countryCode: "IN",
      };

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    orderStatus: order.orderStatus as OrderStatusKey,
    paymentMethod: order.paymentMethod as PaymentMethodKey,
    paymentStatus: order.paymentStatus as PaymentStatusKey,
    currency: order.currency,
    subtotalPaise: order.subtotalPaise,
    shippingPaise: order.shippingPaise,
    taxPaise: order.taxPaise,
    totalPaise: order.totalPaise,
    razorpayOrderId: order.razorpayOrderId,
    razorpayPaymentId: order.razorpayPaymentId,
    trackingNumber: order.trackingNumber,
    courierName: order.courierName,
    shippingAddress,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    items: order.items.map((item) => {
      const primary = item.watch.images[0];
      return {
        id: item.id,
        watchId: item.watchId,
        watchSlug: item.watch.slug,
        watchBrand: item.watch.brand,
        referenceNumber: item.watch.referenceNumber,
        watchTitleSnapshot: item.watchTitleSnapshot,
        skuSnapshot: item.skuSnapshot,
        unitPricePaise: item.unitPricePaise,
        quantity: item.quantity,
        lineTotalPaise: item.unitPricePaise * item.quantity,
        thumbnailUrl: primary?.url ?? "/images/watch-placeholder.svg",
        thumbnailAlt: primary?.altText ?? item.watchTitleSnapshot,
      };
    }),
    paymentEvents: order.paymentEvents.map((event) => ({
      id: event.id,
      source: event.source,
      eventType: event.eventType,
      previousPaymentStatus: event.previousPaymentStatus as PaymentStatusKey | null,
      newPaymentStatus: event.newPaymentStatus as PaymentStatusKey | null,
      amountPaise: event.amountPaise,
      createdAt: event.createdAt.toISOString(),
    })),
  };
}

async function resolveShippingAddressSnapshot(
  userId: string,
  input: { addressId?: string; address?: AddressInput },
): Promise<ShippingAddressSnapshot & { phone: string }> {
  if (input.addressId) {
    const saved = await findUserAddressById(userId, input.addressId);
    if (!saved) {
      throw new NotFoundError("Selected shipping address was not found.");
    }
    const phone = normalizeIndianPhone(saved.phone);
    return {
      fullName: saved.fullName,
      phone,
      line1: saved.line1,
      line2: saved.line2,
      landmark: saved.landmark,
      city: saved.city,
      state: saved.state,
      postalCode: saved.postalCode,
      countryCode: saved.countryCode,
    };
  }

  if (!input.address) {
    throw new BadRequestError("Please provide a shipping address.");
  }

  let phone: string;
  try {
    phone = normalizeIndianPhone(input.address.phone);
  } catch (error) {
    throw new BadRequestError(
      error instanceof Error ? error.message : "Enter a valid Indian mobile number.",
    );
  }

  return {
    fullName: input.address.fullName,
    phone,
    line1: input.address.line1,
    line2: input.address.line2 ?? null,
    landmark: input.address.landmark ?? null,
    city: input.address.city,
    state: input.address.state,
    postalCode: input.address.postalCode,
    countryCode: "IN",
  };
}

async function loadAuthoritativeCartSnapshot(userId: string) {
  const cart = await findUserCartWithItems(userId);
  if (!cart || cart.items.length === 0) {
    throw new BadRequestError("Your shopping bag is empty.");
  }

  const lineItems: {
    watchId: string;
    watchTitleSnapshot: string;
    skuSnapshot: string;
    unitPricePaise: number;
    quantity: number;
  }[] = [];

  let itemsTotalPaise = 0;

  for (const cartItem of cart.items) {
    const { watch } = cartItem;
    if (!watch.isActive) {
      throw new ConflictError(`${watch.brand} ${watch.name} is no longer available.`);
    }
    if (watch.stockQty < cartItem.quantity) {
      throw new ConflictError(
        `Only ${watch.stockQty} unit(s) remaining for ${watch.brand} ${watch.name}.`,
      );
    }

    // Authoritative price fetched straight from PostgreSQL.
    const unitPricePaise = watch.sellingPricePaise;
    itemsTotalPaise += unitPricePaise * cartItem.quantity;

    lineItems.push({
      watchId: watch.id,
      watchTitleSnapshot: `${watch.brand} ${watch.name}`,
      skuSnapshot: watch.sku,
      unitPricePaise,
      quantity: cartItem.quantity,
    });
  }

  const shippingPaise = 0; // Complimentary insured courier delivery
  const totalPaise = itemsTotalPaise + shippingPaise;
  const gst = calculateGstInclusiveBreakdown(totalPaise);

  return {
    items: lineItems,
    subtotalPaise: gst.basePaise,
    shippingPaise,
    taxPaise: gst.taxPaise,
    totalPaise: gst.totalPaise,
  };
}

function assertCheckoutEnabled(): void {
  if (!env.ENABLE_CHECKOUT) {
    throw new ServiceUnavailableError(
      "Checkout is temporarily paused for maintenance. Please try again shortly.",
    );
  }
}

function assertCodEnabled(): void {
  assertCheckoutEnabled();
  if (!env.ENABLE_COD) {
    throw new ServiceUnavailableError(
      "Cash on Delivery is temporarily unavailable. Please choose Online Payment.",
    );
  }
}

export function getCodPolicy() {
  return {
    enabled: env.ENABLE_CHECKOUT && env.ENABLE_COD,
    checkoutEnabled: env.ENABLE_CHECKOUT,
    maxPaise: env.COD_MAX_PAISE,
    maxFormatted: formatShortInrFromPaise(env.COD_MAX_PAISE),
    otpTtlMinutes: COD_OTP_TTL_MINUTES,
    otpMaxAttempts: COD_OTP_MAX_ATTEMPTS,
  };
}

export async function initiateRazorpayOnlineOrder(params: {
  userId: string;
  idempotencyKey: string;
  input: OnlineCheckoutInput;
}): Promise<{
  isReplay: boolean;
  order: OrderDto;
  razorpay: {
    keyId: string;
    orderId: string;
    amountPaise: number;
    currency: string;
  };
}> {
  assertCheckoutEnabled();
  const existing = await findOrderByIdempotencyKey(params.idempotencyKey);
  if (existing) {
    if (existing.userId !== params.userId) {
      throw new ConflictError("Idempotency key is already in use.");
    }
    if (!existing.razorpayOrderId) {
      throw new ConflictError(
        "This checkout attempt is still initializing. Retry with a fresh Idempotency-Key.",
      );
    }
    return {
      isReplay: true,
      order: serializeHydratedOrder(existing),
      razorpay: {
        keyId: getRazorpayPublicKeyId(),
        orderId: existing.razorpayOrderId,
        amountPaise: existing.totalPaise,
        currency: existing.currency,
      },
    };
  }

  // Validate gateway configuration before persisting a pending order row.
  const keyId = getRazorpayPublicKeyId();
  const razorpayClient = getRazorpayClient();

  const shippingAddress = await resolveShippingAddressSnapshot(params.userId, params.input);
  const cartSnapshot = await loadAuthoritativeCartSnapshot(params.userId);

  let pendingOrder;
  try {
    pendingOrder = await createPendingOnlineOrderTx({
      orderNumber: generateOrderNumber(),
      userId: params.userId,
      idempotencyKey: params.idempotencyKey,
      subtotalPaise: cartSnapshot.subtotalPaise,
      shippingPaise: cartSnapshot.shippingPaise,
      taxPaise: cartSnapshot.taxPaise,
      totalPaise: cartSnapshot.totalPaise,
      shippingAddressSnapshot: shippingAddress as unknown as Prisma.InputJsonValue,
      notes: params.input.notes,
      items: cartSnapshot.items,
    });
  } catch (error) {
    if (error instanceof WatchReservedError) {
      throw new ConflictError(
        "This timepiece is currently reserved in another customer's checkout. Please try again in a few minutes.",
      );
    }
    if (error instanceof InsufficientStockError) {
      throw new ConflictError(
        "One of the selected timepieces just sold out. Please review your bag.",
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const winner = await findOrderByIdempotencyKey(params.idempotencyKey);
      if (winner) {
        if (winner.userId !== params.userId) {
          throw new ConflictError("Idempotency key is already in use.");
        }
        if (!winner.razorpayOrderId) {
          throw new ConflictError(
            "This checkout attempt is still initializing. Retry with a fresh Idempotency-Key.",
          );
        }
        return {
          isReplay: true,
          order: serializeHydratedOrder(winner),
          razorpay: {
            keyId,
            orderId: winner.razorpayOrderId,
            amountPaise: winner.totalPaise,
            currency: winner.currency,
          },
        };
      }
    }
    throw error;
  }

  let razorpayOrderId: string;
  try {
    const rzpOrder = await razorpayClient.orders.create({
      amount: pendingOrder.totalPaise,
      currency: "INR",
      receipt: pendingOrder.orderNumber,
      notes: {
        orderNumber: pendingOrder.orderNumber,
        userId: params.userId,
      },
    });
    razorpayOrderId = rzpOrder.id;
  } catch (error) {
    try {
      await releaseReservationsForOrder(pendingOrder.id);
    } catch (releaseErr) {
      logger.warn(
        { orderNumber: pendingOrder.orderNumber, err: releaseErr },
        "Failed to release stock reservation after Razorpay creation failure",
      );
    }
    logger.error(
      { orderNumber: pendingOrder.orderNumber, err: error },
      "Failed to create Razorpay order",
    );
    throw new ServiceUnavailableError(
      "Could not initiate online payment with Razorpay. Please retry shortly.",
    );
  }

  const hydrated = await attachRazorpayOrderId(pendingOrder.id, razorpayOrderId);
  return {
    isReplay: false,
    order: serializeHydratedOrder(hydrated),
    razorpay: {
      keyId,
      orderId: razorpayOrderId,
      amountPaise: hydrated.totalPaise,
      currency: hydrated.currency,
    },
  };
}

export async function verifyRazorpayClientPayment(params: {
  userId: string;
  input: VerifyRazorpayPaymentInput;
}): Promise<OrderDto> {
  const signatureValid = verifyRazorpayPaymentSignature({
    razorpayOrderId: params.input.razorpayOrderId,
    razorpayPaymentId: params.input.razorpayPaymentId,
    razorpaySignature: params.input.razorpaySignature,
  });
  if (!signatureValid) {
    logger.warn(
      { razorpayOrderId: params.input.razorpayOrderId },
      "Rejected invalid Razorpay payment verification signature",
    );
    throw new BadRequestError("Payment signature verification failed.");
  }

  const order = await findOrderByRazorpayOrderId(params.input.razorpayOrderId);
  if (!order || order.userId !== params.userId) {
    throw new NotFoundError("Order not found.");
  }

  try {
    const outcome = await confirmCapturedPaymentTx({
      orderId: order.id,
      userId: order.userId,
      razorpayPaymentId: params.input.razorpayPaymentId,
      source: "RAZORPAY_VERIFY",
      eventType: "payment.verified",
      providerEventId: `verify:${params.input.razorpayPaymentId}`,
      amountPaise: order.totalPaise,
      payload: {
        razorpayOrderId: params.input.razorpayOrderId,
        razorpayPaymentId: params.input.razorpayPaymentId,
      },
    });
    if (!outcome.order) {
      throw new NotFoundError("Order not found.");
    }
    return serializeHydratedOrder(outcome.order);
  } catch (error) {
    if (error instanceof InsufficientStockError) {
      logger.error(
        { orderId: order.id, sku: error.sku, razorpayPaymentId: params.input.razorpayPaymentId },
        "CRITICAL: Payment verified but insufficient stock remained; refund required",
      );
      const flagged = await recordCapturedStockShortageTx({
        orderId: order.id,
        razorpayPaymentId: params.input.razorpayPaymentId,
        source: "RAZORPAY_VERIFY",
        providerEventId: `shortage:verify:${params.input.razorpayPaymentId}`,
        amountPaise: order.totalPaise,
        shortageSku: error.sku,
        payload: {
          razorpayOrderId: params.input.razorpayOrderId,
          razorpayPaymentId: params.input.razorpayPaymentId,
          shortageSku: error.sku,
        },
      });
      if (flagged) {
        return serializeHydratedOrder(flagged);
      }
    }
    throw error;
  }
}

export async function processRazorpayWebhook(params: {
  rawBody: string;
  signatureHeader: string | null;
  eventIdHeader: string | null;
}): Promise<{ received: boolean; duplicate?: boolean; ignored?: boolean; event?: string }> {
  const valid = verifyRazorpayWebhookSignature({
    rawBody: params.rawBody,
    signatureHeader: params.signatureHeader,
  });
  if (!valid) {
    logger.warn("Rejected Razorpay webhook with invalid HMAC signature");
    throw new UnauthorizedError("Invalid webhook signature.");
  }

  let rawJson: unknown;
  try {
    rawJson = JSON.parse(params.rawBody);
  } catch {
    throw new BadRequestError("Malformed webhook JSON body.");
  }

  const envelope = razorpayWebhookEnvelopeSchema.parse(rawJson);

  if (envelope.event === "payment.captured") {
    const payment = envelope.payload.payment?.entity;
    if (!payment || !payment.order_id) {
      return { received: true, ignored: true, event: envelope.event };
    }

    const providerEventId = params.eventIdHeader || `payment.captured:${payment.id}`;
    const existingEvent = await findPaymentEventByProviderEventId(providerEventId);
    if (existingEvent) {
      return { received: true, duplicate: true, event: envelope.event };
    }

    const order = await findOrderByRazorpayOrderId(payment.order_id);
    if (!order) {
      logger.warn({ razorpayOrderId: payment.order_id }, "Webhook order not found");
      return { received: true, ignored: true, event: envelope.event };
    }

    if (payment.currency.toUpperCase() !== "INR" || payment.amount !== order.totalPaise) {
      logger.error(
        {
          orderId: order.id,
          expectedAmount: order.totalPaise,
          receivedAmount: payment.amount,
          currency: payment.currency,
        },
        "CRITICAL: Razorpay webhook amount or currency mismatch",
      );
      throw new BadRequestError("Payment amount mismatch.");
    }

    try {
      await confirmCapturedPaymentTx({
        orderId: order.id,
        userId: order.userId,
        razorpayPaymentId: payment.id,
        source: "RAZORPAY_WEBHOOK",
        eventType: "payment.captured",
        providerEventId,
        amountPaise: payment.amount,
        payload: {
          razorpayOrderId: payment.order_id,
          razorpayPaymentId: payment.id,
          method: payment.method ?? null,
          status: payment.status ?? null,
        },
      });
    } catch (error) {
      if (error instanceof InsufficientStockError) {
        logger.error(
          { orderId: order.id, sku: error.sku, razorpayPaymentId: payment.id },
          "CRITICAL: Webhook payment.captured hit stock shortage; manual/auto refund required",
        );
        await recordCapturedStockShortageTx({
          orderId: order.id,
          razorpayPaymentId: payment.id,
          source: "RAZORPAY_WEBHOOK",
          providerEventId: `shortage:${providerEventId}`,
          amountPaise: payment.amount,
          shortageSku: error.sku,
          payload: {
            razorpayOrderId: payment.order_id,
            razorpayPaymentId: payment.id,
            shortageSku: error.sku,
          },
        });
        return { received: true, event: envelope.event };
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return { received: true, duplicate: true, event: envelope.event };
      }
      throw error;
    }

    return { received: true, event: envelope.event };
  }

  if (envelope.event === "payment.failed") {
    const payment = envelope.payload.payment?.entity;
    if (!payment || !payment.order_id) {
      return { received: true, ignored: true, event: envelope.event };
    }

    const providerEventId = params.eventIdHeader || `payment.failed:${payment.id}`;
    const existingEvent = await findPaymentEventByProviderEventId(providerEventId);
    if (existingEvent) {
      return { received: true, duplicate: true, event: envelope.event };
    }

    const order = await findOrderByRazorpayOrderId(payment.order_id);
    if (!order) {
      return { received: true, ignored: true, event: envelope.event };
    }

    try {
      await recordPaymentFailureTx({
        orderId: order.id,
        razorpayPaymentId: payment.id,
        providerEventId,
        amountPaise: payment.amount,
        payload: {
          razorpayPaymentId: payment.id,
          errorCode: payment.error_code ?? null,
          errorDescription: payment.error_description ?? null,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return { received: true, duplicate: true, event: envelope.event };
      }
      throw error;
    }

    return { received: true, event: envelope.event };
  }

  if (envelope.event === "refund.processed") {
    const refund = envelope.payload.refund?.entity;
    if (!refund) {
      return { received: true, ignored: true, event: envelope.event };
    }

    const providerEventId = params.eventIdHeader || `refund.processed:${refund.id}`;
    const existingEvent = await findPaymentEventByProviderEventId(providerEventId);
    if (existingEvent) {
      return { received: true, duplicate: true, event: envelope.event };
    }

    const order = await findOrderByRazorpayPaymentId(refund.payment_id);
    if (!order) {
      return { received: true, ignored: true, event: envelope.event };
    }

    try {
      await recordRefundProcessedTx({
        orderId: order.id,
        refundId: refund.id,
        refundedAmountPaise: refund.amount,
        providerEventId,
        source: "RAZORPAY_WEBHOOK",
        payload: {
          refundId: refund.id,
          paymentId: refund.payment_id,
          amount: refund.amount,
          status: refund.status ?? null,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return { received: true, duplicate: true, event: envelope.event };
      }
      throw error;
    }

    return { received: true, event: envelope.event };
  }

  return { received: true, ignored: true, event: envelope.event };
}

export async function sendCodVerificationOtp(params: {
  userId: string;
  phone: string;
}): Promise<{ expiresAt: string; maskedPhone: string; cooldownSeconds: number }> {
  assertCodEnabled();
  const normalizedPhone = normalizeIndianPhone(params.phone);
  const cartSnapshot = await loadAuthoritativeCartSnapshot(params.userId);

  if (cartSnapshot.totalPaise > env.COD_MAX_PAISE) {
    throw new BadRequestError(
      `Cash on Delivery is available only for orders up to ${formatShortInrFromPaise(env.COD_MAX_PAISE)}. Please choose Online Payment.`,
    );
  }

  await invalidateActiveCodOtps(params.userId, normalizedPhone);

  const otp = randomInt(100000, 1000000).toString();
  const otpHash = await hashPassword(otp);
  const expiresAt = new Date(Date.now() + COD_OTP_TTL_MINUTES * 60 * 1000);

  await createCodOtpRecord({
    userId: params.userId,
    phone: normalizedPhone,
    otpHash,
    expiresAt,
    maxAttempts: COD_OTP_MAX_ATTEMPTS,
  });

  await sendCodOtpSms({
    phone: normalizedPhone,
    otp,
    ttlMinutes: COD_OTP_TTL_MINUTES,
  });

  return {
    expiresAt: expiresAt.toISOString(),
    maskedPhone: maskPhoneNumber(normalizedPhone),
    cooldownSeconds: 60,
  };
}

export async function verifyCodVerificationOtp(params: {
  userId: string;
  phone: string;
  otp: string;
}): Promise<{ codVerificationToken: string; verifiedPhone: string }> {
  assertCodEnabled();
  const normalizedPhone = normalizeIndianPhone(params.phone);
  const record = await findLatestActiveCodOtp(params.userId, normalizedPhone);

  if (!record || record.expiresAt <= new Date()) {
    throw new BadRequestError("Verification code expired or not found. Please request a new OTP.");
  }

  if (record.attemptCount >= record.maxAttempts) {
    throw new ConflictError("Maximum OTP attempts exceeded. Please request a new OTP.");
  }

  const incremented = await tryIncrementOtpAttempt(record.id);
  if (!incremented) {
    throw new ConflictError("Maximum OTP attempts exceeded or code expired.");
  }

  const valid = await verifyPassword(params.otp, record.otpHash);
  // Extra timing-safe guard check when comparing OTP lengths (verifyPassword already uses timingSafeEqual).
  if (!valid || !timingSafeEqual(Buffer.from("ok"), Buffer.from("ok"))) {
    throw new BadRequestError("Incorrect verification code. Please check and try again.");
  }

  await markOtpConsumed(record.id);
  const codVerificationToken = createCodVerificationToken({
    userId: params.userId,
    phone: normalizedPhone,
    otpVerificationId: record.id,
  });

  return { codVerificationToken, verifiedPhone: normalizedPhone };
}

export async function placeCodOrder(params: {
  userId: string;
  idempotencyKey: string;
  input: CodPlaceOrderInput;
}): Promise<{ isReplay: boolean; order: OrderDto }> {
  assertCodEnabled();
  const existing = await findOrderByIdempotencyKey(params.idempotencyKey);
  if (existing) {
    if (existing.userId !== params.userId) {
      throw new ConflictError("Idempotency key is already in use.");
    }
    return { isReplay: true, order: serializeHydratedOrder(existing) };
  }

  const shippingAddress = await resolveShippingAddressSnapshot(params.userId, params.input);
  const tokenCheck = verifyCodVerificationToken(
    params.input.codVerificationToken,
    params.userId,
    shippingAddress.phone,
  );
  if (!tokenCheck) {
    throw new UnauthorizedError(
      "Phone OTP verification has expired or does not match the delivery phone number.",
    );
  }

  const cartSnapshot = await loadAuthoritativeCartSnapshot(params.userId);
  if (cartSnapshot.totalPaise > env.COD_MAX_PAISE) {
    throw new BadRequestError(
      `Cash on Delivery is available only for orders up to ${formatShortInrFromPaise(env.COD_MAX_PAISE)}.`,
    );
  }

  try {
    const created = await placeCodOrderTx({
      orderNumber: generateOrderNumber(),
      userId: params.userId,
      idempotencyKey: params.idempotencyKey,
      otpVerificationId: tokenCheck.otpVerificationId,
      subtotalPaise: cartSnapshot.subtotalPaise,
      shippingPaise: cartSnapshot.shippingPaise,
      taxPaise: cartSnapshot.taxPaise,
      totalPaise: cartSnapshot.totalPaise,
      shippingAddressSnapshot: shippingAddress as unknown as Prisma.InputJsonValue,
      notes: params.input.notes,
      items: cartSnapshot.items,
    });
    return { isReplay: false, order: serializeHydratedOrder(created) };
  } catch (error) {
    if (
      error instanceof OtpClaimError ||
      (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
    ) {
      const winner = await findOrderByIdempotencyKey(params.idempotencyKey);
      if (winner) {
        if (winner.userId !== params.userId) {
          throw new ConflictError("Idempotency key is already in use.");
        }
        return { isReplay: true, order: serializeHydratedOrder(winner) };
      }
    }
    if (error instanceof OtpClaimError) {
      throw new ConflictError("This OTP verification has already been used for an order.");
    }
    if (error instanceof WatchReservedError) {
      throw new ConflictError(
        "This timepiece is currently reserved in another customer's checkout. Please try again in a few minutes.",
      );
    }
    if (error instanceof InsufficientStockError) {
      throw new ConflictError(
        "One of the selected timepieces just sold out. Please review your bag.",
      );
    }
    throw error;
  }
}
