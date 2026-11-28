import Link from "next/link";

export default function ThanksPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center gap-3 p-4 py-12">
      <p className="text-4xl" aria-hidden="true">
        ☘
      </p>
      <h1 className="text-2xl font-semibold">Thank you!</h1>
      <p className="text-sm text-muted-foreground">
        We&apos;ve got your details. Someone from the Doherty Petri School of Irish Dance will be in touch to find a time
        that works for your venue.
      </p>
      <Link href="/venue-interest" className="text-sm underline-offset-4 hover:underline">
        Submit another venue
      </Link>
    </main>
  );
}
