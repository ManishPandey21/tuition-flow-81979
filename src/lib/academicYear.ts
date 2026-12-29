/** The school year from April to March, such as "2026-27". */
export const academicYear = (date = new Date()): string => {
  const start = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
};
