import type { ButtonHTMLAttributes } from "react";

export const OPEN_HISTORY_EVENT = "portfolio:open-site-history";

export function openSiteHistory() {
  window.dispatchEvent(new Event(OPEN_HISTORY_EVENT));
}

export default function SiteHistoryTrigger(props: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick">) {
  return (
    <button
      {...props}
      type="button"
      onClick={(event) => {
        if (!event.defaultPrevented) openSiteHistory();
      }}
    />
  );
}
