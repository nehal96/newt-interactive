import { Footer, Navbar } from "@ui/site";

const PageShell = ({ children }: { children: React.ReactNode }) => (
  <div className="flex min-h-screen flex-col">
    <a
      href="#main"
      className="sr-only rounded-md bg-paper px-3 py-2 font-ui text-sm text-ink-900 focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50"
    >
      Skip to content
    </a>
    <Navbar />
    <main id="main" className="flex-auto">
      {children}
    </main>
    <Footer />
  </div>
);

export default PageShell;
