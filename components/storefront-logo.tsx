"use client";

import { PackageCheck } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

export function StorefrontLogo({ name, src }: { name: string; src: string | null }) {
  const [unavailable, setUnavailable] = useState(false);
  if (unavailable || !src) return <PackageCheck size={40} aria-hidden="true" />;
  return <div className="storefront-shop-logo">
    <Image src={src} alt={`Logo de ${name}`} width={96} height={96}
      className="h-full w-full object-contain" unoptimized referrerPolicy="no-referrer" onError={() => setUnavailable(true)} />
  </div>;
}
