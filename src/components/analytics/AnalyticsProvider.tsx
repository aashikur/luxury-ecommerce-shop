'use client';

import React, { useEffect, useRef } from 'react';
import Script from 'next/script';
import { usePathname } from 'next/navigation';
import {
  captureUrlAttribution,
  setAnalyticsConfig,
  trackPageView,
} from '@/lib/analytics/tracker';

interface AnalyticsProviderProps {
  tracking?: {
    metaPixelId?: string;
    gtmId?: string;
    ga4MeasurementId?: string;
    clarityProjectId?: string;
    tiktokPixelId?: string;
  };
  features?: {
    gtmEnabled?: boolean;
    tiktokPixelEnabled?: boolean;
    clarityEnabled?: boolean;
  };
}

/**
 * Hybrid Lazy Analytics Loader
 * - Uses strategy="lazyOnload" so third-party pixels never block LCP or main thread.
 * - Mode A (GTM): Loads GTM only and routes all events to window.dataLayer.
 * - Mode B (Direct Fast): Conditionally loads configured Meta, TikTok, GA4 scripts.
 */
export default function AnalyticsProvider({ tracking, features }: AnalyticsProviderProps) {
  const pathname = usePathname();
  const isFirstRender = useRef(true);

  const gtmId = tracking?.gtmId?.trim() || '';
  const metaPixelId = tracking?.metaPixelId?.trim() || '';
  const tiktokPixelId = tracking?.tiktokPixelId?.trim() || '';
  const ga4Id = tracking?.ga4MeasurementId?.trim() || '';
  const clarityId = tracking?.clarityProjectId?.trim() || '';

  const isGtmMode = Boolean(features?.gtmEnabled && gtmId);
  const isMetaActive = !isGtmMode && Boolean(metaPixelId);
  const isTikTokActive = !isGtmMode && Boolean(features?.tiktokPixelEnabled && tiktokPixelId);
  const isGa4Active = !isGtmMode && Boolean(ga4Id);
  const isClarityActive = Boolean(features?.clarityEnabled && clarityId);

  useEffect(() => {
    setAnalyticsConfig({
      gtmMode: isGtmMode,
      metaEnabled: isMetaActive,
      tiktokEnabled: isTikTokActive,
      ga4Enabled: isGa4Active,
    });
    captureUrlAttribution();
  }, [isGtmMode, isMetaActive, isTikTokActive, isGa4Active]);

  // Fire PageView only on subsequent client-side soft navigations (prevents 2x on initial SSR load)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    trackPageView();
  }, [pathname]);

  return (
    <>
      {/* 1. GTM Container Mode */}
      {isGtmMode && (
        <Script
          id="aurem-gtm-loader"
          strategy="lazyOnload"
          dangerouslySetInnerHTML={{
            __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`,
          }}
        />
      )}

      {/* 2. Direct Fast Mode: Meta Pixel (Facebook & Instagram) */}
      {isMetaActive && (
        <Script
          id="aurem-meta-pixel"
          strategy="lazyOnload"
          dangerouslySetInnerHTML={{
            __html: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${metaPixelId}');fbq('track','PageView');`,
          }}
        />
      )}

      {/* 3. Direct Fast Mode: TikTok Pixel */}
      {isTikTokActive && (
        <Script
          id="aurem-tiktok-pixel"
          strategy="lazyOnload"
          dangerouslySetInnerHTML={{
            __html: `!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=document.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${tiktokPixelId}');ttq.page();}(window,document,'ttq');`,
          }}
        />
      )}

      {/* 4. Direct Fast Mode: Google Analytics 4 (Google & YouTube Ads) */}
      {isGa4Active && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${ga4Id}`}
            strategy="lazyOnload"
          />
          <Script
            id="aurem-ga4-init"
            strategy="lazyOnload"
            dangerouslySetInnerHTML={{
              __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga4Id}');`,
            }}
          />
        </>
      )}

      {/* 5. Microsoft Clarity (Free Session Replay & Heatmaps) */}
      {isClarityActive && (
        <Script
          id="aurem-clarity"
          strategy="lazyOnload"
          dangerouslySetInnerHTML={{
            __html: `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarityId}");`,
          }}
        />
      )}
    </>
  );
}
