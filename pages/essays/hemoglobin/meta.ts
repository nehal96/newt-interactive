import { SITE_URL } from "@lib/links";
import { definePiece } from "@lib/piece";

export default definePiece({
  href: "/essays/hemoglobin",
  kind: "essay",
  title: "The Story of Hemoglobin",
  subtitle:
    "How a special protein in red blood cells transports oxygen around your body",
  description:
    "An interactive essay on how hemoglobin carries oxygen: its structure in 3D, how the heme iron catches and releases oxygen, and why cooperativity, the Bohr effect and BPG make delivery so precise.",
  keywords:
    "hemoglobin, red blood cells, oxygen transport, heme, cooperativity, Bohr effect, myoglobin, protein structure",
  published: "2026-06-23",
  cover: "/images/hemoglobin-illustration-red.png",
  ogImage: `${SITE_URL}/images/og/hemoglobin.jpg`,
  accent: "#872421",
  featured: true,
});
