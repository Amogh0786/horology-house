import "server-only";
import { env } from "@/lib/env";
import { ServiceUnavailableError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { maskPhoneNumber } from "@/lib/phone";

export interface SendOtpMessageParams {
  phone: string; // normalized E.164 e.g. +919876543210
  otp: string;
  ttlMinutes: number;
}

export async function sendCodOtpSms(params: SendOtpMessageParams): Promise<{
  provider: string;
  delivered: boolean;
}> {
  const message = `Your Horology House Cash on Delivery verification code is ${params.otp}. Valid for ${params.ttlMinutes} minutes. Do not share this code.`;

  if (env.SMS_PROVIDER === "console_dev") {
    if (env.NODE_ENV === "production") {
      throw new ServiceUnavailableError(
        "Production SMS provider is not configured. Set SMS_PROVIDER to msg91 or twilio.",
      );
    }
    // Never log plaintext OTP through Pino JSON logs; write masked confirmation only in dev/test.
    logger.info(
      {
        provider: "console_dev",
        maskedPhone: maskPhoneNumber(params.phone),
        ttlMinutes: params.ttlMinutes,
      },
      "COD OTP dispatched via local dev SMS stub",
    );
    if (env.NODE_ENV === "development") {
      const safePhone = maskPhoneNumber(params.phone).replace(/[\u0000-\u001F\u007F]/g, "");
      const safeOtp = params.otp.replace(/[^0-9]/g, "");
      console.warn("[DEV ONLY SMS STUB] %s: OTP=%s", safePhone, safeOtp);
    }
    return { provider: "console_dev", delivered: true };
  }

  if (env.SMS_PROVIDER === "msg91") {
    if (!env.MSG91_AUTH_KEY || !env.MSG91_TEMPLATE_ID) {
      throw new ServiceUnavailableError("MSG91 SMS credentials are incomplete.");
    }
    const mobile = params.phone.replace(/^\+/, "");
    const response = await fetch("https://control.msg91.com/api/v5/otp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authkey: env.MSG91_AUTH_KEY,
      },
      body: JSON.stringify({
        template_id: env.MSG91_TEMPLATE_ID,
        mobile,
        otp: params.otp,
        otp_expiry: params.ttlMinutes,
      }),
    });
    if (!response.ok) {
      logger.error({ provider: "msg91", status: response.status }, "SMS OTP dispatch failed");
      throw new ServiceUnavailableError("Could not send verification SMS. Please retry.");
    }
    return { provider: "msg91", delivered: true };
  }

  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM_NUMBER) {
    throw new ServiceUnavailableError("Twilio SMS credentials are incomplete.");
  }

  const credentials = Buffer.from(
    `${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`,
    "utf8",
  ).toString("base64");
  const form = new URLSearchParams({
    To: params.phone,
    From: env.TWILIO_FROM_NUMBER,
    Body: message,
  });

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    },
  );
  if (!response.ok) {
    logger.error({ provider: "twilio", status: response.status }, "SMS OTP dispatch failed");
    throw new ServiceUnavailableError("Could not send verification SMS. Please retry.");
  }
  return { provider: "twilio", delivered: true };
}
