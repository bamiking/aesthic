import { Suspense } from "react";
import ManageBooking from "./manage-booking";

export const metadata = {
  title: "Manage your appointment | Aesthetics by Kel",
  robots: { index: false, follow: false },
};

export default function BookingManagementPage() {
  return (
    <Suspense fallback={<main className="manage-page"><p className="manage-loading">Loading your appointment</p></main>}>
      <ManageBooking />
    </Suspense>
  );
}
