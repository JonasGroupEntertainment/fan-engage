import { challengeAccess } from "@/lib/challenge-access";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { crewLink, level, type Board } from "@/lib/artist-invites";
import { APP_URL } from "@/lib/app-url";
import QR from "@/components/invite-qr";
import Share from "./share";

async function enroll(slug: string, join: boolean) {
  "use server";
  const { db, id, root, fan } = await challengeAccess(slug);
  const path = root + "/challenges";
  if (join && (fan.is_internal || !fan.referral_code))
    redirect(path + "?status=crew");
  const table = db.from("artist_ambassadors");
  const row = { community_id: slug, fan_id: id };
  const { error } = join
    ? await table.insert(row)
    : await table.delete().match(row);
  if (error && !(join && error.code === "23505"))
    redirect(path + "?status=crew");
  revalidatePath(path);
  redirect(path + "#ambassadors");
}

export default function Ambassador({
  slug,
  name,
  token,
  board,
}: {
  slug: string;
  name: string;
  token: string | null;
  board: Board | null;
}) {
  const url = token ? crewLink(APP_URL, slug, token) : null;
  const badge = board ? level(board.score) : null;
  return (
    <section
      id="ambassadors"
      className="space-y-4 rounded-3xl border border-amber-200/25 bg-gradient-to-br from-indigo-950 via-slate-950 to-rose-950 p-6"
    >
      <p className="text-xs font-bold uppercase tracking-[.2em] text-amber-200">
        {name} · Fan ambassadors
      </p>
      <h2 className="text-2xl font-bold">Bring the crowd</h2>
      <p>
        Compete each calendar month in UTC. New active fans who join on this
        browser within seven days of your ambassador link count once per artist.
        The last tracked visit gets credit. Staff and self-referrals are
        excluded.
      </p>
      {url ? (
        <>
          {board && badge ? (
            <div className="rounded-2xl bg-white/10 p-4">
              <p className="text-lg font-bold">
                {badge.name} · {board.score} joins
              </p>
              <p>
                {board.place
                  ? "Your rank #" + board.place + " of " + board.members
                  : "Get your first join to rank"}
              </p>
              {badge.next ? (
                <>
                  <progress
                    className="w-full accent-amber-200"
                    value={board.score}
                    max={badge.next}
                  />
                  <p>
                    {badge.next - board.score} more to reach{" "}
                    {level(badge.next).name}
                  </p>
                </>
              ) : (
                <p>Top tier reached</p>
              )}
            </div>
          ) : (
            <p>Standings unavailable</p>
          )}
          <div className="flex flex-wrap items-center gap-4">
            <QR url={url + "&via=qr"} size={144} />
            <div className="min-w-0 flex-1 basis-48">
              <Share
                url={url}
                text={"Join me in the " + name + " fan community!"}
              />
              <label className="block text-sm">
                Your ambassador link
                <input
                  className="mt-2 w-full rounded-xl bg-black/40 p-3"
                  readOnly
                  value={url}
                />
              </label>
            </div>
          </div>
          <p className="text-sm">
            Leaving disables your link and clears your competition progress.
            Rejoining starts fresh.
          </p>
        </>
      ) : (
        <p>
          Join for a tracked link, QR code and private standings. Unlock badges
          at 1, 5 and 10 joins. Your first name can appear on the invite page.
          No additional prize or points are promised.
        </p>
      )}
      <form action={enroll.bind(null, slug, !token)}>
        <button className="rounded-full border border-white/40 px-4 py-2">
          {token ? "Leave ambassador program" : "Join the street team"}
        </button>
      </form>
    </section>
  );
}
