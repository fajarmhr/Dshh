import { useEffect, useState } from "react";
import { ExternalLink, X } from "lucide-react";
import { openUrl } from "../lib/api";
import { CHANGELOG_URL, justUpgradedTo } from "../lib/whatsNew";

/**
 * Shown on the first start after an upgrade, with a link to the changelog on
 * the website. Stays until it is used or dismissed; the next start is quiet.
 */
export function WhatsNewToast() {
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    justUpgradedTo()
      .then(setVersion)
      .catch(() => {});
  }, []);

  if (!version) return null;

  return (
    <div
      role="status"
      className="w-[340px] rounded-lg border border-edge bg-bg-elev p-4 shadow-xl"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="text-sm font-semibold text-ink-hi">
          Dshh is now v{version}
        </div>
        <button onClick={() => setVersion(null)} className="tb-btn" title="Dismiss">
          <X size={14} />
        </button>
      </div>
      <p className="mt-1 text-[11.5px] leading-relaxed text-ink-dim">
        The update is in. The changelog lists what's new in this version.
      </p>
      <button
        onClick={() => {
          openUrl(CHANGELOG_URL).catch(() => {});
          setVersion(null);
        }}
        className="btn-primary mt-3 flex items-center gap-1.5"
      >
        <ExternalLink size={13} /> See the changelog
      </button>
    </div>
  );
}
