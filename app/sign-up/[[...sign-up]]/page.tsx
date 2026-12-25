import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";
import {
  AuthBillboard,
  clerkAuthElements,
  clerkAuthOptions,
} from "@/components/auth/auth-billboard";

export default function SignUpPage() {
  return (
    <AuthBillboard
      badge="SIGN UP"
      title={
        <>
          Create your
          <br />
          AdMuse account
        </>
      }
      subtitle="Start creating polished product ads in minutes."
      imageSrc="/admuse-assets/samples/samples (6).png"
      imageAlt="Mint wireless studio headphones product ad"
      calloutText="Turn products into stunning ads"
      imageSide="left"
    >
      <Suspense
        fallback={
          <div className="h-72 rounded-card border border-ink-border/30 bg-cream-subtle/50 animate-pulse" />
        }
      >
        <SignUp
          appearance={{
            options: clerkAuthOptions,
            elements: clerkAuthElements,
          }}
        />
      </Suspense>
    </AuthBillboard>
  );
}
