import { useEffect, useState } from "react";
import { createVisitTracker } from "@/lib/visits/browserView";

export default function VisitTracking({ page, eligible }: { page: string; eligible: boolean }) {
  const [observe] = useState(createVisitTracker);
  const pathname = page.split(/[?#]/, 1)[0];
  useEffect(() => observe(pathname, eligible), [observe, pathname, eligible]);
  return null;
}
