import { useEffect, useState } from "react";
import { FileText } from "lucide-react";

interface SiteAvatarProps {
  name: string;
  url: string;
  isSecureNote: boolean;
  size: "sm" | "lg";
  showFavicon?: boolean;
}

const AVATAR_COLORS = [
  "#D32D27",
  "#2563EB",
  "#059669",
  "#D97706",
  "#7C3AED",
  "#0891B2",
  "#DB2777",
];

function colorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export function extractDomain(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed === "http://" || trimmed === "https://" || trimmed === "http://sn") {
    return null;
  }

  // LastPass Android stocke parfois les apps sous forme androidapp://com.exemple.app
  const androidMatch = trimmed.match(/androidapp:\/\/([a-zA-Z0-9._-]+)/i);
  if (androidMatch) {
    const pkg = androidMatch[1].split(".");
    if (pkg.length >= 2) {
      return `${pkg[1]}.${pkg[0]}`.toLowerCase();
    }
    return null;
  }

  try {
    const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      !host.includes(".") ||
      host === "localhost" ||
      host.endsWith(".local") ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
    ) {
      return null;
    }
    return host;
  } catch {
    return null;
  }
}

export function SiteAvatar({
  name,
  url,
  isSecureNote,
  size,
  showFavicon = true,
}: SiteAvatarProps) {
  const domain = !isSecureNote && showFavicon ? extractDomain(url) : null;
  // 0 = DuckDuckGo ip3, 1 = Google s2 (64px), 2 = fallback initiales
  const [stage, setStage] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    setStage(0);
  }, [domain, showFavicon, isSecureNote]);

  const cls = size === "lg" ? "avatar-lg" : "avatar-sm";

  if (isSecureNote) {
    return (
      <div className={`${cls} avatar-note`}>
        <FileText size={size === "lg" ? 24 : 16} />
      </div>
    );
  }

  const iconSrc =
    domain && stage === 0
      ? `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`
      : domain && stage === 1
        ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`
        : null;

  if (iconSrc) {
    return (
      <div className={`${cls} avatar-favicon`}>
        <img
          src={iconSrc}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            // Google s2 renvoie un globe générique 16x16 quand l'icône est absente
            if (stage === 1 && e.currentTarget.naturalWidth <= 16) {
              setStage(2);
            }
          }}
          onError={() => setStage((s) => (s === 0 ? 1 : 2))}
        />
      </div>
    );
  }

  return (
    <div className={cls} style={{ backgroundColor: colorForName(name) }}>
      {name.slice(0, 2).toUpperCase() || "?"}
    </div>
  );
}
