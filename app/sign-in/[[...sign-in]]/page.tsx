import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";
import {
  AuthBillboard,
  clerkAuthElements,
  clerkAuthOptions,
} from "@/components/auth/auth-billboard";

export default function SignInPage() {
  return (
    <AuthBillboard
      badge="SIGN IN"
      title={
        <>
          Continue
          <br />
          with AdMuse
        </>
      }
      subtitle="Sign in to create, edit, and generate product ads with AI."
      imageSrc="/admuse-assets/samples/samples (5).png"
      imageAlt="Lumière perfume bottle product ad"
      calloutText="Turn your products into stunning ads with AI"
      imageSide="right"
    >
      <Suspense
        fallback={
          <div className="h-64 rounded-card border border-ink-border/30 bg-cream-subtle/50 animate-pulse" />
        }
      >
        <SignIn
          appearance={{
            options: clerkAuthOptions,
            elements: clerkAuthElements,
          }}
        />
      </Suspense>
    </AuthBillboard>
  );
}
