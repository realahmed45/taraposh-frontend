import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/store/Constellation";

export default function NotFound() {
  return (
    <EmptyState title="This star isn't in our sky" action={<ButtonLink href="/shop">Browse the collection</ButtonLink>}>
      The page may have moved, or the piece may be gone.
    </EmptyState>
  );
}
