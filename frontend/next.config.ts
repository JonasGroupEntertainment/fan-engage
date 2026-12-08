import type { NextConfig } from "next";
import { productionHostRedirectRules } from "./lib/canonical-host";

const authSensitiveHeaders = [
  { key: "Cache-Control", value: "private, no-store, no-cache, max-age=0, must-revalidate, no-transform" },
  { key: "CDN-Cache-Control", value: "no-store" },
  { key: "Vercel-CDN-Cache-Control", value: "no-store" },
];

const authSensitiveRoutes = [
  "/auth/:path*",
  "/logout",
  "/signout",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/onboarding",
  "/onboarding/:path*",
  "/premium",
  "/premium/:path*",
  "/account/:path*",
  "/me/:path*",
  "/admin/:path*",
  "/inbox/:path*",
  "/api/stripe/:path*",
];

// GA4: gtag.js from googletagmanager, collection on google-analytics and
// analytics.google. connect-src and img-src also keep `https:` so existing
// hosts (Supabase, Stripe, Sentry, Vercel) stay allowed.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com https://www.googletagmanager.com https://*.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://*.google-analytics.com https://*.googletagmanager.com https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://analytics.google.com https://*.googletagmanager.com https:",
  "frame-src https://challenges.cloudflare.com",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "uhovonrljcauaoctypbg.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  async headers() {
    return [
      ...authSensitiveRoutes.map((source) => ({
        source,
        headers: authSensitiveHeaders,
      })),
      {
        source: "/api/:path*",
        headers: [
          {
            key: "Access-Control-Allow-Origin",
            value: process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.fanengagepro.com",
          },
          {
            key: "Access-Control-Allow-Methods",
            value: "GET,POST,PUT,PATCH,DELETE,OPTIONS",
          },
          {
            key: "Access-Control-Allow-Headers",
            value: "Content-Type,Authorization,X-Requested-With",
          },
          {
            key: "Access-Control-Allow-Credentials",
            value: "true",
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: contentSecurityPolicy,
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "geolocation=(), microphone=(), camera=(), payment=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      ...productionHostRedirectRules(),
      {
        source: "/blakerichardson",
        destination: "/blake-richardson",
        permanent: false,
      },
      {
        source: "/shop",
        destination: "/marketplace",
        permanent: false,
      },
      {
        source: "/shop/:path*",
        destination: "/marketplace",
        permanent: false,
      },
      {
        source: "/pricing",
        destination: "/premium",
        permanent: false,
      },
      {
        source: "/pricing/:path*",
        destination: "/premium",
        permanent: false,
      },
      {
        source: "/plans",
        destination: "/premium",
        permanent: false,
      },
      {
        source: "/plans/:path*",
        destination: "/premium",
        permanent: false,
      },
      {
        source: "/support",
        destination: "/help",
        permanent: false,
      },
      {
        source: "/contact",
        destination: "/help",
        permanent: false,
      },
      {
        source: "/faq",
        destination: "/help",
        permanent: false,
      },
      {
        source: "/settings",
        destination: "/me",
        permanent: false,
      },
      // Query string is preserved by Next (prepareDestination merges the
      // incoming query). Middleware repeats these with an explicit copy so
      // ?ref= still survives if a request reaches the proxy.
      {
        source: "/create-account",
        destination: "/signup",
        permanent: false,
      },
      {
        source: "/join",
        destination: "/signup",
        permanent: false,
      },
      {
        source: "/events",
        destination: "/artists/raelynn/community",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
