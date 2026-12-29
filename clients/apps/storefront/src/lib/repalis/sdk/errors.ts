export interface ErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
  };
  code?: string;
  message?: string;
  detail?: string;
}

export class RepalisError extends Error {
  status: number;
  code: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  details?: Record<string, any>;

  constructor(
    messageOrBody: string | ErrorBody,
    status = 500,
    code = "api_error",
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    details?: Record<string, any>,
  ) {
    const isObj = typeof messageOrBody === "object" && messageOrBody !== null;
    const msg = isObj
      ? messageOrBody.error?.message ||
        messageOrBody.message ||
        messageOrBody.detail ||
        "Request failed"
      : messageOrBody;
    const resolvedCode = isObj
      ? messageOrBody.error?.code || messageOrBody.code || code
      : code;
    const resolvedDetails = isObj
      ? messageOrBody.error?.details || details
      : details;
    super(msg);
    this.name = "RepalisError";
    this.status = status;
    this.code = resolvedCode;
    this.details = resolvedDetails;
  }
}

export { RepalisError as SpreeError };
