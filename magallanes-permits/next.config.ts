import type { NextConfig } from 'next';
const trackingDevHost = process.env.NEXT_PUBLIC_TRACKING_BASE_URL ? new URL(process.env.NEXT_PUBLIC_TRACKING_BASE_URL).hostname : undefined;
const config: NextConfig = {devIndicators:false, allowedDevOrigins:trackingDevHost?[trackingDevHost]:[], serverExternalPackages:[], async headers(){return [{source:'/:path*',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},{key:'X-Frame-Options',value:'SAMEORIGIN'}]}];}};
export default config;
