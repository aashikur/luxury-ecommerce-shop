'use client';

/**
 * Unified Client Analytics Facade (Zero-Bloat Event Bus)
 * Supports both GTM DataLayer Mode and Direct Fast Mode (Meta Pixel, TikTok, GA4).
 */

export interface ClientAnalyticsConfig {
  gtmMode: boolean;
  metaEnabled: boolean;
  tiktokEnabled: boolean;
  ga4Enabled: boolean;
}

export interface AttributionPayload {
  fbp?: string;
  fbc?: string;
  ttclid?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
}

export interface TrackItem {
  id: string;
  title: string;
  price: number;
  quantity: number;
  variant?: string;
  category?: string;
}

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    fbq?: (...args: unknown[]) => void;
    ttq?: {
      track: (event: string, data?: Record<string, unknown>) => void;
      page: () => void;
    };
    gtag?: (...args: unknown[]) => void;
  }
}

const ATTRIBUTION_KEY = 'aurem_attribution_v1';

let activeConfig: ClientAnalyticsConfig = {
  gtmMode: false,
  metaEnabled: false,
  tiktokEnabled: false,
  ga4Enabled: false,
};

export function setAnalyticsConfig(cfg: ClientAnalyticsConfig) {
  activeConfig = cfg;
}

function getCookie(name: string): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : '';
}

/**
 * Captures UTM parameters, fbclid, and ttclid on landing so attribution survives multi-page browsing.
 */
export function captureUrlAttribution() {
  if (typeof window === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search);
    const fbclid = params.get('fbclid');
    const ttclid = params.get('ttclid');
    const utmSource = params.get('utm_source');
    const utmMedium = params.get('utm_medium');
    const utmCampaign = params.get('utm_campaign');

    if (!fbclid && !ttclid && !utmSource && !utmMedium && !utmCampaign) return;

    const existingRaw = sessionStorage.getItem(ATTRIBUTION_KEY);
    const existing: Record<string, string> = existingRaw ? JSON.parse(existingRaw) : {};

    const updated: Record<string, string> = {
      ...existing,
      ...(utmSource ? { utmSource } : {}),
      ...(utmMedium ? { utmMedium } : {}),
      ...(utmCampaign ? { utmCampaign } : {}),
      ...(ttclid ? { ttclid } : {}),
      ...(fbclid ? { fbc: `fb.1.${Date.now()}.${fbclid}` } : {}),
    };

    sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage errors in private browsing
  }
}

/**
 * Returns consolidated attribution cookies + stored UTM/click IDs for POST /api/orders.
 */
export function getAttributionPayload(): AttributionPayload {
  if (typeof window === 'undefined') return {};
  try {
    const storedRaw = sessionStorage.getItem(ATTRIBUTION_KEY);
    const stored: AttributionPayload = storedRaw ? JSON.parse(storedRaw) : {};
    const fbpCookie = getCookie('_fbp');
    const fbcCookie = getCookie('_fbc');
    const ttclidCookie = getCookie('ttclid');

    return {
      fbp: fbpCookie || stored.fbp || '',
      fbc: fbcCookie || stored.fbc || '',
      ttclid: ttclidCookie || stored.ttclid || '',
      utmSource: stored.utmSource || '',
      utmMedium: stored.utmMedium || '',
      utmCampaign: stored.utmCampaign || '',
    };
  } catch {
    return {};
  }
}

function pushDataLayer(event: string, ecommerce: Record<string, unknown>, eventId?: string) {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ecommerce: null }); // Clear previous ecommerce object per GA4 spec
  window.dataLayer.push({
    event,
    ...(eventId ? { event_id: eventId } : {}),
    ecommerce,
  });
}

export function trackPageView() {
  if (typeof window === 'undefined') return;

  if (activeConfig.gtmMode) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: 'page_view', page_path: window.location.pathname });
    return;
  }

  if (activeConfig.metaEnabled && typeof window.fbq === 'function') {
    window.fbq('track', 'PageView');
  }
  if (activeConfig.tiktokEnabled && window.ttq?.page) {
    window.ttq.page();
  }
  if (activeConfig.ga4Enabled && typeof window.gtag === 'function') {
    window.gtag('event', 'page_view', { page_path: window.location.pathname });
  }
}

export function trackViewContent(item: {
  id: string;
  title: string;
  price: number;
  category?: string;
}) {
  if (typeof window === 'undefined') return;

  if (activeConfig.gtmMode) {
    pushDataLayer('view_item', {
      currency: 'BDT',
      value: item.price,
      items: [{ item_id: item.id, item_name: item.title, item_category: item.category, price: item.price, quantity: 1 }],
    });
    return;
  }

  if (activeConfig.metaEnabled && typeof window.fbq === 'function') {
    window.fbq('track', 'ViewContent', {
      content_ids: [item.id],
      content_name: item.title,
      content_type: 'product',
      value: item.price,
      currency: 'BDT',
    });
  }
  if (activeConfig.tiktokEnabled && window.ttq?.track) {
    window.ttq.track('ViewContent', {
      content_id: item.id,
      content_name: item.title,
      content_type: 'product',
      value: item.price,
      currency: 'BDT',
    });
  }
  if (activeConfig.ga4Enabled && typeof window.gtag === 'function') {
    window.gtag('event', 'view_item', {
      currency: 'BDT',
      value: item.price,
      items: [{ item_id: item.id, item_name: item.title, price: item.price, quantity: 1 }],
    });
  }
}

