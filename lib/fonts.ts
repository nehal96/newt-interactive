/* Every webfont the site uses, self-hosted by next/font. */
import {
  Bebas_Neue,
  DM_Serif_Display,
  Fira_Mono,
  IM_Fell_English,
  Inter,
  Libre_Baskerville,
  Righteous,
} from "next/font/google";

const ui = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-ui",
});

const title = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  variable: "--font-title",
});

const mono = Fira_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-mono",
});

const logo = Righteous({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  variable: "--font-logo",
});

// Apart from `title` so that only text using it fetches it.
const titleItalic = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  style: "italic",
  display: "swap",
  variable: "--font-title-italic",
  preload: false,
});

// `preload: false` — every face loaded here is otherwise preloaded on every page.
const quote = Libre_Baskerville({
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-quote",
  preload: false,
});

const evangelion = Bebas_Neue({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  variable: "--font-evangelion",
  preload: false,
});

const campaign = IM_Fell_English({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-campaign",
  preload: false,
});

export const fontVariables = [ui, title, titleItalic, mono, logo, quote, evangelion, campaign]
  .map((font) => font.variable)
  .join(" ");
