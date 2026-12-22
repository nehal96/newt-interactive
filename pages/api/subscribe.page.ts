import type { NextApiRequest, NextApiResponse } from "next";

const KIT_URL = "https://api.kit.com/v4";
const TRY_AGAIN = "Something went wrong. Please try again later.";

// Longest address SMTP allows.
const MAX_EMAIL_LENGTH = 254;
const MAX_NAME_LENGTH = 100;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const email = text(req.body?.email);
  const firstName = text(req.body?.firstName);

  if (!firstName) {
    return res.status(400).json({ error: "First name is required" });
  }
  if (!email) {
    return res.status(400).json({ error: "Email is required" });
  }
  if (email.length > MAX_EMAIL_LENGTH || !/^\S+@\S+\.\S+$/.test(email)) {
    return res.status(400).json({ error: "Email address is invalid" });
  }
  if (firstName.length > MAX_NAME_LENGTH) {
    return res.status(400).json({ error: "First name is too long" });
  }

  const post = (path: string, body: object) =>
    fetch(`${KIT_URL}${path}`, {
      method: "POST",
      body: JSON.stringify(body),
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${process.env.CONVERTKIT_API_KEY}`,
        "X-Kit-Api-Key": process.env.CONVERTKIT_API_KEY,
      },
    });

  try {
    const created = await post("/subscribers", {
      email_address: email,
      first_name: firstName,
      state: "inactive",
    });
    if (created.status === 422) {
      return res.status(422).json({ error: "Email address is invalid" });
    }
    if (!created.ok) throw new Error(`Kit /subscribers: ${created.status}`);

    const { subscriber } = await created.json();

    // The reply is the same either way, so the form doesn't reveal who is on the list.
    if (subscriber?.state !== "active") {
      const added = await post(
        `/forms/${process.env.CONVERTKIT_FORM_ID}/subscribers`,
        { email_address: email }
      );
      if (!added.ok) throw new Error(`Kit /forms: ${added.status}`);
    }

    return res.status(201).json({ error: "" });
  } catch (error) {
    console.error("Subscribe failed:", error);
    return res.status(500).json({ error: TRY_AGAIN });
  }
}