export function trackAddToCart(item: TrackItem) {
  if (typeof window === 'undefined') return;
  const value = item.price * item.quantity;

  if (activeConfig.gtmMode) {
    pushDataLayer('add_to_cart', {
      currency: 'BDT',
      value,
      items: [{ item_id: item.id, item_name: item.title, item_variant: item.variant, price: item.price, quantity: item.quantity }],
    });
    return;
  }

  if (activeConfig.metaEnabled && typeof window.fbq === 'function') {
    window.fbq('track', 'AddToCart', {
      content_ids: [item.id],
      content_name: item.title,
      content_type: 'product',
      value,
      currency: 'BDT',
    });
  }
  if (activeConfig.tiktokEnabled && window.ttq?.track) {
    window.ttq.track('AddToCart', {
      content_id: item.id,
      content_name: item.title,
      content_type: 'product',
      quantity: item.quantity,
      value,
      currency: 'BDT',
    });
  }
  if (activeConfig.ga4Enabled && typeof window.gtag === 'function') {
    window.gtag('event', 'add_to_cart', {
      currency: 'BDT',
      value,
      items: [{ item_id: item.id, item_name: item.title, item_variant: item.variant, price: item.price, quantity: item.quantity }],
    });
  }
}

export function trackInitiateCheckout(params: { items: TrackItem[]; value: number }) {
  if (typeof window === 'undefined' || params.items.length === 0) return;
  const numItems = params.items.reduce((sum, i) => sum + i.quantity, 0);

  if (activeConfig.gtmMode) {
    pushDataLayer('begin_checkout', {
      currency: 'BDT',
      value: params.value,
      items: params.items.map((i) => ({
        item_id: i.id,
        item_name: i.title,
        item_variant: i.variant,
        price: i.price,
        quantity: i.quantity,
      })),
    });
    return;
  }

  if (activeConfig.metaEnabled && typeof window.fbq === 'function') {
    window.fbq('track', 'InitiateCheckout', {
      content_ids: params.items.map((i) => i.id),
      content_type: 'product',
      num_items: numItems,
      value: params.value,
      currency: 'BDT',
    });
  }
  if (activeConfig.tiktokEnabled && window.ttq?.track) {
    window.ttq.track('InitiateCheckout', {
      contents: params.items.map((i) => ({
        content_id: i.id,
        content_name: i.title,
        quantity: i.quantity,
        price: i.price,
      })),
      value: params.value,
      currency: 'BDT',
    });
  }
  if (activeConfig.ga4Enabled && typeof window.gtag === 'function') {
    window.gtag('event', 'begin_checkout', {
      currency: 'BDT',
      value: params.value,
      items: params.items.map((i) => ({
        item_id: i.id,
        item_name: i.title,
        price: i.price,
        quantity: i.quantity,
      })),
    });
  }
}

export function trackPurchase(params: {
  orderNumber: string;
  totalAmount: number;
  items: TrackItem[];
  coupon?: string;
}) {
  if (typeof window === 'undefined') return;
  const eventId = params.orderNumber;
  const numItems = params.items.reduce((sum, i) => sum + i.quantity, 0);

  if (activeConfig.gtmMode) {
    pushDataLayer(
      'purchase',
      {
        transaction_id: params.orderNumber,
        currency: 'BDT',
        value: params.totalAmount,
        ...(params.coupon ? { coupon: params.coupon } : {}),
        items: params.items.map((i) => ({
          item_id: i.id,
          item_name: i.title,
          item_variant: i.variant,
          price: i.price,
          quantity: i.quantity,
        })),
      },
      eventId
    );
    return;
  }

  if (activeConfig.metaEnabled && typeof window.fbq === 'function') {
    window.fbq(
      'track',
      'Purchase',
      {
        content_ids: params.items.map((i) => i.id),
        content_type: 'product',
        num_items: numItems,
        value: params.totalAmount,
        currency: 'BDT',
        order_id: params.orderNumber,
      },
      { eventID: eventId }
    );
  }
  if (activeConfig.tiktokEnabled && window.ttq?.track) {
    window.ttq.track('CompletePayment', {
      contents: params.items.map((i) => ({
        content_id: i.id,
        content_name: i.title,
        quantity: i.quantity,
        price: i.price,
      })),
      value: params.totalAmount,
      currency: 'BDT',
    });
  }
  if (activeConfig.ga4Enabled && typeof window.gtag === 'function') {
    window.gtag('event', 'purchase', {
      transaction_id: params.orderNumber,
      currency: 'BDT',
      value: params.totalAmount,
      transport_type: 'beacon',
      items: params.items.map((i) => ({
        item_id: i.id,
        item_name: i.title,
        price: i.price,
        quantity: i.quantity,
      })),
    });
  }
}
