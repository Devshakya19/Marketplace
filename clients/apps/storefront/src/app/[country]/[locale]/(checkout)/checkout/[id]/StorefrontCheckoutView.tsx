"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Loader2,
  Lock,
  LockKeyhole,
  Mail,
  Tag,
  User,
  X,
} from "@/components/ui/icons";
import { ProductImage } from "@/components/ui/product-image";
import { useCart } from "@/contexts/CartContext";
import {
  clearCart,
  confirmStorefrontCartBundle,
  confirmStorefrontCheckout,
  prepareStorefrontRazorpayOrder,
  removeCartProduct,
  type StorefrontCartBundleSession,
  type StorefrontCheckoutSession,
  updateStorefrontCheckout,
} from "@/lib/data/cart";
import { type Cart, formatMoney } from "@/lib/repalis/sdk";
import { cn } from "@/lib/utils";

type PaymentStage = "idle" | "processing" | "waiting" | "verifying" | "success";

interface AuthenticatedBuyer {
  email: string;
  name: string | null;
}

interface StorefrontCheckoutViewProps {
  initialCheckout: StorefrontCheckoutSession;
  cartBundle?: StorefrontCartBundleSession | null;
  cart: Cart | null;
  basePath: string;
  backHref: string;
  backLabel: string;
  isDirect: boolean;
  purchasedProductId?: string;
  defaultCountry: string;
  authenticatedUser: AuthenticatedBuyer | null;
}

interface RazorpaySuccessResponse {
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
}

interface RazorpayFailureResponse {
  error?: {
    description?: string;
    reason?: string;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (
    event: "payment.failed",
    handler: (response: RazorpayFailureResponse) => void,
  ) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INDIA_STATES: Array<{ code: string; name: string }> = [
  { code: "IN-AN", name: "Andaman & Nicobar Islands" },
  { code: "IN-AP", name: "Andhra Pradesh" },
  { code: "IN-AR", name: "Arunachal Pradesh" },
  { code: "IN-AS", name: "Assam" },
  { code: "IN-BR", name: "Bihar" },
  { code: "IN-CH", name: "Chandigarh" },
  { code: "IN-CT", name: "Chhattisgarh" },
  { code: "IN-DL", name: "Delhi" },
  { code: "IN-GA", name: "Goa" },
  { code: "IN-GJ", name: "Gujarat" },
  { code: "IN-HP", name: "Himachal Pradesh" },
  { code: "IN-HR", name: "Haryana" },
  { code: "IN-JH", name: "Jharkhand" },
  { code: "IN-JK", name: "Jammu & Kashmir" },
  { code: "IN-KA", name: "Karnataka" },
  { code: "IN-KL", name: "Kerala" },
  { code: "IN-MH", name: "Maharashtra" },
  { code: "IN-MP", name: "Madhya Pradesh" },
  { code: "IN-OD", name: "Odisha" },
  { code: "IN-PB", name: "Punjab" },
  { code: "IN-RJ", name: "Rajasthan" },
  { code: "IN-TG", name: "Telangana" },
  { code: "IN-TN", name: "Tamil Nadu" },
  { code: "IN-UP", name: "Uttar Pradesh" },
  { code: "IN-UT", name: "Uttarakhand" },
  { code: "IN-WB", name: "West Bengal" },
];

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  const existing = document.querySelector<HTMLScriptElement>(
    'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
  );
  if (existing) {
    return new Promise((resolve) => {
      if (window.Razorpay) {
        resolve(true);
        return;
      }
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), {
        once: true,
      });
      existing.addEventListener("error", () => resolve(false), { once: true });
    });
  }

  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.crossOrigin = "anonymous";
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function getBillingLabel(
  isRecurring?: boolean,
  interval?: string | null,
): string {
  if (!isRecurring) return "One-time purchase";
  if (!interval) return "Recurring subscription";
  const normalized = interval.toLowerCase();
  if (normalized === "month") return "Monthly subscription";
  if (normalized === "year") return "Annual subscription";
  if (normalized === "week") return "Weekly subscription";
  if (normalized === "day") return "Daily subscription";
  return `Billed every ${normalized}`;
}

