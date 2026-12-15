import Link from "next/link";

/** The message for a `?status=` value set by the store actions. */
export function StatusBanner({ status, slug }: { status: string; slug: string }) {
  return (
    <p role="status">
      {status === "interest"
        ? "Unable to update your wishlist. Please retry."
        : status === "held"
          ? "Checkout paused. Resume or release your hold below."
          : status === "failed"
            ? "Checkout could not be confirmed. Check your orders before retrying. Unlinked holds release automatically."
            : status === "error"
              ? "Something went wrong. Please try again."
              : status === "adult"
                ? "Store purchases are for fans 18 and older."
                : status === "birthdate"
                  ? "Store purchases are for fans 18 and older. Add your date of birth to continue."
                  : "This item is unavailable. Check for an existing order below."}
      {status === "birthdate" && (
        <>
          {" "}
          <Link className="underline" href={"/premium?age=required&c=" + encodeURIComponent(slug)}>
            Add date of birth
          </Link>
        </>
      )}
    </p>
  );
}

/** Why the fan may be seeing fewer products than the store holds. */
export function AccessNotices({
  root,
  member,
  canBuyPhysical,
  hasEditions,
}: {
  root: string;
  member: boolean;
  canBuyPhysical: boolean;
  hasEditions: boolean;
}) {
  return (
    <>
      {!member && (
        <Link className="underline" href={root}>
          Join this artist’s community to shop
        </Link>
      )}
      {!canBuyPhysical && (
        <Link className="block underline" href="/premium">
          Physical merchandise requires Premium
        </Link>
      )}
      {!hasEditions && <p>No editions available to you right now.</p>}
    </>
  );
}
