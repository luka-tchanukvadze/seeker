import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <div className="font-mono text-5xl font-semibold text-bronze-2">404</div>
      <div className="font-mono text-sm text-mute">seeker: no such page</div>
      <Link href="/" className="mt-2 rounded-lg border border-line-2 px-3.5 py-2 text-sm hover:border-bronze/50 hover:text-bronze-2">Back to overview</Link>
    </div>
  );
}