function OrderSummaryPattern() {
  return (
    <svg
      viewBox="0 0 852 261"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <g clipPath="url(#repalis_summary_pattern_clip)">
        <rect width="852" height="261" fill="#0A0A0A" />
        <path d="M-13.4583 -27.5916L-27 -10.4422L3.20134 12.4158C5.56492 14.2047 7.368 14.8525 10.2874 14.4811L34.8106 11.3613L-13.4583 -27.5916Z" fill="white" />
        <path d="M-18.5309 -65H52.1001C67.2487 -65 79.5285 -52.061 79.5285 -36.1001C79.5285 -20.1393 67.8279 -7.20029 53.395 -7.20029H49.2749L30.5577 -25.9764H47.0383C52.7594 -25.9764 57.3975 -30.1924 57.3975 -35.3938C57.3975 -40.5952 52.7594 -44.8113 47.0383 -44.8113H10.0747C4.95394 -44.8113 1.81145 -45.8119 -1.93258 -49.3435L-18.5309 -65Z" fill="white" />
        <path d="M-8.64253 -31.2737H20.4339C25.1426 -31.2737 27.8502 -29.3109 30.1457 -27.1535L81 20.6401H60.3993C57.2601 20.6401 54.3172 19.5316 51.5704 17.3146L-8.64253 -31.2737Z" fill="white" />
        <g opacity="0.44">
          <path d="M134.542 -27.5916L121 -10.4422L151.201 12.4158C153.565 14.2047 155.368 14.8525 158.287 14.4811L182.811 11.3613L134.542 -27.5916Z" fill="white" />
          <path d="M129.469 -65H200.1C215.249 -65 227.529 -52.061 227.529 -36.1001C227.529 -20.1393 215.828 -7.20029 201.395 -7.20029H197.275L178.558 -25.9764H195.038C200.759 -25.9764 205.397 -30.1924 205.397 -35.3938C205.397 -40.5952 200.759 -44.8113 195.038 -44.8113H158.075C152.954 -44.8113 149.811 -45.8119 146.067 -49.3435L129.469 -65Z" fill="white" />
          <path d="M139.357 -31.2737H168.434C173.143 -31.2737 175.85 -29.3109 178.146 -27.1535L229 20.6401H208.399C205.26 20.6401 202.317 19.5316 199.57 17.3146L139.357 -31.2737Z" fill="white" />
        </g>
        <g opacity="0.44">
          <path d="M282.542 -27.5916L269 -10.4422L299.201 12.4158C301.565 14.2047 303.368 14.8525 306.287 14.4811L330.811 11.3613L282.542 -27.5916Z" fill="white" />
          <path d="M277.469 -65H348.1C363.249 -65 375.529 -52.061 375.529 -36.1001C375.529 -20.1393 363.828 -7.20029 349.395 -7.20029H345.275L326.558 -25.9764H343.038C348.759 -25.9764 353.397 -30.1924 353.397 -35.3938C353.397 -40.5952 348.759 -44.8113 343.038 -44.8113H306.075C300.954 -44.8113 297.811 -45.8119 294.067 -49.3435L277.469 -65Z" fill="white" />
          <path d="M287.357 -31.2737H316.434C321.143 -31.2737 323.85 -29.3109 326.146 -27.1535L377 20.6401H356.399C353.26 20.6401 350.317 19.5316 347.57 17.3146L287.357 -31.2737Z" fill="white" />
        </g>
        <path d="M430.542 -27.5916L417 -10.4422L447.201 12.4158C449.565 14.2047 451.368 14.8525 454.287 14.4811L478.811 11.3613L430.542 -27.5916Z" fill="white" />
        <path d="M425.469 -65H496.1C511.249 -65 523.529 -52.061 523.529 -36.1001C523.529 -20.1393 511.828 -7.20029 497.395 -7.20029H493.275L474.558 -25.9764H491.038C496.759 -25.9764 501.397 -30.1924 501.397 -35.3938C501.397 -40.5952 496.759 -44.8113 491.038 -44.8113H454.075C448.954 -44.8113 445.811 -45.8119 442.067 -49.3435L425.469 -65Z" fill="white" />
        <path d="M435.357 -31.2737H464.434C469.143 -31.2737 471.85 -29.3109 474.146 -27.1535L525 20.6401H504.399C501.26 20.6401 498.317 19.5316 495.57 17.3146L435.357 -31.2737Z" fill="white" />
        <g opacity="0.44">
          <path d="M578.542 -27.5916L565 -10.4422L595.201 12.4158C597.565 14.2047 599.368 14.8525 602.287 14.4811L626.811 11.3613L578.542 -27.5916Z" fill="white" />
          <path d="M573.469 -65H644.1C659.249 -65 671.529 -52.061 671.529 -36.1001C671.529 -20.1393 659.828 -7.20029 645.395 -7.20029H641.275L622.558 -25.9764H639.038C644.759 -25.9764 649.397 -30.1924 649.397 -35.3938C649.397 -40.5952 644.759 -44.8113 639.038 -44.8113H602.075C596.954 -44.8113 593.811 -45.8119 590.067 -49.3435L573.469 -65Z" fill="white" />
          <path d="M583.357 -31.2737H612.434C617.143 -31.2737 619.85 -29.3109 622.146 -27.1535L673 20.6401H652.399C649.26 20.6401 646.317 19.5316 643.57 17.3146L583.357 -31.2737Z" fill="white" />
        </g>
        <g opacity="0.44">
          <path d="M726.542 -27.5916L713 -10.4422L743.201 12.4158C745.565 14.2047 747.368 14.8525 750.287 14.4811L774.811 11.3613L726.542 -27.5916Z" fill="white" />
          <path d="M721.469 -65H792.1C807.249 -65 819.529 -52.061 819.529 -36.1001C819.529 -20.1393 807.828 -7.20029 793.395 -7.20029H789.275L770.558 -25.9764H787.038C792.759 -25.9764 797.397 -30.1924 797.397 -35.3938C797.397 -40.5952 792.759 -44.8113 787.038 -44.8113H750.075C744.954 -44.8113 741.811 -45.8119 738.067 -49.3435L721.469 -65Z" fill="white" />
          <path d="M731.357 -31.2737H760.434C765.143 -31.2737 767.85 -29.3109 770.146 -27.1535L821 20.6401H800.399C797.26 20.6401 794.317 19.5316 791.57 17.3146L731.357 -31.2737Z" fill="white" />
        </g>
        <g opacity="0.44">
          <path d="M-87.4583 72.4084L-101 89.5578L-70.7987 112.416C-68.4351 114.205 -66.632 114.852 -63.7126 114.481L-39.1894 111.361L-87.4583 72.4084Z" fill="white" />
          <path d="M-92.5309 35H-21.8999C-6.75127 35 5.52853 47.939 5.52853 63.8999C5.52853 79.8607 -6.1721 92.7997 -20.605 92.7997H-24.7251L-43.4423 74.0236H-26.9617C-21.2406 74.0236 -16.6025 69.8076 -16.6025 64.6062C-16.6025 59.4048 -21.2406 55.1887 -26.9617 55.1887H-63.9253C-69.0461 55.1887 -72.1885 54.1881 -75.9326 50.6565L-92.5309 35Z" fill="white" />
          <path d="M-82.6425 68.7263H-53.5661C-48.8574 68.7263 -46.1498 70.6891 -43.8543 72.8465L7 120.64H-13.6007C-16.7399 120.64 -19.6828 119.532 -22.4296 117.315L-82.6425 68.7263Z" fill="white" />
        </g>
        <g opacity="0.44">
          <path d="M60.5417 72.4084L47 89.5578L77.2013 112.416C79.5649 114.205 81.368 114.852 84.2874 114.481L108.811 111.361L60.5417 72.4084Z" fill="white" />
          <path d="M55.4691 35H126.1C141.249 35 153.529 47.939 153.529 63.8999C153.529 79.8607 141.828 92.7997 127.395 92.7997H123.275L104.558 74.0236H121.038C126.759 74.0236 131.397 69.8076 131.397 64.6062C131.397 59.4048 126.759 55.1887 121.038 55.1887H84.0747C78.9539 55.1887 75.8115 54.1881 72.0674 50.6565L55.4691 35Z" fill="white" />
          <path d="M65.3575 68.7263H94.4339C99.1426 68.7263 101.85 70.6891 104.146 72.8465L155 120.64H134.399C131.26 120.64 128.317 119.532 125.57 117.315L65.3575 68.7263Z" fill="white" />
        </g>
        <path d="M208.542 72.4084L195 89.5578L225.201 112.416C227.565 114.205 229.368 114.852 232.287 114.481L256.811 111.361L208.542 72.4084Z" fill="white" />
        <path d="M203.469 35H274.1C289.249 35 301.529 47.939 301.529 63.8999C301.529 79.8607 289.828 92.7997 275.395 92.7997H271.275L252.558 74.0236H269.038C274.759 74.0236 279.397 69.8076 279.397 64.6062C279.397 59.4048 274.759 55.1887 269.038 55.1887H232.075C226.954 55.1887 223.811 54.1881 220.067 50.6565L203.469 35Z" fill="white" />
        <path d="M213.357 68.7263H242.434C247.143 68.7263 249.85 70.6891 252.146 72.8465L303 120.64H282.399C279.26 120.64 276.317 119.532 273.57 117.315L213.357 68.7263Z" fill="white" />
        <g opacity="0.44">
          <path d="M356.542 72.4084L343 89.5578L373.201 112.416C375.565 114.205 377.368 114.852 380.287 114.481L404.811 111.361L356.542 72.4084Z" fill="white" />
          <path d="M351.469 35H422.1C437.249 35 449.529 47.939 449.529 63.8999C449.529 79.8607 437.828 92.7997 423.395 92.7997H419.275L400.558 74.0236H417.038C422.759 74.0236 427.397 69.8076 427.397 64.6062C427.397 59.4048 422.759 55.1887 417.038 55.1887H380.075C374.954 55.1887 371.811 54.1881 368.067 50.6565L351.469 35Z" fill="white" />
          <path d="M361.357 68.7263H390.434C395.143 68.7263 397.85 70.6891 400.146 72.8465L451 120.64H430.399C427.26 120.64 424.317 119.532 421.57 117.315L361.357 68.7263Z" fill="white" />
        </g>
        <g opacity="0.44">
          <path d="M504.542 72.4084L491 89.5578L521.201 112.416C523.565 114.205 525.368 114.852 528.287 114.481L552.811 111.361L504.542 72.4084Z" fill="white" />
          <path d="M499.469 35H570.1C585.249 35 597.529 47.939 597.529 63.8999C597.529 79.8607 585.828 92.7997 571.395 92.7997H567.275L548.558 74.0236H565.038C570.759 74.0236 575.397 69.8076 575.397 64.6062C575.397 59.4048 570.759 55.1887 565.038 55.1887H528.075C522.954 55.1887 519.811 54.1881 516.067 50.6565L499.469 35Z" fill="white" />
          <path d="M509.357 68.7263H538.434C543.143 68.7263 545.85 70.6891 548.146 72.8465L599 120.64H578.399C575.26 120.64 572.317 119.532 569.57 117.315L509.357 68.7263Z" fill="white" />
        </g>
        <path d="M652.542 72.4084L639 89.5578L669.201 112.416C671.565 114.205 673.368 114.852 676.287 114.481L700.811 111.361L652.542 72.4084Z" fill="white" />
        <path d="M647.469 35H718.1C733.249 35 745.529 47.939 745.529 63.8999C745.529 79.8607 733.828 92.7997 719.395 92.7997H715.275L696.558 74.0236H713.038C718.759 74.0236 723.397 69.8076 723.397 64.6062C723.397 59.4048 718.759 55.1887 713.038 55.1887H676.075C670.954 55.1887 667.811 54.1881 664.067 50.6565L647.469 35Z" fill="white" />
        <path d="M657.357 68.7263H686.434C691.143 68.7263 693.85 70.6891 696.146 72.8465L747 120.64H726.399C723.26 120.64 720.317 119.532 717.57 117.315L657.357 68.7263Z" fill="white" />
        <g opacity="0.44">
          <path d="M800.542 72.4084L787 89.5578L817.201 112.416C819.565 114.205 821.368 114.852 824.287 114.481L848.811 111.361L800.542 72.4084Z" fill="white" />
          <path d="M795.469 35H866.1C881.249 35 893.529 47.939 893.529 63.8999C893.529 79.8607 881.828 92.7997 867.395 92.7997H863.275L844.558 74.0236H861.038C866.759 74.0236 871.397 69.8076 871.397 64.6062C871.397 59.4048 866.759 55.1887 861.038 55.1887H824.075C818.954 55.1887 815.811 54.1881 812.067 50.6565L795.469 35Z" fill="white" />
          <path d="M805.357 68.7263H834.434C839.143 68.7263 841.85 70.6891 844.146 72.8465L895 120.64H874.399C871.26 120.64 868.317 119.532 865.57 117.315L805.357 68.7263Z" fill="white" />
        </g>
        <g opacity="0.44">
          <path d="M-13.4583 172.408L-27 189.558L3.20134 212.416C5.56492 214.205 7.368 214.852 10.2874 214.481L34.8106 211.361L-13.4583 172.408Z" fill="white" />
          <path d="M-18.5309 135H52.1001C67.2487 135 79.5285 147.939 79.5285 163.9C79.5285 179.861 67.8279 192.8 53.395 192.8H49.2749L30.5577 174.024H47.0383C52.7594 174.024 57.3975 169.808 57.3975 164.606C57.3975 159.405 52.7594 155.189 47.0383 155.189H10.0747C4.95394 155.189 1.81145 154.188 -1.93258 150.657L-18.5309 135Z" fill="white" />
          <path d="M-8.64253 168.726H20.4339C25.1426 168.726 27.8502 170.689 30.1457 172.846L81 220.64H60.3993C57.2601 220.64 54.3172 219.532 51.5704 217.315L-8.64253 168.726Z" fill="white" />
        </g>
        <path d="M134.542 172.408L121 189.558L151.201 212.416C153.565 214.205 155.368 214.852 158.287 214.481L182.811 211.361L134.542 172.408Z" fill="white" />
        <path d="M129.469 135H200.1C215.249 135 227.529 147.939 227.529 163.9C227.529 179.861 215.828 192.8 201.395 192.8H197.275L178.558 174.024H195.038C200.759 174.024 205.397 169.808 205.397 164.606C205.397 159.405 200.759 155.189 195.038 155.189H158.075C152.954 155.189 149.811 154.188 146.067 150.657L129.469 135Z" fill="white" />
        <path d="M139.357 168.726H168.434C173.143 168.726 175.85 170.689 178.146 172.846L229 220.64H208.399C205.26 220.64 202.317 219.532 199.57 217.315L139.357 168.726Z" fill="white" />
        <g opacity="0.44">
          <path d="M282.542 172.408L269 189.558L299.201 212.416C301.565 214.205 303.368 214.852 306.287 214.481L330.811 211.361L282.542 172.408Z" fill="white" />
          <path d="M277.469 135H348.1C363.249 135 375.529 147.939 375.529 163.9C375.529 179.861 363.828 192.8 349.395 192.8H345.275L326.558 174.024H343.038C348.759 174.024 353.397 169.808 353.397 164.606C353.397 159.405 348.759 155.189 343.038 155.189H306.075C300.954 155.189 297.811 154.188 294.067 150.657L277.469 135Z" fill="white" />
          <path d="M287.357 168.726H316.434C321.143 168.726 323.85 170.689 326.146 172.846L377 220.64H356.399C353.26 220.64 350.317 219.532 347.57 217.315L287.357 168.726Z" fill="white" />
        </g>
        <g opacity="0.44">
          <path d="M430.542 172.408L417 189.558L447.201 212.416C449.565 214.205 451.368 214.852 454.287 214.481L478.811 211.361L430.542 172.408Z" fill="white" />
          <path d="M425.469 135H496.1C511.249 135 523.529 147.939 523.529 163.9C523.529 179.861 511.828 192.8 497.395 192.8H493.275L474.558 174.024H491.038C496.759 174.024 501.397 169.808 501.397 164.606C501.397 159.405 496.759 155.189 491.038 155.189H454.075C448.954 155.189 445.811 154.188 442.067 150.657L425.469 135Z" fill="white" />
          <path d="M435.357 168.726H464.434C469.143 168.726 471.85 170.689 474.146 172.846L525 220.64H504.399C501.26 220.64 498.317 219.532 495.57 217.315L435.357 168.726Z" fill="white" />
        </g>
        <path d="M578.542 172.408L565 189.558L595.201 212.416C597.565 214.205 599.368 214.852 602.287 214.481L626.811 211.361L578.542 172.408Z" fill="white" />
        <path d="M573.469 135H644.1C659.249 135 671.529 147.939 671.529 163.9C671.529 179.861 659.828 192.8 645.395 192.8H641.275L622.558 174.024H639.038C644.759 174.024 649.397 169.808 649.397 164.606C649.397 159.405 644.759 155.189 639.038 155.189H602.075C596.954 155.189 593.811 154.188 590.067 150.657L573.469 135Z" fill="white" />
        <path d="M583.357 168.726H612.434C617.143 168.726 619.85 170.689 622.146 172.846L673 220.64H652.399C649.26 220.64 646.317 219.532 643.57 217.315L583.357 168.726Z" fill="white" />
        <g opacity="0.44">
          <path d="M726.542 172.408L713 189.558L743.201 212.416C745.565 214.205 747.368 214.852 750.287 214.481L774.811 211.361L726.542 172.408Z" fill="white" />
          <path d="M721.469 135H792.1C807.249 135 819.529 147.939 819.529 163.9C819.529 179.861 807.828 192.8 793.395 192.8H789.275L770.558 174.024H787.038C792.759 174.024 797.397 169.808 797.397 164.606C797.397 159.405 792.759 155.189 787.038 155.189H750.075C744.954 155.189 741.811 154.188 738.067 150.657L721.469 135Z" fill="white" />
          <path d="M731.357 168.726H760.434C765.143 168.726 767.85 170.689 770.146 172.846L821 220.64H800.399C797.26 220.64 794.317 219.532 791.57 217.315L731.357 168.726Z" fill="white" />
        </g>
        <path d="M-87.4583 272.408L-101 289.558L-70.7987 312.416C-68.4351 314.205 -66.632 314.852 -63.7126 314.481L-39.1894 311.361L-87.4583 272.408Z" fill="white" />
        <path d="M-92.5309 235H-21.8999C-6.75127 235 5.52853 247.939 5.52853 263.9C5.52853 279.861 -6.1721 292.8 -20.605 292.8H-24.7251L-43.4423 274.024H-26.9617C-21.2406 274.024 -16.6025 269.808 -16.6025 264.606C-16.6025 259.405 -21.2406 255.189 -26.9617 255.189H-63.9253C-69.0461 255.189 -72.1885 254.188 -75.9326 250.657L-92.5309 235Z" fill="white" />
        <path d="M-82.6425 268.726H-53.5661C-48.8574 268.726 -46.1498 270.689 -43.8543 272.846L7 320.64H-13.6007C-16.7399 320.64 -19.6828 319.532 -22.4296 317.315L-82.6425 268.726Z" fill="white" />
        <g opacity="0.44">
          <path d="M60.5417 272.408L47 289.558L77.2013 312.416C79.5649 314.205 81.368 314.852 84.2874 314.481L108.811 311.361L60.5417 272.408Z" fill="white" />
          <path d="M55.4691 235H126.1C141.249 235 153.529 247.939 153.529 263.9C153.529 279.861 141.828 292.8 127.395 292.8H123.275L104.558 274.024H121.038C126.759 274.024 131.397 269.808 131.397 264.606C131.397 259.405 126.759 255.189 121.038 255.189H84.0747C78.9539 255.189 75.8115 254.188 72.0674 250.657L55.4691 235Z" fill="white" />
          <path d="M65.3575 268.726H94.4339C99.1426 268.726 101.85 270.689 104.146 272.846L155 320.64H134.399C131.26 320.64 128.317 319.532 125.57 317.315L65.3575 268.726Z" fill="white" />
        </g>
        <g opacity="0.44">
          <path d="M208.542 272.408L195 289.558L225.201 312.416C227.565 314.205 229.368 314.852 232.287 314.481L256.811 311.361L208.542 272.408Z" fill="white" />
          <path d="M203.469 235H274.1C289.249 235 301.529 247.939 301.529 263.9C301.529 279.861 289.828 292.8 275.395 292.8H271.275L252.558 274.024H269.038C274.759 274.024 279.397 269.808 279.397 264.606C279.397 259.405 274.759 255.189 269.038 255.189H232.075C226.954 255.189 223.811 254.188 220.067 250.657L203.469 235Z" fill="white" />
          <path d="M213.357 268.726H242.434C247.143 268.726 249.85 270.689 252.146 272.846L303 320.64H282.399C279.26 320.64 276.317 319.532 273.57 317.315L213.357 268.726Z" fill="white" />
        </g>
        <path d="M356.542 272.408L343 289.558L373.201 312.416C375.565 314.205 377.368 314.852 380.287 314.481L404.811 311.361L356.542 272.408Z" fill="white" />
        <path d="M351.469 235H422.1C437.249 235 449.529 247.939 449.529 263.9C449.529 279.861 437.828 292.8 423.395 292.8H419.275L400.558 274.024H417.038C422.759 274.024 427.397 269.808 427.397 264.606C427.397 259.405 422.759 255.189 417.038 255.189H380.075C374.954 255.189 371.811 254.188 368.067 250.657L351.469 235Z" fill="white" />
        <path d="M361.357 268.726H390.434C395.143 268.726 397.85 270.689 400.146 272.846L451 320.64H430.399C427.26 320.64 424.317 319.532 421.57 317.315L361.357 268.726Z" fill="white" />
        <g opacity="0.44">
          <path d="M504.542 272.408L491 289.558L521.201 312.416C523.565 314.205 525.368 314.852 528.287 314.481L552.811 311.361L504.542 272.408Z" fill="white" />
          <path d="M499.469 235H570.1C585.249 235 597.529 247.939 597.529 263.9C597.529 279.861 585.828 292.8 571.395 292.8H567.275L548.558 274.024H565.038C570.759 274.024 575.397 269.808 575.397 264.606C575.397 259.405 570.759 255.189 565.038 255.189H528.075C522.954 255.189 519.811 254.188 516.067 250.657L499.469 235Z" fill="white" />
          <path d="M509.357 268.726H538.434C543.143 268.726 545.85 270.689 548.146 272.846L599 320.64H578.399C575.26 320.64 572.317 319.532 569.57 317.315L509.357 268.726Z" fill="white" />
        </g>
        <g opacity="0.44">
          <path d="M652.542 272.408L639 289.558L669.201 312.416C671.565 314.205 673.368 314.852 676.287 314.481L700.811 311.361L652.542 272.408Z" fill="white" />
          <path d="M647.469 235H718.1C733.249 235 745.529 247.939 745.529 263.9C745.529 279.861 733.828 292.8 719.395 292.8H715.275L696.558 274.024H713.038C718.759 274.024 723.397 269.808 723.397 264.606C723.397 259.405 718.759 255.189 713.038 255.189H676.075C670.954 255.189 667.811 254.188 664.067 250.657L647.469 235Z" fill="white" />
          <path d="M657.357 268.726H686.434C691.143 268.726 693.85 270.689 696.146 272.846L747 320.64H726.399C723.26 320.64 720.317 319.532 717.57 317.315L657.357 268.726Z" fill="white" />
        </g>
        <path d="M800.542 272.408L787 289.558L817.201 312.416C819.565 314.205 821.368 314.852 824.287 314.481L848.811 311.361L800.542 272.408Z" fill="white" />
        <path d="M795.469 235H866.1C881.249 235 893.529 247.939 893.529 263.9C893.529 279.861 881.828 292.8 867.395 292.8H863.275L844.558 274.024H861.038C866.759 274.024 871.397 269.808 871.397 264.606C871.397 259.405 866.759 255.189 861.038 255.189H824.075C818.954 255.189 815.811 254.188 812.067 250.657L795.469 235Z" fill="white" />
        <path d="M805.357 268.726H834.434C839.143 268.726 841.85 270.689 844.146 272.846L895 320.64H874.399C871.26 320.64 868.317 319.532 865.57 317.315L805.357 268.726Z" fill="white" />
      </g>
      <defs>
        <clipPath id="repalis_summary_pattern_clip">
          <rect width="852" height="261" fill="white" />
        </clipPath>
      </defs>
    </svg>
  );
}

