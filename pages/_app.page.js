import Head from "next/head";
import { Analytics } from "@vercel/analytics/next";
import "../styles/globals.css";
// Not unused: next/font emits its @font-face rules into the chunk of whatever
// *page* module imports it, and _document isn't one.
import "@lib/fonts";
// Whatever _app reaches ships on every route: deep-import only.

function MyApp({ Component, pageProps }) {
  return (
    <>
      <Head>
        <link rel="icon" href="/favicon.ico" />
        <link
          rel="alternate"
          type="application/rss+xml"
          title="Newt Interactive"
          href="/feed.xml"
        />
        {/* Must equal Tailwind's glass.pane — Safari tints its overscroll
            strip with this, and drift shows as a band above the navbar. */}
        <meta key="theme-color" name="theme-color" content="#EBE9F9" />
      </Head>
      <Component {...pageProps} />
      <Analytics />
    </>
  );
}

export default MyApp;
