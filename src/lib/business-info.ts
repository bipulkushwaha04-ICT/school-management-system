/**
 * Verified public business information.
 * Unknown values stay null so the UI can show an honest placeholder instead of
 * inventing contact details. Fill these in when the details are confirmed.
 */
export const BUSINESS_INFO = {
  productName: "SikhyaSetu",
  tagline: "One connected platform for smarter school management.",
  location: "Harion-8 (Betali), Sarlahi, Nepal",
  supportEmail: null as string | null,
  phone: null as string | null,
  website: null as string | null,
  social: [] as { label: string; href: string }[],
};
