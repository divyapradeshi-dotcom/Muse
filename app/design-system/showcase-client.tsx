"use client";

import React, { useState } from "react";
import {
  Box,
  Download,
  Heart,
  Home,
  Image as ImageIcon,
  Lock,
  LogOut,
  Mail,
  Pencil,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  Zap,
} from "lucide-react";
import {
  ActionCard,
  AmbientGlow,
  Barcode,
  Button,
  Card,
  Checkbox,
  CornerFrame,
  ImageTile,
  Input,
  Pill,
  SideNav,
  TopNav,
} from "@/components/ui";

const COLOR_TOKENS = [
  { name: "Cream", hex: "#FAF6ED", swatchClass: "bg-cream border border-ink-border" },
  { name: "Ink", hex: "#0B0F1A", swatchClass: "bg-ink" },
  { name: "Mint", hex: "#CDEFE4", swatchClass: "bg-mint" },
  { name: "Teal", hex: "#6ECFC0", swatchClass: "bg-teal" },
  { name: "Yellow", hex: "#FFD45C", swatchClass: "bg-yellow" },
] as const;

const SPACING_STEPS = [
  { label: "8", sizeClass: "h-4 w-4" },
  { label: "16", sizeClass: "h-6 w-6" },
  { label: "24", sizeClass: "h-9 w-9" },
  { label: "32", sizeClass: "h-12 w-12" },
  { label: "48", sizeClass: "h-16 w-16" },
] as const;

const ASPECT_RATIOS = ["1:1", "4:5", "16:9"] as const;

