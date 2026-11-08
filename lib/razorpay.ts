import "server-only";
import Razorpay from "razorpay";
import { env, features } from "@/lib/env";

let client: Razorpay | null = null;

export function isRazorpayConfigured() {
  return features.razorpay;
}

/** Built on first use: the SDK throws at construction when keys are missing, which used to crash every route importing this file. */
export function getRazorpay() {
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    throw new Error("Razorpay is not configured");
  }
  client ??= new Razorpay({
    key_id: env.RAZORPAY_KEY_ID,
    key_secret: env.RAZORPAY_KEY_SECRET,
  });
  return client;
}

/** Rupees (Drizzle `numeric` string) → integer paise, the unit Razorpay works in. */
export function toPaise(amount: string | number) {
  return Math.round(Number(amount) * 100);
}
