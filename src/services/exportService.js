import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';

export function exportToPDF({ title, subtitle, headers, rows, filename = 'iswachh-report.pdf' }) {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.setTextColor(4, 120, 87);
  doc.text(title || 'i-Swachh SCET Report', 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitle || `Generated on ${new Date().toLocaleString()}`, 14, 25);

  let y = 35;
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.setFont(undefined, 'bold');
  doc.text(headers.join('  |  '), 14, y);
  y += 6;
  doc.setFont(undefined, 'normal');

  rows.forEach((row) => {
    if (y > 280) {
      doc.addPage();
      y = 20;
    }
    const line = row.map((cell) => String(cell ?? '')).join('  |  ');
    doc.text(line.slice(0, 95), 14, y);
    y += 6;
  });

  doc.save(filename);
}

export function exportToExcel({ sheets, filename = 'iswachh-report.xlsx' }) {
  const wb = XLSX.utils.book_new();
  sheets.forEach(({ name, data }) => {
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  });
  XLSX.writeFile(wb, filename);
}
