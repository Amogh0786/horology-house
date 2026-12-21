export interface StorePublicConfig {
  storeName: string;
  legalAddress: string;
  shortAddress: string;
  gstin: string | null;
  conciergeEmail: string | null;
}

/**
 * Public, non-secret storefront business identity.
 * Configured via NEXT_PUBLIC_STORE_* variables in Vercel so legal details
 * can be updated without modifying source code.
 */
export function getStorePublicConfig(): StorePublicConfig {
  const storeName = process.env.NEXT_PUBLIC_STORE_NAME?.trim() || "Horology House";
  const legalAddress =
    process.env.NEXT_PUBLIC_STORE_ADDRESS?.trim() || "42 Lavelle Road, Bengaluru, Karnataka 560001";
  const shortAddress =
    process.env.NEXT_PUBLIC_STORE_SHORT_ADDRESS?.trim() ||
    "Lavelle Road Flagship, Bengaluru 560001";
  const gstinRaw = process.env.NEXT_PUBLIC_STORE_GSTIN?.trim();
  const emailRaw = process.env.NEXT_PUBLIC_STORE_CONCIERGE_EMAIL?.trim();

  return {
    storeName,
    legalAddress,
    shortAddress,
    gstin: gstinRaw && gstinRaw.length > 0 ? gstinRaw : null,
    conciergeEmail: emailRaw && emailRaw.length > 0 ? emailRaw : null,
  };
}
