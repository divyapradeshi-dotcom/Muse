import { v2 as cloudinary } from 'cloudinary';

/**
 * Server-side Cloudinary Node SDK v2 configuration.
 *
 * Reads credentials from `.env` (loaded automatically by Next.js on the server).
 * Only import this module in Server Components, Server Actions, or Node.js Route Handlers —
 * never in Client Components or Edge runtime code, because CLOUDINARY_API_SECRET must stay server-only.
 */
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

export { cloudinary };
