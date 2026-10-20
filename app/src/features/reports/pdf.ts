import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/** A printable report: headed sections made of simple blocks. */
export type ReportBlock =
  | { kind: 'metrics'; items: { label: string; value: string }[] }
  | { kind: 'bars'; title: string; data: { label: string; value: number }[]; empty?: string }
  | { kind: 'table'; title?: string; columns: string[]; rows: string[][]; empty?: string }
  | { kind: 'note'; text: string };

export interface Report {
  title: string;
  subtitle: string;
  sections: { heading: string; blocks: ReportBlock[] }[];
  footer: string;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function block(b: ReportBlock): string {
  switch (b.kind) {
    case 'metrics':
      return `<div class="metrics">${b.items.map((m) => `<div class="metric"><div class="mv">${esc(m.value)}</div><div class="ml">${esc(m.label)}</div></div>`).join('')}</div>`;
    case 'bars': {
      const max = Math.max(1, ...b.data.map((d) => d.value));
      const rows = b.data.length
        ? b.data
            .map((d) => `<tr><td class="bl">${esc(d.label)}</td><td class="bt"><div class="bar" style="width:${Math.max(2, (d.value / max) * 100)}%"></div></td><td class="bv">${d.value}</td></tr>`)
            .join('')
        : `<tr><td class="empty" colspan="3">${esc(b.empty ?? 'No data for this period.')}</td></tr>`;
      return `<h3>${esc(b.title)}</h3><table class="bars">${rows}</table>`;
    }
    case 'table': {
      const head = `<tr>${b.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>`;
      const body = b.rows.length
        ? b.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')
        : `<tr><td class="empty" colspan="${b.columns.length}">${esc(b.empty ?? 'Nothing to show.')}</td></tr>`;
      return `${b.title ? `<h3>${esc(b.title)}</h3>` : ''}<table class="grid">${head}${body}</table>`;
    }
    case 'note':
      return `<p class="note">${esc(b.text)}</p>`;
  }
}

export function renderReportHtml(r: Report): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(r.title)}</title>
<style>
  @page { margin: 18mm 14mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F1B2D; font-size: 12px; margin: 0; }
  .brand { background: #012A56; color: #fff; padding: 18px 20px; border-radius: 10px; }
  .brand .org { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: #9FC6EE; }
  .brand h1 { margin: 4px 0 2px; font-size: 22px; }
  .brand .sub { color: #D6E4F3; font-size: 12px; }
  .stripe { height: 4px; background: #58A754; border-radius: 2px; margin: 8px 0 18px; width: 90px; }
  h2 { font-size: 15px; color: #012A56; border-bottom: 1px solid #DCE3EC; padding-bottom: 6px; margin: 22px 0 10px; }
  h3 { font-size: 12px; color: #44546A; margin: 14px 0 6px; text-transform: uppercase; letter-spacing: .04em; }
  .metrics { display: flex; flex-wrap: wrap; gap: 8px; }
  .metric { flex: 1 1 22%; min-width: 120px; border: 1px solid #DCE3EC; border-left: 4px solid #086CB7; border-radius: 8px; padding: 10px 12px; }
  .mv { font-size: 18px; font-weight: 700; color: #012A56; }
  .ml { font-size: 11px; color: #5B6B80; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; }
  .bars td { padding: 4px 0; vertical-align: middle; }
  .bl { width: 34%; color: #44546A; padding-right: 8px !important; }
  .bt { width: 56%; }
  .bar { height: 10px; background: #58A754; border-radius: 5px; }
  .bv { width: 10%; text-align: right; font-weight: 600; }
  .grid th { text-align: left; background: #F1F5F9; color: #44546A; font-size: 11px; padding: 6px 8px; border-bottom: 1px solid #DCE3EC; }
  .grid td { padding: 6px 8px; border-bottom: 1px solid #EEF2F6; }
  .empty { color: #8A97A8; font-style: italic; padding: 8px 0 !important; }
  .note { color: #5B6B80; background: #F6F8FB; border-radius: 8px; padding: 10px 12px; }
  footer { margin-top: 28px; padding-top: 10px; border-top: 1px solid #DCE3EC; color: #8A97A8; font-size: 10px; }
</style></head><body>
<div class="brand"><div class="org">UMMA University · UMMABot</div><h1>${esc(r.title)}</h1><div class="sub">${esc(r.subtitle)}</div></div>
<div class="stripe"></div>
${r.sections.map((s) => `<h2>${esc(s.heading)}</h2>${s.blocks.map(block).join('')}`).join('')}
<footer>${esc(r.footer)}</footer>
</body></html>`;
}

/** Renders the report to PDF and opens the share sheet so it can be saved or sent. */
export async function downloadReport(r: Report): Promise<void> {
  const html = renderReportHtml(r);
  if (Platform.OS === 'web') {
    // expo-print on web prints the current page, so print the report from a hidden frame.
    // Browsers offer "Save as PDF" in the print dialog.
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    Object.assign(frame.style, { position: 'fixed', width: '0', height: '0', border: '0', right: '0', bottom: '0' });
    document.body.appendChild(frame);
    const doc = frame.contentWindow!.document;
    doc.open();
    doc.write(html);
    doc.close();
    await new Promise((r) => setTimeout(r, 250));
    frame.contentWindow!.focus();
    frame.contentWindow!.print();
    setTimeout(() => frame.remove(), 60_000);
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: r.title });
  } else {
    await Print.printAsync({ uri });
  }
}
