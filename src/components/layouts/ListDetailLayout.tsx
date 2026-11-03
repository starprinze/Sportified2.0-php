import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props {
  list: ReactNode;
  detail: ReactNode;
  /** True when an item is selected. On narrow screens the detail then replaces the list. */
  hasSelection: boolean;
  onBack?: () => void;
  listLabel?: string;
  detailLabel?: string;
}

/**
 * Tablet-and-up list/detail split (768px and up shows both); on phones one pane
 * at a time with a Back button. Pages opt in; nothing uses it until Phase 4.
 */
export function ListDetailLayout({ list, detail, hasSelection, onBack, listLabel = "List", detailLabel = "Details" }: Props) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[320px_minmax(0,1fr)]">
      <section aria-label={listLabel} className={hasSelection ? "hidden md:block" : "block"}>{list}</section>
      <section aria-label={detailLabel} className={hasSelection ? "block" : "hidden md:block"}>
        {hasSelection && onBack && (
          <Button variant="ghost" size="sm" onClick={onBack} className="mb-3 gap-1.5 md:hidden">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back
          </Button>
        )}
        {detail}
      </section>
    </div>
  );
}
