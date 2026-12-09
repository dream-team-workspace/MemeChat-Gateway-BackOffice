import { useState } from "react";

import {
  ataraxiaCustomerGrantInputSchema,
  ataraxiaPurchaseTypeSchema,
  type AtaraxiaCustomerGrantInput,
} from "@shared/admin-api";

import { FormField } from "@/components/common/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import { ataraxiaErrorMessage, fieldText, readableValue, validationMessage } from "../lib/ataraxia-format";
import { useChangeAtaraxiaGrant } from "../mutations/ataraxia.mutations";
import { AtaraxiaFormDialog } from "./ataraxia-form-dialog";

type AtaraxiaGrantDialogProps = {
  accountId: string;
  onClose: () => void;
  onSaved: (action: AtaraxiaCustomerGrantInput["action"]) => void;
};

export function AtaraxiaGrantDialog({ accountId, onClose, onSaved }: AtaraxiaGrantDialogProps) {
  const [action, setAction] = useState<AtaraxiaCustomerGrantInput["action"]>("grant");
  const [kind, setKind] = useState<AtaraxiaCustomerGrantInput["kind"]>("one_time");
  const [error, setError] = useState<string | null>(null);
  const changeGrant = useChangeAtaraxiaGrant(accountId);
  const needsDuration = action === "grant" && kind === "subscription";

  function handleSubmit(fields: FormData) {
    setError(null);
    const duration = fieldText(fields, "durationDays");
    const input = ataraxiaCustomerGrantInputSchema.safeParse({
      action,
      kind,
      offerId: fieldText(fields, "offerId"),
      durationDays: needsDuration && duration ? Number(duration) : undefined,
      reason: fieldText(fields, "reason"),
    });
    if (!input.success) {
      setError(validationMessage(input.error));
      return;
    }

    changeGrant.mutate(input.data, {
      onSuccess: () => onSaved(input.data.action),
      onError: (error) => setError(ataraxiaErrorMessage(error)),
    });
  }

  return (
    <AtaraxiaFormDialog
      title="Support grant or revoke"
      description={`Change support access for commerce account ${accountId}.`}
      submitLabel={action === "grant" ? "Grant access" : "Revoke access"}
      destructive={action === "revoke"}
      pending={changeGrant.isPending}
      error={error}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Action" htmlFor="ataraxia-grant-action">
          <Select
            id="ataraxia-grant-action"
            value={action}
            onChange={(event) => setAction(ataraxiaCustomerGrantInputSchema.shape.action.parse(event.target.value))}
          >
            <option value="grant">Grant</option>
            <option value="revoke">Revoke</option>
          </Select>
        </FormField>
        <FormField label="Kind" htmlFor="ataraxia-grant-kind">
          <Select
            id="ataraxia-grant-kind"
            value={kind}
            onChange={(event) => setKind(ataraxiaPurchaseTypeSchema.parse(event.target.value))}
            className="capitalize"
          >
            {ataraxiaPurchaseTypeSchema.options.map((option) => (
              <option key={option} value={option}>{readableValue(option)}</option>
            ))}
          </Select>
        </FormField>
      </div>
      <FormField label="Offer ID" htmlFor="ataraxia-grant-offer">
        <Input id="ataraxia-grant-offer" name="offerId" className="font-mono" required />
      </FormField>
      {needsDuration ? (
        <FormField label="Duration (days)" htmlFor="ataraxia-grant-duration">
          <Input id="ataraxia-grant-duration" name="durationDays" type="number" min={1} step={1} required />
        </FormField>
      ) : null}
      <FormField label="Operator reason" htmlFor="ataraxia-grant-reason">
        <Textarea id="ataraxia-grant-reason" name="reason" required />
      </FormField>
    </AtaraxiaFormDialog>
  );
}
