import type { ZodError } from "zod";

import { ApiError, getErrorMessage } from "@/platform/api/client";

export function ataraxiaErrorMessage(error: unknown) {
  const message = getErrorMessage(error);
  return error instanceof ApiError && error.requestId
    ? message + " Request ID " + error.requestId
    : message;
}

export function validationMessage(error: ZodError) {
  const issue = error.issues[0];
  return issue?.message ?? "Check the form values.";
}

export function fieldText(fields: FormData, name: string) {
  const value = fields.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export function splitValues(value: string) {
  return [...new Set(value.split(",").map((part) => part.trim()).filter(Boolean))];
}

export function readableValue(value: string) {
  return value.replaceAll("_", " ");
}
