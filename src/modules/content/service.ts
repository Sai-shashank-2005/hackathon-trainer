import type { Pool } from "pg";
import { AppError } from "@/lib/api/errors";
import { withUserContext } from "@/lib/db";

/**
 * Marks a published content card as read for the authenticated user (idempotent).
 */
export async function markContentCardRead(userId: string, cardId: string, pool?: Pool) {
  return withUserContext(
    userId,
    async (client) => {
      const cardRes = await client.query<{ id: string }>(
        `SELECT id FROM public.content_cards WHERE id = $1 AND status = 'published'`,
        [cardId]
      );
      if (!cardRes.rows[0]) {
        throw new AppError("NOT_FOUND", "Content card not found.");
      }

      await client.query(
        `INSERT INTO public.user_content_card_reads (user_id, card_id)
         VALUES ($1, $2)
         ON CONFLICT (user_id, card_id) DO NOTHING`,
        [userId, cardId]
      );

      const readRes = await client.query<{ read_at: string }>(
        `SELECT read_at FROM public.user_content_card_reads WHERE user_id = $1 AND card_id = $2`,
        [userId, cardId]
      );

      return {
        card_id: cardId,
        read_at: readRes.rows[0]?.read_at ?? new Date().toISOString(),
      };
    },
    pool
  );
}

/**
 * Fetches a single published content card within a published domain for the Card Reader view.
 */
export async function getContentCardBySlug(
  userId: string,
  domainSlug: string,
  cardSlug: string,
  pool?: Pool
) {
  return withUserContext(
    userId,
    async (client) => {
      const res = await client.query<{
        id: string;
        slug: string;
        title: string;
        summary: string | null;
        body_mdx: string;
        card_type: string;
        estimated_minutes: number;
        level_id: string;
        level_title: string;
        level_number: number;
        domain_id: string;
        domain_slug: string;
        domain_title: string;
        read_at: string | null;
      }>(
        `SELECT cc.id, cc.slug, cc.title, cc.summary, cc.body_mdx, cc.card_type, cc.estimated_minutes,
                l.id AS level_id, l.title AS level_title, l.level_number,
                d.id AS domain_id, d.slug AS domain_slug, d.title AS domain_title,
                r.read_at
         FROM public.content_cards cc
         JOIN public.levels l ON l.id = cc.level_id
         JOIN public.domains d ON d.id = l.domain_id
         LEFT JOIN public.user_content_card_reads r ON r.card_id = cc.id AND r.user_id = $1
         WHERE d.slug = $2 AND cc.slug = $3 AND cc.status = 'published' AND l.status = 'published' AND d.status = 'published'`,
        [userId, domainSlug, cardSlug]
      );

      const card = res.rows[0];
      if (!card) {
        throw new AppError("NOT_FOUND", "Content card not found.");
      }

      return card;
    },
    pool
  );
}
