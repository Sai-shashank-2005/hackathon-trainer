import Link from "next/link";
import { notFound } from "next/navigation";
import { MarkCardReadButton } from "@/components/domains/mark-card-read-button";
import { Badge, Card } from "@/components/ui";
import { AppError } from "@/lib/api/errors";
import { requireAuthenticatedUser } from "@/lib/auth";
import { getContentCardBySlug } from "@/modules/content";

export const dynamic = "force-dynamic";

export default async function ContentCardReaderPage({
  params,
}: {
  params: Promise<{ slug: string; cardSlug: string }>;
}) {
  const { slug, cardSlug } = await params;
  const user = await requireAuthenticatedUser();

  let card;
  try {
    card = await getContentCardBySlug(user.userId, slug, cardSlug);
  } catch (err) {
    if (err instanceof AppError && err.code === "NOT_FOUND") {
      notFound();
    }
    throw err;
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/domains/${card.domain_slug}`}
          className="text-sm font-medium text-[var(--color-action-primary)] hover:underline"
        >
          Back to {card.domain_title}
        </Link>
        <div className="flex items-center gap-2">
          <Badge variant="info">Level {card.level_number}</Badge>
          <Badge variant="neutral">{card.estimated_minutes} min read</Badge>
        </div>
      </div>

      <Card className="flex flex-col gap-5 p-6 sm:p-8">
        <header className="flex flex-col gap-2 border-b border-[var(--color-border-subtle)] pb-4">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-primary)]">
            {card.title}
          </h1>
          {card.summary && (
            <p className="text-sm text-[var(--color-text-secondary)]">{card.summary}</p>
          )}
        </header>

        <article className="whitespace-pre-wrap font-sans text-sm leading-7 text-[var(--color-text-primary)]">
          {card.body_mdx}
        </article>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] pt-4">
          <MarkCardReadButton cardId={card.id} initialReadAt={card.read_at} />
          <Link
            href={`/domains/${card.domain_slug}`}
            className="text-sm font-medium text-[var(--color-primary)] hover:underline"
          >
            Return to level overview
          </Link>
        </footer>
      </Card>
    </div>
  );
}
