"use client";

import { useEffect, useRef } from "react";
import { localInputToIso, setLocalDateTimeField } from "@/lib/dates/datetime-local";

/**
 * A datetime-local field for forms that post straight to a server action
 * (no client submit handler to convert the value).
 *
 * The visible input has no name. A hidden input carries the same moment as
 * an ISO instant, converted in the browser, so the time the person typed is
 * kept in their own zone instead of being stored as UTC. Both inputs are
 * uncontrolled, so a form reset clears them together.
 *
 * The hidden input is updated as the person types. The value is also taken
 * from the visible input again when the form is about to submit, because a
 * browser can refill the visible input (form restore, autofill) without
 * firing a change event, which would leave the hidden one empty or stale.
 */
export default function LocalDateTimeField({
  name,
  className,
  required = false,
}: {
  name: string;
  className?: string;
  required?: boolean;
}) {
  const hidden = useRef<HTMLInputElement>(null);
  const visible = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const form = visible.current?.form;
    if (!form) return;
    const syncOnSubmit = (event: FormDataEvent) => {
      if (visible.current) {
        setLocalDateTimeField(event.formData, name, visible.current.value);
      }
    };
    form.addEventListener("formdata", syncOnSubmit);
    return () => form.removeEventListener("formdata", syncOnSubmit);
  }, [name]);

  return (
    <>
      <input type="hidden" name={name} ref={hidden} defaultValue="" />
      <input
        type="datetime-local"
        ref={visible}
        className={className}
        required={required}
        onChange={(e) => {
          if (hidden.current) hidden.current.value = localInputToIso(e.target.value);
        }}
      />
    </>
  );
}
