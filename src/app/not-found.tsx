import Link from "next/link";
import { Wordmark } from "@/components/Logo";
import { EmptyState } from "@/components/store/Constellation";
import { buttonClass } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center">
      <div>
        <div className="flex justify-center">
          <Link href="/" aria-label="Das Sitare home">
            <Wordmark height={24} className="text-raat" />
          </Link>
        </div>
        <EmptyState
          title="This star isn't in our sky"
          action={
            <Link href="/" className={buttonClass()}>
              Go to the shop
            </Link>
          }
        >
          The page may have moved, or never existed.
        </EmptyState>
      </div>
    </main>
  );
}
