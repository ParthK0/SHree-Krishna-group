import { useEffect } from 'react';
import type { RouteConfig } from '../types/route.types';
import {
  ADDRESS_CITY,
  ADDRESS_COUNTRY,
  ADDRESS_STATE,
  BUSINESS_NAME,
  CONTACT_EMAIL,
  PHONE_NUMBER,
  WEBSITE_ORIGIN,
} from './constants';

export interface SEOOptions {
  title?: string;
  description?: string;
  canonicalPath?: string;
  ogImage?: string;
  type?: string;
  keywords?: string[];
  structuredData?: object;
  route?: RouteConfig | null;
  noIndex?: boolean;
}

function setMeta(attr: 'name' | 'property', key: string, val: string) {
  let tag = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', val);
}

function setCanonical(url: string) {
  let canonical = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', url);
}

/**
 * Unified SEO hook handling document title, meta tags, canonical link,
 * Open Graph tags, and JSON-LD structured data for standard pages and RouteConfig corridors.
 */
export function useSEO(options: SEOOptions) {
  const {
    title,
    description,
    canonicalPath = '',
    ogImage,
    type = 'website',
    keywords,
    structuredData,
    route,
    noIndex = false,
  } = options;

  useEffect(() => {
    const resolvedTitle = route?.seoTitle || title;
    const resolvedDesc = route?.metaDescription || description;
    if (!resolvedTitle || !resolvedDesc) return;

    const originalTitle = document.title;
    document.title = resolvedTitle;

    setMeta(
      'name',
      'robots',
      noIndex
        ? 'noindex, nofollow'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
    );

    setMeta('name', 'description', resolvedDesc);
    const resolvedKeywords = route?.keywords?.length ? route.keywords : keywords;
    if (resolvedKeywords && resolvedKeywords.length > 0) {
      setMeta('name', 'keywords', resolvedKeywords.join(', '));
    }

    const normalizedPath = canonicalPath
      ? canonicalPath.startsWith('/')
        ? canonicalPath
        : `/${canonicalPath}`
      : '';
    const fullCanonical =
      route?.canonicalUrl || `${WEBSITE_ORIGIN}${normalizedPath}`;

    setMeta('property', 'og:title', route?.ogTitle || resolvedTitle);
    setMeta('property', 'og:description', route?.ogDescription || resolvedDesc);
    setMeta('property', 'og:type', type);
    setMeta('property', 'og:url', fullCanonical);
    setMeta('name', 'twitter:title', route?.ogTitle || resolvedTitle);
    setMeta('name', 'twitter:description', route?.ogDescription || resolvedDesc);
    setCanonical(fullCanonical);

    const imgSource = route?.ogImage || ogImage;
    if (imgSource) {
      const fullImg = imgSource.startsWith('http')
        ? imgSource
        : `${WEBSITE_ORIGIN}${imgSource.startsWith('/') ? '' : '/'}${imgSource}`;
      setMeta('property', 'og:image', fullImg);
      setMeta('name', 'twitter:image', fullImg);
    }

    const schemaPayload = route
      ? {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'LocalBusiness',
              '@id': `${WEBSITE_ORIGIN}/#organization`,
              name: BUSINESS_NAME,
              url: WEBSITE_ORIGIN,
              telephone: `+91${PHONE_NUMBER}`,
              email: CONTACT_EMAIL,
              priceRange: '₹₹',
              image: `${WEBSITE_ORIGIN}/images/logo.png`,
              address: {
                '@type': 'PostalAddress',
                addressLocality: ADDRESS_CITY,
                addressRegion: ADDRESS_STATE,
                addressCountry: ADDRESS_COUNTRY,
              },
              areaServed: [
                { '@type': 'City', name: route.fromCity },
                { '@type': 'City', name: route.toCity },
                { '@type': 'Country', name: 'India' },
              ],
            },
            {
              '@type': 'Service',
              '@id': `${WEBSITE_ORIGIN}/${route.slug}/#service`,
              name: route.h1,
              serviceType: 'Freight and Logistics Transportation',
              description: route.metaDescription,
              provider: { '@type': 'LocalBusiness', name: BUSINESS_NAME },
              areaServed: {
                '@type': 'AdministrativeArea',
                name: `${route.fromCity} to ${route.toCity} Freight Corridor`,
              },
              hasOfferCatalog: {
                '@type': 'OfferCatalog',
                name: `${route.fromCity} to ${route.toCity} Truck Booking Services`,
                itemListElement: route.priceEstimates.map((item, index) => ({
                  '@type': 'Offer',
                  itemOffered: {
                    '@type': 'Service',
                    name: `${item.truckName} Transport`,
                    description: `${item.capacity} capacity - Ideal for ${item.idealFor}`,
                  },
                  priceSpecification: {
                    '@type': 'PriceSpecification',
                    priceCurrency: 'INR',
                    price: item.priceRange,
                  },
                  position: index + 1,
                })),
              },
            },
            {
              '@type': 'BreadcrumbList',
              '@id': `${WEBSITE_ORIGIN}/${route.slug}/#breadcrumb`,
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: WEBSITE_ORIGIN },
                { '@type': 'ListItem', position: 2, name: 'Routes', item: `${WEBSITE_ORIGIN}/routes` },
                {
                  '@type': 'ListItem',
                  position: 3,
                  name: `${route.fromCity} to ${route.toCity}`,
                  item: `${WEBSITE_ORIGIN}/${route.slug}`,
                },
              ],
            },
            ...(route.faqItems && route.faqItems.length > 0
              ? [
                  {
                    '@type': 'FAQPage',
                    '@id': `${WEBSITE_ORIGIN}/${route.slug}/#faq`,
                    mainEntity: route.faqItems.map((faq) => ({
                      '@type': 'Question',
                      name: faq.question,
                      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
                    })),
                  },
                ]
              : []),
          ],
        }
      : structuredData;

    let scriptTag: HTMLScriptElement | null = null;
    if (schemaPayload) {
      const scriptId = route
        ? `seo-schema-route-${route.slug}`
        : `seo-schema-${normalizedPath.replace(/[^a-zA-Z0-9_-]/g, '-') || 'page'}`;
      scriptTag = document.getElementById(scriptId) as HTMLScriptElement | null;
      if (!scriptTag) {
        scriptTag = document.createElement('script');
        scriptTag.id = scriptId;
        scriptTag.type = 'application/ld+json';
        document.head.appendChild(scriptTag);
      }
      scriptTag.textContent = JSON.stringify(schemaPayload);
    }

    return () => {
      document.title = originalTitle;
      if (noIndex) {
        setMeta(
          'name',
          'robots',
          'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
        );
      }
      if (scriptTag && scriptTag.parentNode) {
        scriptTag.parentNode.removeChild(scriptTag);
      }
    };
  }, [title, description, canonicalPath, ogImage, type, keywords, structuredData, route, noIndex]);
}
