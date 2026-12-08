import type { ReactNode } from "react";
import { SeoHead, type Metadata } from "@ui/article";

/** A campaign page: no site chrome, since the map fills the viewport. Its children hold one `Campaign`. */
export default function CampaignLayout({ metadata, children }: { metadata: Metadata; children: ReactNode }) {
  return (
    <>
      <SeoHead metadata={metadata} />
      <h1 className="sr-only">{metadata.title}</h1>
      {children}
    </>
  );
}
