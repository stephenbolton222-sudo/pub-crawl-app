import { AppHeader } from "@/components/app-header";

/** Signed-in organizer pages share one full-width header. */
export default function StaffLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <AppHeader />
      {children}
    </>
  );
}
