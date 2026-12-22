import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import "./style.css";

export const metadata = {
  title: "RankRush — Independent product leaderboard",
  description:
    "List your product, share your link, climb the board. No paid ranking.",
};

const themeScript = `(function(){try{localStorage.setItem('rr-theme','light');document.documentElement.setAttribute('data-theme','light');}catch(e){document.documentElement.setAttribute('data-theme','light');}})();`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
        />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
