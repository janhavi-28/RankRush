import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import "./style.css";

export const metadata = {
  title: "RankRush — Independent product leaderboard",
  description:
    "Discover independent products and earn visibility through genuine engagement and referrals. No bidding, no payments.",
};

const themeScript = `(function(){try{var t=localStorage.getItem('rr-theme');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.setAttribute('data-theme',t);}catch(e){document.documentElement.setAttribute('data-theme','light');}})();`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
