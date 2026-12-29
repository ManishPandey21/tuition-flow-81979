export interface PrintTable {
  heading?: string;
  columns: string[];
  rows: (string | number)[][];
  /** Zero-based columns to line up on the right, such as amounts. */
  right?: number[];
  footer?: (string | number)[];
}

export interface PrintPage {
  title: string;
  institute: string;
  /** Lines under the title, such as the student and the period. */
  details?: [label: string, value: string][];
  tables?: PrintTable[];
  note?: string;
  /** For wide tables. */
  landscape?: boolean;
}

const STYLES = `
  @page { size: A4; margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  body { font: 11pt/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #0d224a; margin: 0; }
  header { border-bottom: 2px solid #0d224a; padding-bottom: 8px; margin-bottom: 16px; }
  header p { margin: 0; font-weight: 600; }
  h1 { font-size: 18pt; margin: 4px 0 0; }
  h2 { font-size: 12pt; margin: 20px 0 6px; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 18px; margin: 0; }
  dt { color: #4a5670; } dd { margin: 0; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; margin-top: 14px; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #cfd5e1; vertical-align: top; }
  thead { display: table-header-group; } tr { break-inside: avoid; }
  tfoot td { font-weight: 700; border-top: 2px solid #0d224a; border-bottom: 0; }
  .right { text-align: right; white-space: nowrap; }
  footer { margin-top: 24px; color: #4a5670; font-size: 9pt; white-space: pre-line; }
`;

/** Builds the page with DOM text only, so names and notes typed by people can never become markup. */
const build = (page: Document, content: PrintPage) => {
  const add = <K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, text?: string) => {
    const element = parent.appendChild(page.createElement(tag));
    if (text !== undefined) element.textContent = text;
    return element;
  };
  // Browsers offer the page title as the PDF's file name.
  page.title = content.title;
  add(page.head, "style", content.landscape ? `${STYLES} @page { size: A4 landscape; } body { font-size: 9pt; }` : STYLES);
  const header = add(page.body, "header");
  add(header, "p", content.institute);
  add(header, "h1", content.title);
  if (content.details?.length) {
    const list = add(page.body, "dl");
    for (const [label, value] of content.details) { add(list, "dt", label); add(list, "dd", value); }
  }
  for (const table of content.tables ?? []) {
    if (table.heading) add(page.body, "h2", table.heading);
    const element = add(page.body, "table");
    const line = (section: Element, tag: "th" | "td", cells: (string | number)[]) => {
      const row = add(section, "tr");
      cells.forEach((cell, index) => { if (table.right?.includes(index)) add(row, tag, String(cell)).className = "right"; else add(row, tag, String(cell)); });
    };
    if (table.columns.length) line(add(element, "thead"), "th", table.columns);
    const body = add(element, "tbody");
    table.rows.forEach((cells) => line(body, "td", cells));
    if (table.footer) line(add(element, "tfoot"), "td", table.footer);
  }
  if (content.note) add(page.body, "footer", content.note);
};

/** Opens the browser's print window, where the page can be printed or saved as a PDF. */
export const printDocument = (content: PrintPage) => {
  const frame = document.createElement("iframe");
  frame.title = content.title;
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(frame);
  const view = frame.contentWindow!;
  build(frame.contentDocument!, content);
  // Phones name the PDF after the outer page.
  const title = document.title;
  const finish = () => { document.title = title; setTimeout(() => frame.remove(), 1000); };
  view.addEventListener("afterprint", finish, { once: true });
  document.title = content.title;
  view.focus();
  view.print();
};
