"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  ["/", "בית"],
  ["/search", "חיפוש"],
  ["/assistant", "עוזר חכם"],
  ["/my", "שלי"],
  ["/notifications", "התראות"],
] as const;

export function BottomNav({ unread }: { unread: number }) {
  const path = usePathname();
  return (
    <nav aria-label="ניווט ראשי" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white">
      <ul className="mx-auto flex max-w-3xl">
        {ITEMS.map(([href, label]) => {
          const active = path === href;
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 items-center justify-center gap-1 border-t-4 text-sm ${
                  active ? "border-brand font-bold text-brand" : "border-transparent text-muted"
                }`}
              >
                {label}
                {href === "/notifications" && unread > 0 && (
                  <span className="rounded-full bg-lost px-1.5 text-xs text-white">
                    <span className="sr-only">לא נקראו: </span>{unread}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
