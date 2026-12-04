import { readFile } from "node:fs/promises";
export async function seedCurriculum(client) {
  const tracks = JSON.parse(
    await readFile(new URL("../db/curriculum.json", import.meta.url), "utf8")
  );
  // Only prepare and publish the first domain (Collaboration / slug: github).
  // All other domains remain locked (coming_soon) until explicitly unlocked.
  await client.query(
    `UPDATE public.domains
     SET status = 'coming_soon', published_at = NULL
     WHERE is_onboarding = false AND slug <> 'github'`
  );
  await client.query(
    `DELETE FROM public.levels
     WHERE domain_id IN (
       SELECT id FROM public.domains WHERE is_onboarding = false AND slug <> 'github'
     )`
  );

  for (const track of tracks.filter((t) => t.slug === "github")) {
    const domain = await client.query("SELECT id FROM public.domains WHERE slug = $1", [
      track.slug,
    ]);
    if (!domain.rows[0]) throw new Error(`Missing domain ${track.slug}`);
    for (const [index, level] of track.levels.entries()) {
      const lr = await client.query(
        `INSERT INTO public.levels(domain_id, level_number, slug, title, unlock_rule, status, sort_order)
        VALUES($1,$2,$3,$4,$5,'published',$2) ON CONFLICT(domain_id,level_number) DO UPDATE SET status='published' RETURNING id`,
        [
          domain.rows[0].id,
          index + 1,
          `level-${index + 1}`,
          level.title,
          index === 0 ? "always_open" : "previous_level_completed",
        ]
      );
      const levelId = lr.rows[0].id;
      if (level.lesson)
        await client.query(
          `INSERT INTO public.content_cards(level_id,slug,title,summary,body_mdx,card_type,status,published_at)
        VALUES($1,'field-guide',$2,$3,$3,'explanation','published',now()) ON CONFLICT(level_id,slug) DO NOTHING`,
          [levelId, level.title, level.lesson]
        );
      for (const kind of level.project ? ["quiz", "project"] : ["quiz"]) {
        const quiz = kind === "quiz";
        const title = quiz ? `${level.title}: knowledge check` : level.project;
        const instructions = quiz
          ? "Answer each question. All answers must be correct to earn XP. Review the learning card and try again when needed."
          : level.instructions;
        const tr = await client.query(
          `INSERT INTO public.tasks(level_id,slug,title,summary,task_type,evaluation_mode,submission_format,xp_reward,status,sort_order,published_at)
          VALUES($1,$2,$3,$4,$5,$6,$7,$8,'published',$9,now()) ON CONFLICT(level_id,slug) DO UPDATE SET status='published' RETURNING id`,
          [
            levelId,
            quiz ? "knowledge-check" : "applied-challenge",
            title,
            instructions,
            quiz ? "quiz" : "reading",
            quiz ? "auto" : "manual",
            quiz ? "quiz_answers" : "text",
            quiz ? 30 : 100,
            quiz ? 10 : 20,
          ]
        );
        const taskId = tr.rows[0].id;
        const config = quiz
          ? {
              quiz_id: level.quiz_id,
              questions: level.questions.map(({ prompt, options }) => ({ prompt, options })),
            }
          : {};
        const vr = await client.query(
          `INSERT INTO public.task_versions(task_id,version_number,instructions_md,completion_criteria_md,verification_config,xp_reward,first_blood_bonus_xp)
          VALUES($1,1,$2,$3,$4,$5,0) ON CONFLICT(task_id,version_number) DO UPDATE SET verification_config=EXCLUDED.verification_config RETURNING id`,
          [
            taskId,
            instructions,
            quiz
              ? "Answer all questions correctly."
              : "Submit all requested artifacts, explain your decisions, and include test evidence. A reviewer will check completeness, correctness and clarity.",
            JSON.stringify(config),
            quiz ? 30 : 100,
          ]
        );
        await client.query("UPDATE public.tasks SET current_version_id=$1 WHERE id=$2", [
          vr.rows[0].id,
          taskId,
        ]);
        if (!quiz)
          for (const [step, title] of [
            "Read the level guide and identify the requirements",
            "Build the artifact and test the main failure case",
            "Submit evidence and explain one tradeoff",
          ].entries()) {
            await client.query(
              `INSERT INTO public.task_steps(task_id,task_version_id,step_number,title,is_required) VALUES($1,$2,$3,$4,true) ON CONFLICT(task_version_id,step_number) DO NOTHING`,
              [taskId, vr.rows[0].id, step + 1, title]
            );
          }
      }
    }
    await client.query(
      "UPDATE public.domains SET status='published', published_at=COALESCE(published_at,now()) WHERE id=$1",
      [domain.rows[0].id]
    );
  }
}
