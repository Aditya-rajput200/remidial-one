/** Question-bank errors whose messages are written for the author/reviewer on screen. */
export class QuestionBankValidationError extends Error {
  status = 400 as const;
  constructor(message: string) {
    super(message);
    this.name = "QuestionBankValidationError";
  }
}

export class QuestionBankConflictError extends Error {
  status = 409 as const;
  /** Other questions involved (e.g. exact duplicates), for the UI to link. */
  related: { id: string; text: string }[];
  constructor(message: string, related: { id: string; text: string }[] = []) {
    super(message);
    this.name = "QuestionBankConflictError";
    this.related = related;
  }
}
