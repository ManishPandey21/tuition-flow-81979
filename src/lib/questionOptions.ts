type SavedOption = string | { text: string; is_correct?: boolean };

/** Choices are saved either as plain text or as { text, is_correct }. */
export const optionTexts = (options: unknown): string[] =>
  Array.isArray(options) ? (options as SavedOption[]).map((option) => (typeof option === "string" ? option : option.text)) : [];

/** The right answer to show a teacher; the question form marks it inside the choices. */
export const correctAnswerText = (question: { options: unknown; correct_answer: string | null }) => {
  const marked = Array.isArray(question.options)
    ? (question.options as SavedOption[]).filter((option) => typeof option !== "string" && option.is_correct).map((option) => (option as { text: string }).text)
    : [];
  return marked.length ? marked.join(" or ") : question.correct_answer || "Not set";
};
