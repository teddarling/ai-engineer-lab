import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";
import { SiteHeader } from "~/components/site-header";
import { CourseModeProvider, useCourseMode } from "~/course-mode";
import "./app.css";

/** The HTML shell every route renders into. */
export function Layout({ children }: { readonly children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <title>AI Engineer Lab</title>
        <Meta />
        <Links />
      </head>
      <body className="min-h-screen font-sans">
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

function Header() {
  const { on, setOn } = useCourseMode();
  return <SiteHeader courseMode={on} onCourseModeChange={setOn} />;
}

export default function App() {
  return (
    <CourseModeProvider>
      <Header />
      <Outlet />
    </CourseModeProvider>
  );
}

/** Shown while a route's clientLoader runs in the browser. */
export function HydrateFallback() {
  return <p className="p-8 text-muted-foreground">Loading…</p>;
}
