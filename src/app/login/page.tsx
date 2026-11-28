import Image from "next/image";
import { Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "./login-form";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <Image src="/dp-logo.png" alt="Doherty Petri Irish Dance" width={72} height={72} className="mx-auto mb-2 size-18" priority />
          <CardTitle>Doherty Petri Lancaster Pub Crawl</CardTitle>
          <CardDescription>Sign in with the email you gave the studio.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Suspense fallback={<div className="h-28" />}>
            <LoginBody searchParams={searchParams} />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}

async function LoginBody({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { next, error } = await searchParams;
  const nextPath = typeof next === "string" ? next : "/";

  return (
    <>
      {error === "link" && (
        <p role="alert" className="text-sm text-destructive">
          That sign-in link has expired or was already used. Request a new one.
        </p>
      )}
      <LoginForm next={nextPath} />
    </>
  );
}
