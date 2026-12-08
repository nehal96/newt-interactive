import dynamic from "next/dynamic";
import { IM_Fell_English } from "next/font/google";
import { SeoHead } from "@ui/article";
import meta from "./meta";

const display = IM_Fell_English({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-campaign-display",
  preload: false,
});

const PlasseyCampaign = dynamic(
  () => import("./figures").then((m) => m.PlasseyCampaign),
  { ssr: false }
);

const metadata = meta;

const PlasseyPage = () => (
  <div className={display.variable}>
    <SeoHead metadata={metadata} />
    <h1 className="sr-only">{metadata.title}</h1>
    <PlasseyCampaign />
  </div>
);

export default PlasseyPage;
