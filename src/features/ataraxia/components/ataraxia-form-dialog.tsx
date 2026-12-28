import { useId, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

import { AtaraxiaActionError } from "./ataraxia-query-state";

type AtaraxiaFormDialogProps = {
  title: string;
  description?: string;
  submitLabel: string;
  destructive?: boolean;
  pending: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (fields: FormData) => void;
  children: ReactNode;
};

export function AtaraxiaFormDialog({
  title, description, submitLabel, destructive, pending, error, onClose, onSubmit, children,
}: AtaraxiaFormDialogProps) {
  const formId = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) onSubmit(new FormData(event.currentTarget));
  }

  return (
    <Dialog
      open
      title={title}
      description={description}
      onOpenChange={(open) => { if (!open && !pending) onClose(); }}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={pending}>Cancel</Button>
          <Button type="submit" form={formId} variant={destructive ? "destructive" : "default"} disabled={pending}>
            {pending ? "Working…" : submitLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit}>
        <fieldset disabled={pending} className="min-w-0 space-y-4">
          {children}
        </fieldset>
        <div className={error ? "mt-4" : undefined}>
          <AtaraxiaActionError error={error} />
        </div>
      </form>
    </Dialog>
  );
}