export function StorefrontCheckoutView({
  initialCheckout,
  cartBundle,
  cart,
  basePath,
  backHref,
  backLabel,
  isDirect,
  purchasedProductId,
  defaultCountry,
  authenticatedUser,
}: StorefrontCheckoutViewProps) {
  const router = useRouter();
  const { refreshCart } = useCart();
  const submittingRef = useRef(false);

  const isSignedIn = Boolean(authenticatedUser?.email);
  const lockedName = authenticatedUser?.name?.trim() || null;
  const lockedEmail = authenticatedUser?.email?.trim() || null;

  const [checkout, setCheckout] = useState(initialCheckout);
  const [name, setName] = useState(
    lockedName ?? initialCheckout.customer_name ?? "",
  );
  const [email, setEmail] = useState(
    lockedEmail ?? initialCheckout.customer_email ?? "",
  );
  const initialCountry =
    initialCheckout.customer_billing_address?.country ||
    defaultCountry ||
    "IN";
  const [billingCountry, setBillingCountry] = useState(initialCountry);
  const [billingState, setBillingState] = useState(
    initialCheckout.customer_billing_address?.state ||
      (initialCountry === "IN" ? "IN-DL" : ""),
  );
  const [discountInput, setDiscountInput] = useState("");
  const [applyingDiscount, setApplyingDiscount] = useState(false);
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [paymentStage, setPaymentStage] = useState<PaymentStage>("idle");
  const [error, setError] = useState<string | null>(null);
  const submitting = paymentStage !== "idle";

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentError = params.get("payment_error");
    if (paymentError) {
      setError(paymentError);
      return;
    }

    if (params.get("payment_status") === "success") {
      setPaymentStage("success");
      const timer = setTimeout(async () => {
        if (!isDirect) {
          await refreshCart();
        }
        toast.success("Order confirmed");
        router.replace(`${basePath}/account/orders`);
      }, 2200);
      return () => clearTimeout(timer);
    }
  }, [basePath, isDirect, refreshCart, router]);

  const currency = (
    cartBundle?.presentment_currency ||
    checkout.currency ||
    cart?.currency ||
    "INR"
  ).toUpperCase();
  const amount = cartBundle?.total_amount ?? checkout.net_amount ?? checkout.amount ?? 0;
  const discountAmount = cartBundle ? 0 : (checkout.discount_amount ?? 0);
  const taxAmount = cartBundle ? 0 : (checkout.tax_amount ?? 0);
  const totalAmount = cartBundle?.total_amount ?? checkout.total_amount ?? 0;
  const isFreeOrder = cartBundle
    ? totalAmount <= 0
    : !checkout.is_payment_required || totalAmount <= 0;
  const isTaxInclusive = checkout.tax_behavior === "inclusive";
  const allowDiscounts = !cartBundle && checkout.allow_discount_codes !== false;

  const subtotalFormatted = formatMoney(
    (cartBundle?.total_amount ?? checkout.amount ?? amount) / 100,
    currency,
  );
  const discountFormatted = formatMoney(discountAmount / 100, currency);
  const taxFormatted = formatMoney(taxAmount / 100, currency);
  const totalFormatted = formatMoney(totalAmount / 100, currency);

  const sellerName = checkout.organization?.name || "Repalis Marketplace";
  const benefits = (checkout.product?.benefits ?? []).filter(
    (benefit) =>
      typeof benefit?.description === "string" && benefit.description.trim(),
  );
  const appliedDiscountCode = checkout.discount?.code ?? null;
  const billingLabel = getBillingLabel(
    checkout.product?.is_recurring,
    checkout.product?.recurring_interval,
  );

  const finalizeSuccess = async () => {
    setPaymentStage("success");
    if (purchasedProductId) {
      await removeCartProduct(purchasedProductId);
      await refreshCart();
    } else if (!isDirect) {
      await clearCart();
      await refreshCart();
    }
    await new Promise((resolve) => setTimeout(resolve, 2200));
    toast.success("Order confirmed");
    router.push(`${basePath}/account/orders`);
  };

  const handleApplyDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = discountInput.trim();
    if (!code || applyingDiscount) return;

    setApplyingDiscount(true);
    setDiscountError(null);
    const res = await updateStorefrontCheckout(checkout.client_secret, {
      discount_code: code,
    });
    if (res.success) {
      setCheckout(res.checkout);
      setDiscountInput("");
      toast.success("Discount applied");
    } else {
      setDiscountError(res.error);
    }
    setApplyingDiscount(false);
  };

  const handleRemoveDiscount = async () => {
    if (applyingDiscount) return;
    setApplyingDiscount(true);
    setDiscountError(null);
    const res = await updateStorefrontCheckout(checkout.client_secret, {
      discount_code: null,
    });
    if (res.success) {
      setCheckout(res.checkout);
      toast.success("Discount removed");
    } else {
      setDiscountError(res.error);
    }
    setApplyingDiscount(false);
  };

  const getBuyerPayload = () => {
    const resolvedName = (lockedName ?? name).trim();
    const resolvedEmail = (lockedEmail ?? email).trim();
    const country = (billingCountry || defaultCountry || "IN").toUpperCase();
    const state = billingState.trim();
    return {
      customer_email: resolvedEmail,
      ...(resolvedName ? { customer_name: resolvedName } : {}),
      customer_billing_address: {
        ...(checkout.customer_billing_address ?? {}),
        country,
        ...(state ? { state } : {}),
      },
    };
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    const resolvedName = (lockedName ?? name).trim();
    const resolvedEmail = (lockedEmail ?? email).trim();

    if (!isSignedIn || !lockedName) {
      if (!resolvedName) {
        setError("Enter your full name to continue.");
        return;
      }
    }

    if (!resolvedEmail || !EMAIL_PATTERN.test(resolvedEmail)) {
      setError(
        "Enter a valid email address to receive your receipt and access.",
      );
      return;
    }

    submittingRef.current = true;
    setPaymentStage("processing");

    const stopSubmitting = (message?: string) => {
      if (message) setError(message);
      submittingRef.current = false;
      setPaymentStage("idle");
    };

    try {
      const buyerPayload = getBuyerPayload();

      if (cartBundle) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          stopSubmitting(
            "Could not load the payment window. Check your connection and try again.",
          );
          return;
        }

        const returnTo = `${window.location.pathname}${window.location.search}`;
        const callbackUrl = new URL(
          "/api/checkout/razorpay-callback",
          window.location.origin,
        );
        callbackUrl.searchParams.set("bundle_id", cartBundle.bundle_id);
        callbackUrl.searchParams.set("redirect_to", `${basePath}/account/orders`);
        callbackUrl.searchParams.set("return_to", returnTo);
        callbackUrl.searchParams.set("clear_cart", "1");

        const rzp = new window.Razorpay({
          key: cartBundle.razorpay_key_id,
          amount: cartBundle.total_amount,
          currency: cartBundle.presentment_currency.toUpperCase(),
          name: "Repalis Marketplace",
          description: `${cartBundle.items.length} digital items`,
          order_id: cartBundle.razorpay_order_id,
          redirect: true,
          callback_url: callbackUrl.toString(),
          prefill: {
            name: resolvedName,
            email: resolvedEmail,
          },
          theme: {
            color: "#111111",
          },
          handler: async (response: RazorpaySuccessResponse) => {
            if (
              !response.razorpay_order_id ||
              !response.razorpay_payment_id ||
              !response.razorpay_signature
            ) {
              stopSubmitting(
                "Payment response was incomplete. Contact support before retrying if charged.",
              );
              return;
            }
            setPaymentStage("verifying");
            const confirmed = await confirmStorefrontCartBundle(
              cartBundle.bundle_id,
              {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                customer_name: resolvedName,
                customer_email: resolvedEmail,
              },
            );
            if (!confirmed.success) {
              stopSubmitting(confirmed.error);
              return;
            }
            await finalizeSuccess();
          },
          modal: {
            ondismiss: () => {
              stopSubmitting();
            },
          },
        });

        rzp.on("payment.failed", (response: RazorpayFailureResponse) => {
          stopSubmitting(
            response.error?.description ||
              "Payment could not be completed. No charge was captured.",
          );
        });

        setPaymentStage("waiting");
        rzp.open();
        return;
      }

      const updated = await updateStorefrontCheckout(
        checkout.client_secret,
        buyerPayload,
      );
      if (!updated.success) {
        stopSubmitting(updated.error);
        return;
      }

      const activeCheckout = updated.checkout;
      setCheckout(activeCheckout);

      if (
        !activeCheckout.is_payment_required ||
        activeCheckout.total_amount <= 0
      ) {
        const confirmed = await confirmStorefrontCheckout(
          activeCheckout.client_secret,
          buyerPayload,
        );
        if (!confirmed.success) {
          stopSubmitting(confirmed.error);
          return;
        }
        await finalizeSuccess();
        return;
      }

      if (activeCheckout.payment_processor === "razorpay") {
        const prepared = await prepareStorefrontRazorpayOrder(
          activeCheckout.client_secret,
          buyerPayload,
        );
        if (!prepared.success) {
          stopSubmitting(prepared.error);
          return;
        }

        const readyCheckout = prepared.checkout;
        setCheckout(readyCheckout);

        const meta = readyCheckout.payment_processor_metadata ?? {};
        const keyId = meta.key_id;
        const orderId = meta.order_id;
        if (!keyId || !orderId) {
          stopSubmitting(
            "Unable to initialize Razorpay payment. Try again in a moment.",
          );
          return;
        }

        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          stopSubmitting(
            "Could not load the payment window. Check your connection and try again.",
          );
          return;
        }

        const returnTo = `${window.location.pathname}${window.location.search}`;
        const callbackUrl = new URL(
          "/api/checkout/razorpay-callback",
          window.location.origin,
        );
        callbackUrl.searchParams.set("client_secret", readyCheckout.client_secret);
        callbackUrl.searchParams.set("redirect_to", `${basePath}/account/orders`);
        callbackUrl.searchParams.set("return_to", returnTo);
        callbackUrl.searchParams.set("clear_cart", !isDirect && !purchasedProductId ? "1" : "0");
        if (purchasedProductId) {
          callbackUrl.searchParams.set("remove_product", purchasedProductId);
        }

        const rzp = new window.Razorpay({
          key: keyId,
          amount: Number(meta.order_amount || readyCheckout.total_amount),
          currency: (meta.order_currency || currency).toUpperCase(),
          name: sellerName,
          description: readyCheckout.product?.name || "Digital purchase",
          order_id: orderId,
          redirect: true,
          callback_url: callbackUrl.toString(),
          prefill: {
            name: resolvedName,
            email: resolvedEmail,
          },
          theme: {
            color: "#111111",
          },
          handler: async (response: RazorpaySuccessResponse) => {
            if (
              !response.razorpay_order_id ||
              !response.razorpay_payment_id ||
              !response.razorpay_signature
            ) {
              stopSubmitting(
                "Payment response was incomplete. Contact support before retrying if charged.",
              );
              return;
            }
            setPaymentStage("verifying");
            const confirmed = await confirmStorefrontCheckout(
              readyCheckout.client_secret,
              {
                ...buyerPayload,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              },
            );
            if (!confirmed.success) {
              stopSubmitting(confirmed.error);
              return;
            }
            await finalizeSuccess();
          },
          modal: {
            ondismiss: () => {
              stopSubmitting();
            },
          },
        });

        rzp.on("payment.failed", (response: RazorpayFailureResponse) => {
          stopSubmitting(
            response.error?.description ||
              "Payment could not be completed. No charge was captured.",
          );
        });

        setPaymentStage("waiting");
        rzp.open();
        return;
      }

      const confirmed = await confirmStorefrontCheckout(
        activeCheckout.client_secret,
        buyerPayload,
      );
      if (!confirmed.success) {
        stopSubmitting(confirmed.error);
        return;
      }
      await finalizeSuccess();
    } catch (err) {
      stopSubmitting(
        err instanceof Error ? err.message : "Could not complete checkout.",
      );
    }
  };

  const processorName =
    checkout.payment_processor === "razorpay" ? "Razorpay" : "Stripe";
  const paymentSubtitle = isFreeOrder
    ? "No charge required. Confirm to unlock instant access."
    : checkout.payment_processor === "razorpay"
      ? "Pay securely with UPI, card, or net banking."
      : "Pay securely with card or digital wallet.";

  const summaryItemsList = (compact = false) => (
    <ul className="divide-y divide-border">
      {cartBundle ? (
        cartBundle.items.map((item) => {
          const matchedCartItem = cart?.items.find(
            (ci) => ci.product_id === item.product_id,
          );
          const nativeFormatted = formatMoney(
            item.native_amount / 100,
            item.native_currency,
          );
          const convertedFormatted = formatMoney(
            item.converted_amount / 100,
            currency,
          );
          const isConverted = item.native_currency !== currency;
          return (
            <li
              key={item.checkout_id}
              className="flex items-center gap-4 py-3 first:pt-0 last:pb-0"
            >
              <div
                className={cn(
                  "relative aspect-[4/3] shrink-0 overflow-hidden rounded-xl border border-border bg-background",
                  compact ? "w-16" : "w-20",
                )}
              >
                <ProductImage
                  src={matchedCartItem?.thumbnail_url ?? null}
                  alt={item.product_name}
                  fill
                  className="object-contain object-center p-1.5"
                  sizes={compact ? "64px" : "80px"}
                />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <p
                  className={cn(
                    "truncate font-semibold text-foreground",
                    compact ? "text-sm" : "text-base",
                  )}
                >
                  {item.product_name}
                </p>
                <p className="truncate text-[13px] font-normal text-muted-foreground">
                  {item.seller_name}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p
                  className={cn(
                    "font-semibold tabular-nums text-foreground",
                    compact ? "text-sm" : "text-base",
                  )}
                >
                  {convertedFormatted}
                </p>
                {isConverted && (
                  <p className="text-[11px] font-normal text-muted-foreground tabular-nums">
                    {nativeFormatted}
                  </p>
                )}
              </div>
            </li>
          );
        })
      ) : checkout.product ? (
        <li className="flex items-center gap-4">
          <div
            className={cn(
              "relative aspect-[4/3] shrink-0 overflow-hidden rounded-xl border border-border bg-background",
              compact ? "w-16" : "w-24",
            )}
          >
            <ProductImage
              src={checkout.product.medias?.[0]?.public_url ?? null}
              alt={checkout.product.name}
              fill
              className="object-contain object-center p-1.5"
              sizes={compact ? "64px" : "96px"}
            />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <p
              className={cn(
                "truncate font-semibold text-foreground",
                compact ? "text-sm" : "text-base",
              )}
            >
              {checkout.product.name}
            </p>
            <p className="text-[13px] font-normal text-muted-foreground">
              {billingLabel}
            </p>
            <p className="text-[13px] font-normal text-muted-foreground">
              Qty: 1
            </p>
          </div>
          <span
            className={cn(
              "shrink-0 font-semibold tabular-nums text-foreground",
              compact ? "text-sm" : "text-base",
            )}
          >
            {subtotalFormatted}
          </span>
        </li>
      ) : (
        cart?.items.map((item) => (
          <li
            key={item.id}
            className="flex items-center gap-4 py-3 first:pt-0 last:pb-0"
          >
            <div
              className={cn(
                "relative aspect-[4/3] shrink-0 overflow-hidden rounded-xl border border-border bg-background",
                compact ? "w-16" : "w-24",
              )}
            >
              <ProductImage
                src={item.thumbnail_url}
                alt={item.name}
                fill
                className="object-contain object-center p-1.5"
                sizes={compact ? "64px" : "96px"}
              />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p
                className={cn(
                  "truncate font-semibold text-foreground",
                  compact ? "text-sm" : "text-base",
                )}
              >
                {item.name}
              </p>
              <p className="text-[13px] font-normal text-muted-foreground">
                Qty: {item.quantity}
              </p>
            </div>
            <span
              className={cn(
                "shrink-0 font-semibold tabular-nums text-foreground",
                compact ? "text-sm" : "text-base",
              )}
            >
              {item.display_total}
            </span>
          </li>
        ))
      )}
    </ul>
  );

  const summaryBenefits = benefits.length > 0 && (
    <div className="space-y-2.5 border-t border-border pt-5">
      <p className="text-[14px] font-semibold text-foreground">
        Included with your purchase
      </p>
      <ul className="space-y-2">
        {benefits.map((benefit, idx) => (
          <li
            key={benefit.id ?? `${idx}-${benefit.description}`}
            className="flex items-start gap-2.5 text-[14px] font-normal text-muted-foreground"
          >
            <Check size={16} className="mt-0.5 shrink-0 text-neutral-900" />
            <span>{benefit.description}</span>
          </li>
        ))}
      </ul>
    </div>
  );

  const discountBlock = (idPrefix: string) =>
    allowDiscounts && (
      <div className="space-y-2.5 border-t border-border pt-5">
        <label
          htmlFor={`${idPrefix}-discount`}
          className="block text-[14px] font-semibold text-foreground"
        >
          Discount code
        </label>
        {appliedDiscountCode ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-[#F8F9FB] px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <Tag size={15} className="shrink-0 text-neutral-900" />
              <span className="truncate text-sm font-medium text-foreground">
                {appliedDiscountCode}
              </span>
              {discountAmount > 0 && (
                <span className="shrink-0 text-xs font-medium tabular-nums text-emerald-700">
                  −{discountFormatted}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleRemoveDiscount}
              disabled={applyingDiscount}
              aria-label="Remove discount code"
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-border/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:opacity-50"
            >
              <X size={15} />
            </button>
          </div>
        ) : (
          <form onSubmit={handleApplyDiscount} className="space-y-2">
            <div className="flex min-w-0 gap-2.5">
              <div className="relative min-w-0 flex-1">
                <Tag
                  size={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  id={`${idPrefix}-discount`}
                  type="text"
                  value={discountInput}
                  onChange={(e) => {
                    setDiscountInput(e.target.value);
                    if (discountError) setDiscountError(null);
                  }}
                  placeholder="Enter code"
                  autoComplete="off"
                  className="h-11 w-full rounded-xl border border-border bg-background pr-3.5 pl-10 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                />
              </div>
              <Button
                type="submit"
                variant="outline"
                className="h-11 shrink-0 rounded-xl border-border bg-[#F3F4F6] px-5 text-sm font-medium normal-case tracking-normal text-foreground hover:bg-[#E5E7EB]"
                disabled={applyingDiscount || !discountInput.trim()}
              >
                {applyingDiscount ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  "Apply"
                )}
              </Button>
            </div>
            {discountError && (
              <p role="alert" className="text-xs text-destructive">
                {discountError}
              </p>
            )}
          </form>
        )}
      </div>
    );

  const totalsLedger = (compact = false) => (
    <dl className="space-y-2.5 border-t border-border pt-5 text-sm">
      <div className="flex items-baseline justify-between gap-4">
        <dt className="font-normal text-muted-foreground">Subtotal</dt>
        <dd className="font-medium tabular-nums text-foreground">
          {subtotalFormatted}
        </dd>
      </div>

      {discountAmount > 0 && (
        <div className="flex items-baseline justify-between gap-4">
          <dt className="font-normal text-muted-foreground">Discount</dt>
          <dd className="font-medium tabular-nums text-emerald-700">
            −{discountFormatted}
          </dd>
        </div>
      )}

      <div className="flex items-baseline justify-between gap-4">
        <dt className="font-normal text-muted-foreground">
          {isTaxInclusive ? "Tax (included)" : "Tax"}
        </dt>
        <dd className="font-medium tabular-nums text-foreground">
          {taxFormatted}
        </dd>
      </div>

      <div className="flex items-baseline justify-between gap-4 border-t border-dashed border-border pt-4">
        <dt className="text-base font-semibold text-foreground">Total due</dt>
        <dd className="flex items-baseline gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {currency}
          </span>
          <span
            className={cn(
              "font-semibold tracking-tight tabular-nums text-foreground",
              compact ? "text-xl" : "text-2xl",
            )}
          >
            {totalFormatted}
          </span>
        </dd>
      </div>
    </dl>
  );

  const desktopSummaryCard = (
    <div className="overflow-hidden rounded-2xl border border-border/80 bg-background shadow-[0_18px_48px_-18px_rgba(10,10,10,0.16)]">
      <div className="relative overflow-hidden bg-[#0A0A0A] px-7 py-6 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-30">
          <OrderSummaryPattern />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0A0A0A] via-[#0A0A0A]/75 to-transparent"
        />
        <h2 className="relative text-xl font-semibold tracking-tight text-white">
          Order summary
        </h2>
      </div>

      <div className="space-y-6 p-7">
        {summaryItemsList(false)}
        {summaryBenefits}
        {discountBlock("desktop-checkout")}
        {totalsLedger(false)}
      </div>
    </div>
  );

  const primaryThumb =
    checkout.product?.medias?.[0]?.public_url ??
    cart?.items[0]?.thumbnail_url ??
    null;
  const primaryTitle =
    checkout.product?.name ?? cart?.items[0]?.name ?? "Order summary";

  return (
    <div className="lg:grid lg:min-h-[calc(100vh-8rem)] lg:grid-cols-[minmax(0,0.96fr)_minmax(0,1.04fr)]">
      <aside className="border-b border-border bg-[#F7F8FA] lg:col-start-2 lg:row-start-1 lg:border-b-0 lg:border-l">
        <div className="lg:hidden">
          <button
            type="button"
            onClick={() => setSummaryOpen((prev) => !prev)}
            aria-expanded={summaryOpen}
            aria-controls="mobile-checkout-summary"
            className="flex w-full items-center justify-between gap-3 bg-[#0A0A0A] px-5 py-3.5 text-left text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative size-10 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-white">
                <ProductImage
                  src={primaryThumb}
                  alt={primaryTitle}
                  fill
                  className="object-contain object-center p-0.5"
                  sizes="40px"
                />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-white">
                  {primaryTitle}
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-normal text-white/70">
                  <span>{summaryOpen ? "Hide details" : "View breakdown"}</span>
                  <ChevronDown
                    size={13}
                    className={cn(
                      "transition-transform duration-200 motion-reduce:transition-none",
                      summaryOpen && "rotate-180",
                    )}
                  />
                </span>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[11px] font-normal text-white/65">
                {currency}
              </p>
              <p className="text-base font-semibold leading-tight tabular-nums text-white">
                {totalFormatted}
              </p>
            </div>
          </button>

          {summaryOpen && (
            <div
              id="mobile-checkout-summary"
              className="space-y-5 border-t border-border bg-white px-5 py-5"
            >
              {summaryItemsList(true)}
              {summaryBenefits}
              {discountBlock("mobile-checkout")}
              {totalsLedger(true)}
            </div>
          )}
        </div>

        <div className="hidden lg:sticky lg:top-8 lg:block">
          <div className="mx-auto max-w-[33rem] px-8 py-12 xl:ml-14 xl:mr-auto xl:px-0">
            {desktopSummaryCard}
          </div>
        </div>
      </aside>

      <div className="bg-background lg:col-start-1 lg:row-start-1">
        <form
          onSubmit={handlePay}
          noValidate
          className="mx-auto max-w-[30rem] space-y-8 px-6 py-8 sm:px-8 lg:ml-auto lg:mr-14 lg:px-0 lg:py-12"
        >
          <header className="space-y-4">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 text-sm font-normal text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <ArrowLeft size={15} />
              <span>{backLabel}</span>
            </Link>

            <div className="space-y-2">
              <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-[2.25rem]">
                Checkout
              </h1>
              <p className="text-[15px] font-normal text-muted-foreground">
                Your purchase will be available in your account after payment.
              </p>
            </div>
          </header>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
            >
              <CircleAlert size={18} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <section aria-labelledby="account-details-heading" className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2
                id="account-details-heading"
                className="text-lg font-semibold tracking-tight text-foreground"
              >
                {isSignedIn ? "Account details" : "Contact details"}
              </h2>
              {isSignedIn && (
                <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                  <CircleCheck size={16} />
                  Signed in
                </span>
              )}
            </div>

            {isSignedIn ? (
              <div className="space-y-4">
                {lockedName ? (
                  <div className="space-y-1.5">
                    <span className="block text-sm font-medium text-foreground">
                      Full name
                    </span>
                    <div className="flex min-h-12 items-center gap-3 rounded-xl border border-border bg-[#F8F9FB] px-3.5 text-[15px] text-foreground select-text">
                      <User
                        size={17}
                        className="shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 truncate">
                        {lockedName}
                      </span>
                      <Lock
                        size={15}
                        className="shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-name"
                      className="block text-sm font-medium text-foreground"
                    >
                      Full name
                    </label>
                    <div className="relative">
                      <User
                        size={17}
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
                      />
                      <input
                        id="checkout-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your full name"
                        className="h-12 w-full rounded-xl border border-border bg-background pr-3.5 pl-10 text-[15px] text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <span className="block text-sm font-medium text-foreground">
                    Email address
                  </span>
                  <div className="flex min-h-12 items-center gap-3 rounded-xl border border-border bg-[#F8F9FB] px-3.5 text-[15px] text-foreground select-text">
                    <Mail
                      size={17}
                      className="shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {lockedEmail}
                    </span>
                    <Lock
                      size={15}
                      className="shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <p className="text-sm font-normal text-muted-foreground">
                  Receipts and downloads go to this account.{" "}
                  <Link
                    href={`${basePath}/account/profile`}
                    className="font-medium text-foreground underline underline-offset-4 hover:opacity-75"
                  >
                    Edit profile
                  </Link>
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-name"
                    className="block text-sm font-medium text-foreground"
                  >
                    Full name
                  </label>
                  <div className="relative">
                    <User
                      size={17}
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                      id="checkout-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Rahul Sharma"
                      className="h-12 w-full rounded-xl border border-border bg-background pr-3.5 pl-10 text-[15px] text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-email"
                    className="block text-sm font-medium text-foreground"
                  >
                    Email address
                  </label>
                  <div className="relative">
                    <Mail
                      size={17}
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
                    />
                    <input
                      id="checkout-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="h-12 w-full rounded-xl border border-border bg-background pr-3.5 pl-10 text-[15px] text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                    />
                  </div>
                  <p className="text-xs font-normal text-muted-foreground">
                    Your receipt and order access link are sent here.
                  </p>
                </div>
              </div>
            )}
          </section>

          <section aria-labelledby="payment-heading" className="space-y-5">
            <div className="space-y-1">
              <h2
                id="payment-heading"
                className="text-xl font-bold tracking-tight text-neutral-950"
              >
                Payment
              </h2>
              <p className="text-sm font-normal text-muted-foreground">
                {paymentSubtitle}
              </p>
            </div>

            <div className="space-y-4">
              {billingCountry === "IN" && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-state"
                    className="block text-sm font-medium text-foreground"
                  >
                    Billing state (India)
                  </label>
                  <select
                    id="checkout-state"
                    value={billingState}
                    onChange={(e) => setBillingState(e.target.value)}
                    className="h-12 w-full rounded-xl border border-border bg-background px-3.5 text-[15px] text-foreground focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                  >
                    {INDIA_STATES.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {billingCountry !== "IN" &&
                checkout.customer_billing_address_fields?.state && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-state-input"
                      className="block text-sm font-medium text-foreground"
                    >
                      Billing state / region
                    </label>
                    <input
                      id="checkout-state-input"
                      type="text"
                      value={billingState}
                      onChange={(e) => setBillingState(e.target.value)}
                      placeholder="e.g. US-CA"
                      className="h-12 w-full rounded-xl border border-border bg-background px-3.5 text-[15px] text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                    />
                  </div>
                )}
            </div>

            <div className="space-y-3">
              <Button
                type="submit"
                size="lg"
                className={cn(
                  "relative h-14 w-full overflow-hidden rounded-xl border-neutral-950 bg-neutral-950 text-[15px] font-medium normal-case tracking-normal text-white tabular-nums transition-all hover:bg-neutral-800 disabled:opacity-95",
                  paymentStage === "processing" && "bg-neutral-900",
                )}
                disabled={submitting}
              >
                {paymentStage === "processing" ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span className="animate-pulse">Processing...</span>
                  </>
                ) : paymentStage === "waiting" ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Waiting for payment...</span>
                  </>
                ) : paymentStage === "verifying" ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Verifying payment...</span>
                  </>
                ) : paymentStage === "success" ? (
                  <>
                    <Check size={18} className="text-emerald-400" />
                    <span>Payment successful</span>
                  </>
                ) : isFreeOrder ? (
                  <>
                    <span>Complete order</span>
                    <ArrowRight size={17} />
                  </>
                ) : (
                  <>
                    <span>Pay {totalFormatted}</span>
                    <ArrowRight size={17} />
                  </>
                )}
              </Button>

              <p className="flex items-center justify-center gap-1.5 text-xs font-normal text-muted-foreground">
                <LockKeyhole size={14} className="shrink-0" />
                <span>
                  {isFreeOrder
                    ? "Verified checkout on Repalis Marketplace"
                    : `Encrypted payment verified via ${processorName}`}
                </span>
              </p>
            </div>
          </section>
        </form>
      </div>

      {(paymentStage === "verifying" || paymentStage === "success") && (
        <div
          role="dialog"
          aria-modal="true"
          aria-live="polite"
          aria-label={
            paymentStage === "success"
              ? "Payment successful"
              : "Verifying payment"
          }
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px] animate-in fade-in duration-200 motion-reduce:animate-none"
        >
          <div
            className={cn(
              "w-full max-w-sm overflow-hidden rounded-2xl border bg-background p-7 text-center shadow-2xl transition-colors duration-300",
              paymentStage === "success"
                ? "border-emerald-200"
                : "border-border",
            )}
          >
            {paymentStage === "success" ? (
              <div className="checkout-anim-pop space-y-5">
                <div className="relative mx-auto flex size-20 items-center justify-center">
                  <span
                    aria-hidden="true"
                    className="checkout-anim-ring absolute inset-0 rounded-full bg-emerald-400/30"
                  />
                  <span
                    aria-hidden="true"
                    className="checkout-anim-ring-delayed absolute inset-0 rounded-full bg-emerald-400/20"
                  />
                  <div className="relative flex size-16 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-xl shadow-emerald-500/30">
                    <svg
                      viewBox="0 0 32 32"
                      fill="none"
                      aria-hidden="true"
                      className="size-8"
                    >
                      <path
                        d="M7 16.5L13 22.5L25 10.5"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="checkout-anim-check"
                      />
                    </svg>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-2xl font-semibold tracking-tight text-emerald-700">
                    Payment successful
                  </h3>
                  <p className="text-sm font-normal text-muted-foreground">
                    {isFreeOrder
                      ? "Your order is confirmed."
                      : `${totalFormatted} received via ${processorName}.`}
                  </p>
                </div>

                <div className="space-y-2.5 pt-1">
                  <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-medium text-emerald-700">
                    <CircleCheck size={14} />
                    <span>Redirecting to your orders...</span>
                  </div>
                  <div className="mx-auto h-1 w-44 overflow-hidden rounded-full bg-emerald-100">
                    <div className="checkout-anim-progress h-full w-full rounded-full bg-emerald-500" />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="relative mx-auto flex size-16 items-center justify-center rounded-full bg-neutral-100">
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border-2 border-neutral-900/20 border-t-neutral-900 animate-spin"
                  />
                  <LockKeyhole size={22} className="text-neutral-900" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-xl font-semibold tracking-tight text-foreground">
                    Verifying payment...
                  </h3>
                  <p className="text-sm font-normal text-muted-foreground">
                    Confirming your transaction securely.
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 rounded-full border border-border bg-[#F8F9FB] px-3.5 py-1.5 text-xs font-medium text-muted-foreground">
                  <span className="size-2 rounded-full bg-amber-500 animate-pulse" />
                  <span>Verifying signature</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
