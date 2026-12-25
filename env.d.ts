// TypeScript environment variable augmentation for Cloudinary in Next.js.
// Keeps `process.env` access type-safe across server and client boundaries.
export {};

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      CLOUDINARY_CLOUD_NAME?: string;
      CLOUDINARY_API_KEY?: string;
      CLOUDINARY_API_SECRET?: string;
      NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: string;
      NEXT_PUBLIC_CLOUDINARY_API_KEY?: string;
    }
  }
}
