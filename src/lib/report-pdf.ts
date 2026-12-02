import { jsPDF } from 'jspdf';
import type { MonthlyReportData, WeeklyReportData } from '@/lib/report-email';
import type { ReportType } from '@/lib/report-period';

const CRIMSON = '#A40104';
const INK = '#1C1C1E';
const MUTED = '#4B5563';

export function buildReportPdf(type: ReportType, data: WeeklyReportData | MonthlyReportData): string {
  const doc = new jsPDF({ unit: 'mm', format: 'letter', compress: true });
  const margin = 16;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  const height = doc.internal.pageSize.getHeight();
  const bottom = height - 22;
  const bodyTop = 51;
  const title = type === 'monthly' ? 'Monthly Activity Report' : 'Weekly Activity Report';
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
  const date = new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
  const formatDate = (key: string) => date.format(new Date(`${key}T00:00:00Z`));
  let y = 0;

  function font(size: number, weight: 'normal' | 'bold', color = INK) {
    doc.setFont('helvetica', weight).setFontSize(size).setTextColor(color);
  }

  function pageHeader() {
    doc.setDrawColor(CRIMSON).setLineWidth(0.9).line(margin, 16, margin + width, 16);
    font(9, 'bold', CRIMSON);
    doc.text('WINCHESTER FIRE DEPARTMENT  |  DIVISION OF EMS', margin, 23);
    font(23, 'bold');
    doc.text(title, margin, 34);
    font(11, 'normal', MUTED);
    doc.text(data.periodLabel, margin, 42);
    y = bodyTop;
  }

  function newPage() {
    doc.addPage();
    pageHeader();
  }

  function table(heading: string, headers: string[], widths: number[], rows: string[][]) {
    const columns = widths.map((fraction) => fraction * width);
    const lineHeight = 4.3;
    const padding = 4;
    const headingHeight = 8;
    const headerHeight = headingHeight + lineHeight + padding;
    const fullPageRowSpace = bottom - bodyTop - headerHeight;

    function drawRow(cells: string[][], lines: number, fill: string, bold = false) {
      const rowHeight = lines * lineHeight + padding;
      doc.setFillColor(fill).rect(margin, y, width, rowHeight, 'F');
      font(10, bold ? 'bold' : 'normal');
      let x = margin;
      cells.forEach((cell, index) => {
        if (cell.length) doc.text(cell, x + 2, y + 4.5, { lineHeightFactor: lineHeight / (10 * 25.4 / 72) });
        x += columns[index];
      });
      y += rowHeight;
    }

    function headingAndHeaders(label: string) {
      font(13, 'bold', CRIMSON);
      doc.text(label, margin, y + 5);
      y += headingHeight;
      drawRow(headers.map((header) => [header]), 1, '#E9EAEC', true);
    }

    rows.forEach((row, index) => {
      font(10, 'normal');
      const cells = row.map((cell, column) => doc.splitTextToSize(cell, columns[column] - 4) as string[]);
      const totalLines = Math.max(...cells.map((cell) => cell.length), 1);
      const rowHeight = totalLines * lineHeight + padding;
      const fill = index % 2 === 0 ? '#FFFFFF' : '#F5F5F6';
      const minimumRowHeight = rowHeight <= fullPageRowSpace ? rowHeight : lineHeight + padding;
      let offset = 0;

      if (index === 0) {
        if (y + headerHeight + minimumRowHeight > bottom) newPage();
        headingAndHeaders(heading);
      }
      while (offset < totalLines) {
        const needed = offset === 0 ? minimumRowHeight : lineHeight + padding;
        if (y + needed > bottom) {
          newPage();
          headingAndHeaders(`${heading} (continued)`);
        }
        const lines = Math.min(totalLines - offset, Math.floor((bottom - y - padding) / lineHeight));
        drawRow(cells.map((cell) => cell.slice(offset, offset + lines)), lines, fill);
        offset += lines;
      }
    });
    y += 6;
  }

  pageHeader();
  const { activity, classes, classWindows, lookahead } = data;
  table('Activity', ['Students', 'Scheduled hours', 'Days covered', 'Approved shifts', 'Cancelled'], [0.17, 0.23, 0.2, 0.23, 0.17], [
    [activity.students, activity.hours, activity.days, activity.shifts, activity.cancelled].map(number.format),
  ]);

  if ('roster' in data) {
    const { roster, registry, evaluations } = data;
    table('Monthly overview', ['Roster', 'Registry', 'Evaluations'], [0.32, 0.36, 0.32], [[
      `${roster.certified} certified\n${roster.pending} pending\n${roster.expired} expired`,
      `${registry.trainingSites} active TEIs\n${registry.instructors} active instructors\n${registry.classes} classes active in period`,
      `${evaluations.count} submitted\n${evaluations.averageOverall?.toFixed(1) ?? 'N/A'} average rating\n${evaluations.flagged} flagged`,
    ]]);
  }

  table('Hours by class', ['Class', 'Students', 'Hours', 'Shifts', 'Days'], [0.54, 0.13, 0.11, 0.11, 0.11],
    classes.length ? classes.map((row) => [
      [row.name, row.level && `Level ${row.level}`, row.siteName, row.instructorName].filter(Boolean).join(' / '),
      ...[row.students, row.hours, row.shifts, row.days].map(number.format),
    ]) : [['No approved shifts in this period.']]);

  const windowRows = [
    ...classWindows.active.map((row) => ['Active in period', row.name, `${formatDate(row.classStartDate)} to ${formatDate(row.rideTimeEndDate)}`]),
    ...classWindows.openingSoon.map((row) => ['Opening soon', row.name, formatDate(row.classStartDate)]),
    ...classWindows.closingSoon.map((row) => ['Closing soon', row.name, formatDate(row.rideTimeEndDate)]),
  ];
  table('Class ride-time windows', ['Status', 'Class', 'Window / date'], [0.19, 0.46, 0.35],
    windowRows.length ? windowRows : [['None to report']]);

  table('Seven-day lookahead', ['Date', 'Students', 'Preceptors', 'Notes'], [0.21, 0.12, 0.15, 0.52], lookahead.map((day) => [
    formatDate(day.date),
    number.format(day.approvedStudents),
    number.format(day.preceptorCount),
    [
      day.blocked && (day.blockReason ? `Blocked: ${day.blockReason}` : 'Blocked for new requests'),
      day.overCapacity && 'Over preceptor pool',
      day.pendingRequests > 0 && `${day.pendingRequests} pending`,
      ...day.classesEnding.map((name) => `Class ending: ${name}`),
    ].filter(Boolean).join('\n'),
  ]));

  if (y + 14 > bottom) newPage();
  font(9, 'normal', MUTED);
  doc.text('Hours reflect approved schedules and may not reflect verified attendance.', margin, y + 3);
  if (activity.excluded) {
    doc.text(`Approved shifts excluded from hours due to unusable times: ${activity.excluded}.`, margin, y + 8);
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setDrawColor('#D1D5DB').setLineWidth(0.3).line(margin, height - 17, margin + width, height - 17);
    font(9, 'normal', MUTED);
    doc.text('WFD EMS Student Training & Rotation Portal', margin, height - 12);
    doc.text(`${page} / ${pages}`, margin + width, height - 12, { align: 'right' });
  }

  doc.setProperties({ title: `${title} - ${data.periodLabel}`, author: 'Winchester Fire Department' });
  return Buffer.from(doc.output('arraybuffer')).toString('base64');
}
