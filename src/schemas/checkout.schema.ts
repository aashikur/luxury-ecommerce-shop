export const BD_PHONE_REGEX = /^01[3-9]\d{8}$/;

export const DELIVERY_ZONES = [
  'INSIDE_DHAKA',
  'DHAKA_SUBURBS',
  'OUTSIDE_DHAKA',
] as const;

export type DeliveryZone = (typeof DELIVERY_ZONES)[number];

export interface GuestCheckoutInput {
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  deliveryZone: DeliveryZone;
}

export interface ValidationResult<T> {
  success: boolean;
  data?: T;
  errors?: Partial<Record<keyof T, string>>;
}

/**
 * Shared validation for the Bangladeshi 3-field guest checkout + delivery zone.
 * Usable in both client forms and server route handlers without extra dependencies.
 */
export function validateGuestCheckout(
  raw: Partial<GuestCheckoutInput>
): ValidationResult<GuestCheckoutInput> {
  const errors: Partial<Record<keyof GuestCheckoutInput, string>> = {};

  const customerName = (raw.customerName ?? '').trim();
  const customerPhone = (raw.customerPhone ?? '').trim();
  const shippingAddress = (raw.shippingAddress ?? '').trim();
  const deliveryZone = raw.deliveryZone;

  if (customerName.length < 2) {
    errors.customerName = 'Full name must be at least 2 characters.';
  }

  if (!BD_PHONE_REGEX.test(customerPhone)) {
    errors.customerPhone = 'Enter a valid 11-digit BD mobile number (e.g. 017XXXXXXXX).';
  }

  if (shippingAddress.length < 5) {
    errors.shippingAddress = 'Please provide a complete delivery address.';
  }

  if (!deliveryZone || !DELIVERY_ZONES.includes(deliveryZone)) {
    errors.deliveryZone = 'Select a valid delivery zone.';
  }

  if (Object.keys(errors).length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      customerName,
      customerPhone,
      shippingAddress,
      deliveryZone: deliveryZone as DeliveryZone,
    },
  };
}
