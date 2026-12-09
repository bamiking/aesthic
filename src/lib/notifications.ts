type BookingNotification = {
  name: string;
  email: string;
  service: string;
  startsAt: string;
  manageUrl: string;
};

type OwnerBookingNotification = Omit<BookingNotification, "email" | "manageUrl"> & {
  email: string;
  phone: string;
  notes: string;
};

export async function sendBookingEmail(booking: BookingNotification) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return { sent: false, reason: "Email delivery is not configured." };

  const sent = await sendEmail(apiKey, {
      from,
      to: [booking.email],
      subject: "Your Aesthetics by Kel appointment",
      html: `<p>Hi ${escapeHtml(booking.name)},</p><p>Your appointment for <strong>${escapeHtml(booking.service)}</strong> is confirmed for ${escapeHtml(booking.startsAt)}.</p><p>Manage your appointment: <a href="${escapeHtml(booking.manageUrl)}">view or change booking</a>.</p><p>Aesthetics by Kel · Akure, Nigeria</p>`,
  });
  if (!sent) {
    return { sent: false, reason: "Your appointment is saved, but the confirmation email could not be sent." };
  }
  return { sent: true, reason: null };
}

export async function sendOwnerBookingEmail(booking: OwnerBookingNotification) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const ownerEmail = process.env.OWNER_EMAIL;
  if (!apiKey || !from) return { sent: false, reason: "Owner email could not be sent because email delivery is not configured." };
  if (!ownerEmail) return { sent: false, reason: "Set OWNER_EMAIL to receive new-booking notifications." };

  const sent = await sendEmail(apiKey, {
    from,
    to: [ownerEmail],
    subject: `New appointment booking: ${booking.name}`,
    html: `<p>A new appointment has been booked.</p><ul><li><strong>Customer:</strong> ${escapeHtml(booking.name)}</li><li><strong>Phone:</strong> ${escapeHtml(booking.phone)}</li><li><strong>Email:</strong> ${escapeHtml(booking.email)}</li><li><strong>Service:</strong> ${escapeHtml(booking.service)}</li><li><strong>Date and time:</strong> ${escapeHtml(booking.startsAt)}</li></ul>${booking.notes ? `<p><strong>Customer note:</strong> ${escapeHtml(booking.notes)}</p>` : ""}<p>View the appointment and any reference image in the admin dashboard.</p>`,
  });
  return sent
    ? { sent: true, reason: null }
    : { sent: false, reason: "The new-booking notification email could not be sent." };
}

export async function sendAppointmentConfirmationEmail(
  email: string | null,
  customerName: string,
  service: string,
  startsAt: string,
) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!email) return { sent: false, reason: "The customer did not provide an email address." };
  if (!apiKey || !from) return { sent: false, reason: "Email delivery is not configured." };

  const sent = await sendEmail(apiKey, {
    from,
    to: [email],
    subject: "Your Aesthetics by Kel appointment is confirmed",
    html: `<p>Hi ${escapeHtml(customerName)},</p><p>Your appointment for <strong>${escapeHtml(service)}</strong> has been confirmed for ${escapeHtml(startsAt)}.</p><p>We look forward to welcoming you.</p><p>Aesthetics by Kel · Akure, Nigeria</p>`,
  });
  return sent
    ? { sent: true, reason: null }
    : { sent: false, reason: "The confirmation email could not be sent." };
}

export async function sendAppointmentUpdateEmail(
  email: string | null,
  service: string,
  startsAt: string,
  action: "cancelled" | "rejected" | "rescheduled",
  customerName = "there",
) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!email) return { sent: false, notice: "No customer email address is available." };
  if (!apiKey || !from) return { sent: false, notice: "Email delivery is not configured." };

  const subject = action === "rejected"
    ? "Your Aesthetics by Kel booking request was declined"
    : action === "cancelled"
      ? "Your Aesthetics by Kel appointment was cancelled"
      : "Your Aesthetics by Kel appointment was rescheduled";
  const message = action === "rejected"
    ? `We’re sorry, but your appointment request for <strong>${escapeHtml(service)}</strong> could not be accepted. Please contact us if you would like help choosing another time.`
    : action === "cancelled"
      ? `Your appointment for <strong>${escapeHtml(service)}</strong> has been cancelled.`
      : `Your appointment for <strong>${escapeHtml(service)}</strong> has been rescheduled to ${escapeHtml(startsAt)}.`;
  const sent = await sendEmail(apiKey, {
      from,
      to: [email],
      subject,
      html: `<p>Hi ${escapeHtml(customerName)},</p><p>${message}</p><p>Aesthetics by Kel · Akure, Nigeria</p>`,
  });
  return {
    sent,
    notice: sent ? null : "The appointment update email could not be sent.",
  };
}

export async function sendAppointmentReminderEmail(email: string, service: string, startsAt: string) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return { sent: false };

  const sent = await sendEmail(apiKey, {
      from,
      to: [email],
      subject: "Aesthetics by Kel appointment reminder",
      html: `<p>A gentle reminder of your <strong>${escapeHtml(service)}</strong> appointment on ${escapeHtml(startsAt)}.</p><p>We look forward to seeing you in Akure.</p>`,
  });
  return { sent };
}

export async function sendOwnerWhatsAppNotification(service: string, startsAt: string) {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const apiVersion = process.env.WHATSAPP_API_VERSION;
  const recipient = process.env.OWNER_WHATSAPP_NUMBER;
  const templateName = process.env.WHATSAPP_TEMPLATE_NAME;
  const language = process.env.WHATSAPP_TEMPLATE_LANGUAGE ?? "en";

  if (!phoneNumberId || !accessToken || !apiVersion || !recipient || !templateName) return { sent: false };

  try {
    const response = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
      messaging_product: "whatsapp",
      to: recipient,
      type: "template",
      template: {
        name: templateName,
        language: { code: language },
        components: [{
          type: "body",
          parameters: [
            { type: "text", text: service },
            { type: "text", text: startsAt },
          ],
        }],
      },
      }),
    });

    if (!response.ok) {
      console.error("WhatsApp booking notification failed:", response.status, await response.text());
      return { sent: false };
    }
    return { sent: true };
  } catch (error) {
    console.error("WhatsApp booking notification request failed:", error);
    return { sent: false };
  }
}

async function sendEmail(apiKey: string, payload: Record<string, unknown>) {
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      console.error("Email delivery failed:", response.status, await response.text());
      return false;
    }
    return true;
  } catch (error) {
    console.error("Email delivery request failed:", error);
    return false;
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}
