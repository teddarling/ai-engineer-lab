import { Links, Meta, Outlet, Scripts, ScrollRestoration } from "react-router";
import { SiteHeader } from "~/components/site-header";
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

export default function App() {
  return (
    <>
      <SiteHeader courseMode={false} onCourseModeChange={() => {}} />
      <Outlet />
    </>
  );
}
