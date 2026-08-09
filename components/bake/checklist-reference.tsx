import Image from "next/image";
import { ArrowLeft, Check } from "lucide-react";
import type { ReactNode } from "react";
import { AMBIENT_GLASS } from "@/components/ui/ambient";
import { cn } from "@/lib/cn";

const ISOLATED_NUMBER = /^\d+(?:[–-]\d+)?%?$/;

function renderWithIsolatedNumbers(text: string): ReactNode[] {
  return text.split(/(\d+(?:[–-]\d+)?%?)/g).map((part, index) =>
    ISOLATED_NUMBER.test(part) ? (
      <span key={index} dir="ltr" className="num">
        {part}
      </span>
    ) : (
      part
    )
  );
}

export interface ChecklistReferenceProps {
  id?: string;
  items: readonly string[];
  title?: string;
  imageUrl?: string;
  imageAlt?: string;
  imageWidth?: number;
  imageHeight?: number;
  transition?: string;
  decisionRule?: string;
  variant?: "default" | "pilot";
  emphasized?: boolean;
}

/**
 * Reference-only list. Bullets, not interactive (per QA: "the checklist
 * doesn't need to be tappable. It's just for reference"). Use this to
 * show the user what to LOOK FOR — they decide when to advance.
 * An optional reference photo sits between the title and the signs,
 * so "what done looks like" is visible right where the decision is made.
 */
export function ChecklistReference({
  id,
  items,
  title = "מתי להמשיך לשלב הבא",
  imageUrl,
  imageAlt,
  imageWidth = 1408,
  imageHeight = 768,
  transition,
  decisionRule,
  variant = "default",
  emphasized = false,
}: ChecklistReferenceProps) {
  if (items.length === 0) return null;
  return (
    <section
      id={id}
      aria-label={title}
      data-surface={variant === "pilot" ? "glass" : undefined}
      className={cn(
        variant === "pilot"
          ? "p-5 max-[340px]:p-4 transition-[background-color,border-color] duration-base ease-out"
          : "rounded-2xl bg-bg-2/50 p-5",
        variant === "pilot" && !emphasized && AMBIENT_GLASS,
        variant === "pilot" && emphasized &&
          "rounded-[2rem] border border-sage/45 bg-sage-bg/30 shadow-sm backdrop-blur-md",
      )}
    >
      <h3 className="text-heading text-ink">{title}</h3>
      {imageUrl && (
        <div className="mt-3 overflow-hidden rounded-2xl">
          <Image
            src={imageUrl}
            alt={imageAlt ?? ""}
            width={imageWidth}
            height={imageHeight}
            className="h-auto w-full"
            sizes="(max-width: 448px) 100vw, 448px"
          />
        </div>
      )}
      <ul role="list" className="mt-3 space-y-2">
        {items.map((item, i) => (
          <li key={i} className="flex items-start gap-2 text-body text-ink-2">
            {variant === "pilot" ? (
              <span
                data-indicator="reference"
                aria-hidden
                className="mt-2 size-2 shrink-0 rounded-full bg-ink-2/70"
              />
            ) : (
              <Check size={16} className="mt-1 shrink-0 text-sage-2" aria-hidden />
            )}
            <span>{item}</span>
          </li>
        ))}
      </ul>
      {decisionRule && (
        <p className="mt-3 text-small leading-relaxed text-ink-2">{decisionRule}</p>
      )}
      {transition && (
        <div className="mt-4 flex items-start gap-2 border-t border-ink/[0.08] pt-4">
          <ArrowLeft size={17} className="mt-0.5 shrink-0 text-ink-2" aria-hidden />
          <p className="text-body font-medium leading-relaxed text-ink">
            {renderWithIsolatedNumbers(transition)}
          </p>
        </div>
      )}
    </section>
  );
}