export function DesignSystemShowcase() {
  const [activeTopNav, setActiveTopNav] = useState("pricing");
  const [activeSideNav, setActiveSideNav] = useState("home");
  const [selectedRatio, setSelectedRatio] = useState<(typeof ASPECT_RATIOS)[number]>("1:1");
  const [rememberMe, setRememberMe] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("admuse-secret");
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);

  return (
    <main className="min-h-screen bg-cream text-ink px-4 sm:px-8 py-6 max-w-[1440px] mx-auto space-y-6">
      {/* Top Navigation */}
      <TopNav
        items={[
          { id: "studio", label: "Studio", icon: <Box className="h-4 w-4" /> },
          { id: "pricing", label: "Pricing", icon: <Tag className="h-4 w-4" /> },
        ]}
        activeId={activeTopNav}
        onSelect={setActiveTopNav}
        credits={240}
        avatarSrc="/admuse-assets/samples/samples (1).png"
        avatarAlt="AdMuse user avatar"
      />

      {/* Hero Banner */}
      <CornerFrame className="px-5 sm:px-10 py-8 overflow-hidden">
        <AmbientGlow />
        <div
          className="pointer-events-none absolute left-10 top-1/2 -translate-y-1/2 h-64 w-64 rounded-pill border border-ink/5"
          aria-hidden="true"
        />

        <div className="relative grid grid-cols-1 lg:grid-cols-[1.15fr_1fr_auto] items-center gap-8">
          <div className="space-y-3">
            <h1 className="font-display text-5xl sm:text-hero font-bold uppercase tracking-tight leading-none text-ink">
              DESIGN
              <br />
              SYSTEM
            </h1>
            <p className="text-xs sm:text-sm uppercase tracking-[0.24em] text-ink-muted">
              THE VISUAL LANGUAGE OF ADMUSE
            </p>
          </div>

          <div className="w-full max-w-md mx-auto lg:mx-0">
            <div className="rounded-card overflow-hidden border border-ink-border/40 shadow-glow-teal aspect-[16/10] bg-cream-subtle">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/admuse-assets/samples/samples (1).png"
                alt="AdMuse editorial showcase visual"
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-6">
            <div className="space-y-2 text-xs font-medium tracking-[0.2em] uppercase text-ink">
              <div>COMPONENTS</div>
              <div>TOKENS</div>
              <div>PATTERNS</div>
              <div>GUIDELINES</div>
              <div className="h-0.5 w-14 bg-teal mt-3" />
            </div>
            <Barcode orientation="vertical" className="hidden sm:flex h-36" />
          </div>
        </div>
      </CornerFrame>

      {/* Row 1: Color Palette & Typography */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.45fr] gap-5">
        <Card title="COLOR PALETTE">
          <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-5 gap-3.5">
            {COLOR_TOKENS.map((color) => (
              <div key={color.name} className="space-y-2">
                <div
                  className={`aspect-square w-full rounded-inner ${color.swatchClass}`}
                />
                <div>
                  <div className="text-sm font-semibold text-ink">
                    {color.name}
                  </div>
                  <div className="text-xs text-ink-muted">{color.hex}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card title="TYPOGRAPHY">
          <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr_1fr] gap-6 items-center">
            <div className="font-display text-[84px] leading-none font-bold text-ink select-none">
              Aa
            </div>

            <div className="space-y-4">
              <div>
                <div className="font-display text-sm text-ink">
                  <span className="font-bold">Space Grotesk</span>{" "}
                  <span className="text-ink-muted">(Display)</span>
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  Bold for headlines and key sections
                </p>
              </div>
              <div>
                <div className="font-sans text-sm text-ink">
                  <span className="font-bold">Inter</span>{" "}
                  <span className="text-ink-muted">(Body)</span>
                </div>
                <p className="text-xs text-ink-muted mt-0.5">
                  Clean, readable, and versatile for UI and content
                </p>
              </div>
            </div>

            <div className="space-y-3 sm:border-l sm:border-ink-border sm:pl-6">
              <div>
                <div className="font-display text-2xl sm:text-3xl font-bold leading-none text-ink">
                  H1 HEADLINE
                </div>
                <div className="text-xs text-ink-muted mt-1">48 / Bold</div>
              </div>
              <div>
                <div className="font-display text-h2 font-semibold leading-tight text-ink">
                  H2 SUBHEAD
                </div>
                <div className="text-xs text-ink-muted mt-0.5">24 / Semibold</div>
              </div>
              <div>
                <div className="text-body font-normal text-ink">Body Text</div>
                <div className="text-xs text-ink-muted">16 / Regular</div>
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Row 2: Buttons, Pills/Tags, Form Elements, Cards/Containers */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        <Card title="BUTTONS">
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            >
              PRIMARY
            </Button>
            <Button
              variant="action"
              size="sm"
              leftIcon={<Zap className="h-3.5 w-3.5" />}
              loading={isLoadingDemo}
              onClick={() => {
                setIsLoadingDemo(true);
                setTimeout(() => setIsLoadingDemo(false), 900);
              }}
            >
              ACTION
            </Button>
            <Button variant="secondary" size="sm">
              SECONDARY
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Download className="h-3.5 w-3.5" />}
            >
              EXPORT
            </Button>
            <Button variant="ghost" size="sm">
              GHOST
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              ADD
            </Button>
          </div>
          <div className="mt-4 pt-3 border-t border-ink-border/60 flex items-center justify-between gap-2">
            <span className="text-xs text-ink-muted">Disabled state:</span>
            <Button variant="primary" size="sm" disabled>
              DISABLED
            </Button>
          </div>
        </Card>

        <Card title="PILLS / TAGS">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Pill
                variant="mint"
                icon={<Zap className="h-3 w-3 text-teal fill-teal" />}
              >
                PRO
              </Pill>
              <Pill variant="subtle">FREE</Pill>
              <Pill variant="outline">NEW</Pill>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Pill variant="mint" dot>
                AI ENHANCED
              </Pill>
              <Pill variant="outline" icon={<Box className="h-3 w-3" />}>
                GENERATED
              </Pill>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {ASPECT_RATIOS.map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setSelectedRatio(ratio)}
                  className="rounded-pill focus-visible:outline-2 focus-visible:outline-ink"
                >
                  <Pill
                    variant="subtle"
                    selected={selectedRatio === ratio}
                    interactive
                  >
                    {ratio}
                  </Pill>
                </button>
              ))}
            </div>
          </div>
        </Card>

        <Card title="FORM ELEMENTS">
          <div className="space-y-3">
            <Input
              type="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              icon={<Mail className="h-4 w-4" />}
              aria-label="Email address"
            />
            <Input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              icon={<Lock className="h-4 w-4" />}
              togglePassword
              aria-label="Password"
            />
            <div className="pt-1">
              <Checkbox
                id="remember-me-demo"
                label="Remember me"
                checked={rememberMe}
                onChange={setRememberMe}
              />
            </div>
          </div>
        </Card>

        <Card title="CARDS / CONTAINERS">
          <ActionCard
            icon={<ImageIcon className="h-5 w-5" />}
            title="Generate Ad"
            description="Create product ads with AI."
            onClick={() => {}}
          />
        </Card>
      </div>

      {/* Row 3: Image Styles, Navigation, Other Elements, Spacing */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        <Card title="IMAGE STYLES">
          <div className="grid grid-cols-3 gap-2.5">
            <ImageTile
              src="/admuse-assets/samples/samples (2).png"
              alt="Perfume bottle product sample"
            />
            <ImageTile
              src="/admuse-assets/samples/samples (3).png"
              alt="Floral product sample"
            />
            <ImageTile
              src="/admuse-assets/samples/samples (4).png"
              alt="Fabric texture sample"
            />
          </div>
        </Card>

        <Card title="NAVIGATION">
          <SideNav
            items={[
              { id: "home", label: "Home", icon: <Home className="h-4 w-4" /> },
              {
                id: "billing",
                label: "Plan & Billing",
                icon: <Zap className="h-4 w-4" />,
              },
              {
                id: "preferences",
                label: "Preferences",
                icon: <SlidersHorizontal className="h-4 w-4" />,
              },
              {
                id: "signout",
                label: "Sign Out",
                icon: <LogOut className="h-4 w-4" />,
              },
            ]}
            activeId={activeSideNav}
            onSelect={setActiveSideNav}
          />
        </Card>

        <Card title="OTHER ELEMENTS">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="icon" size="md" aria-label="Upload">
                <Upload className="h-4 w-4" />
              </Button>
              <Button variant="icon" size="md" aria-label="Download">
                <Download className="h-4 w-4" />
              </Button>
              <Button variant="icon" size="md" aria-label="Edit">
                <Pencil className="h-4 w-4" />
              </Button>
              <Button variant="icon" size="md" aria-label="Delete">
                <Trash2 className="h-4 w-4" />
              </Button>
              <Button variant="icon" size="md" aria-label="Favorite">
                <Heart className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex items-center justify-between gap-4 pt-1">
              <CornerFrame size="sm" className="h-12 w-20" />
              <Barcode orientation="horizontal" />
            </div>
          </div>
        </Card>

        <Card title="SPACING (8PT SYSTEM)">
          <div className="flex items-end justify-between gap-2 pt-4">
            {SPACING_STEPS.map((step) => (
              <div
                key={step.label}
                className="flex flex-col items-center gap-2.5"
              >
                <div className={`rounded-sm bg-mint ${step.sizeClass}`} />
                <span className="text-xs font-medium text-ink">
                  {step.label}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </main>
  );
}
