import Link from "next/link";
import { UserRoundCog } from "lucide-react";
import { buttonClasses } from "@/components/ui/button-classes";
import { paths } from "@/lib/paths";

/**
 * Instance de démo (docs/demo.md) : rappelle en permanence qu'on voit Koinonia avec un profil
 * fictif, et permet d'en changer ou de revenir à son compte.
 */
export default function DemoViewBanner({ name, label }: { readonly name: string; readonly label?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-info-soft px-4 py-2 text-sm text-ink">
      <UserRoundCog aria-hidden="true" className="size-4 shrink-0 text-info" strokeWidth={1.75} />
      <span className="min-w-0 flex-1">
        Vous voyez Koinonia comme <strong>{name}</strong>
        {label ? <span className="text-ink-muted"> · {label}</span> : null}
      </span>
      <Link href={paths.profile.demo()} className={buttonClasses("ghost", "sm")}>
        Changer
      </Link>
      <form action="/api/auth/demo-login" method="POST">
        <input type="hidden" name="action" value="return" />
        <button type="submit" className={buttonClasses("secondary", "sm")}>
          Revenir à mon compte
        </button>
      </form>
    </div>
  );
}
