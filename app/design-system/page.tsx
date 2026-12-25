import { notFound } from "next/navigation";
import { requireUserId } from "@/lib/auth";
import { DesignSystemShowcase } from "./showcase-client";

export default async function DesignSystemPage() {
  await requireUserId();

  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  return <DesignSystemShowcase />;
}
