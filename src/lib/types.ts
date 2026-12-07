export type Service = {
  id: string;
  category: "LASH EXTENSIONS" | "MANICURE" | "PEDICURE" | "TATTOO";
  name: string;
  description: string;
  price_ngn: number | null;
  duration_minutes: number | null;
  is_active: boolean;
};

export type AvailableSlot = {
  starts_at: string;
  available_staff: number;
};

export type AppointmentStatus = "pending" | "confirmed" | "cancelled" | "completed";
