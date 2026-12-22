import { type FormEvent, useState } from "react";
import { Button } from "@ui/controls";
import { cn } from "@lib/utils";

interface SubscribeFormProps {
  variant?: "card" | "bare";
}

const NETWORK_ERROR =
  "That didn't go through. Check your connection and try again.";

type Status =
  | { state: "idle" | "sending" | "done" }
  | { state: "error"; message: string };

const SubscribeForm = ({ variant = "card" }: SubscribeFormProps) => {
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const sending = status.state === "sending";

  const subscribe = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (sending) return;

    const form = e.currentTarget;
    const { firstName, email } = Object.fromEntries(new FormData(form));
    setStatus({ state: "sending" });

    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName, email }),
      });
      const { error } = await res.json();
      if (error || !res.ok) {
        setStatus({ state: "error", message: error || NETWORK_ERROR });
        return;
      }
      form.reset();
      setStatus({ state: "done" });
    } catch {
      setStatus({ state: "error", message: NETWORK_ERROR });
    }
  };

  const card = variant === "card";
  const inputClass =
    "py-2 px-3 rounded-md bg-white border border-ink-200 outline-none focus:border-ink-400";
  const labelClass = "mb-1 text-sm text-ink-500";

  return (
    <div
      className={cn(
        "w-full self-center font-ui",
        card &&
          "max-w-2xl rounded-xl border border-card-edge/85 bg-card/50 p-6 sm:p-9"
      )}
    >
      <h3 className="font-title text-2xl text-ink-900 mb-2">
        Subscribe to Newt Interactive
      </h3>
      <p className="mb-4 text-[0.9375rem] text-ink-500">
        You'll only get emails when I publish new content. No spam, unsubscribe
        any time.
      </p>
      <form className="flex flex-col sm:flex-row" onSubmit={subscribe}>
        <div className="flex flex-col w-full sm:flex-row">
          <div className="flex flex-col mb-3 sm:mr-4 sm:mb-0 sm:w-1/4">
            <label className={labelClass} htmlFor="firstName">
              First name
            </label>
            <input
              id="firstName"
              name="firstName"
              required
              type="text"
              className={inputClass}
            />
          </div>
          <div className="flex flex-col mb-8 sm:mr-4 sm:mb-0 sm:w-1/2">
            <label className={labelClass} htmlFor="email">
              Email
            </label>
            <input
              id="email"
              name="email"
              required
              type="email"
              className={inputClass}
            />
          </div>
          <Button
            className="w-full py-2 sm:w-1/4 sm:h-[40px] sm:self-end"
            variant="primary"
            type="submit"
            disabled={sending}
          >
            {sending ? "Subscribing…" : "Subscribe"}
          </Button>
        </div>
      </form>
      <div role="status">
        {status.state === "done" && (
          <p className="mt-4 rounded-lg bg-emerald-100 p-2 text-emerald-900">
            Thanks for subscribing! If you're new here, check your email for a
            confirmation link.
          </p>
        )}
        {status.state === "error" && (
          <p className="mt-4 rounded-lg bg-red-100 p-2 text-red-900">
            {status.message}
          </p>
        )}
      </div>
    </div>
  );
};

export default SubscribeForm;
