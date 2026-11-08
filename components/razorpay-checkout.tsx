"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CtaButton } from "@/components/ui/cta-button";
import { toast } from "@/components/ui/toast";

type CheckoutResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type CheckoutFailure = { error?: { description?: string } };

declare global {
  interface Window {
    Razorpay?: new (
      options: Record<string, unknown>,
    ) => {
      open: () => void;
      on: (
        event: "payment.failed",
        handler: (response: CheckoutFailure) => void,
      ) => void;
    };
  }
}

let scriptPromise: Promise<void> | null = null;

function loadRazorpayScript() {
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => {
      // Let the next click try again instead of replaying a cached failure.
      scriptPromise = null;
      script.remove();
      reject(new Error("Failed to load Razorpay"));
    };
    document.body.appendChild(script);
  });
  return scriptPromise;
}

async function readError(response: Response, fallback: string) {
  const body = await response.json().catch(() => null);
  return (body as { error?: string } | null)?.error || fallback;
}

export function RazorpayCheckout({
  invoiceId,
  customerName,
  customerEmail,
  endpoints = {
    order: "/api/razorpay/order",
    verify: "/api/razorpay/verify",
  },
}: {
  invoiceId: string;
  customerName: string;
  customerEmail: string;
  /** The public invoice link pays through token-scoped routes instead of the portal's. */
  endpoints?: { order: string; verify: string };
}) {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  async function verifyPayment(response: CheckoutResponse) {
    try {
      const verifyResponse = await fetch(endpoints.verify, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(response),
      });
      if (verifyResponse.ok) {
        toast.add({ title: "Payment successful", type: "success" });
        router.refresh();
      } else {
        toast.add({
          title: await readError(
            verifyResponse,
            "We couldn't confirm your payment yet",
          ),
          description:
            "If money left your account, this invoice will update automatically within a few minutes.",
          type: "warning",
        });
      }
    } catch {
      toast.add({
        title: "Connection lost while confirming your payment",
        description:
          "If money left your account, this invoice will update automatically within a few minutes.",
        type: "warning",
      });
    } finally {
      setIsLoading(false);
    }
  }

  async function handlePay() {
    setIsLoading(true);
    try {
      await loadRazorpayScript();

      const orderResponse = await fetch(endpoints.order, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invoiceId }),
      });
      if (!orderResponse.ok) {
        toast.add({
          title: await readError(orderResponse, "Could not start payment"),
          type: "error",
        });
        setIsLoading(false);
        return;
      }
      const order = await orderResponse.json();

      if (!window.Razorpay) {
        toast.add({ title: "Payment library failed to load", type: "error" });
        setIsLoading(false);
        return;
      }

      const razorpay = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: order.businessName,
        description: `Invoice ${order.invoiceNumber}`,
        prefill: { name: customerName, email: customerEmail },
        handler: verifyPayment,
        modal: {
          ondismiss: () => setIsLoading(false),
        },
      });
      razorpay.on("payment.failed", (response) => {
        // Checkout stays open so the customer can retry with another method.
        toast.add({
          title: "Payment failed",
          description:
            response.error?.description ?? "Please try another method.",
          type: "error",
        });
      });
      razorpay.open();
    } catch {
      toast.add({ title: "Could not start payment", type: "error" });
      setIsLoading(false);
    }
  }

  return (
    <CtaButton onClick={handlePay} disabled={isLoading}>
      {isLoading ? "Loading…" : "Pay securely"}
    </CtaButton>
  );
}
