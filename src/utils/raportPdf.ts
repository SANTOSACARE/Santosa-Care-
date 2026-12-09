import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { SchoolProfile, Student, ViolationRecord } from '../types.ts';
import { formatShortSlashDate, todayTitimangsa, todayYmd } from './dateFormat.ts';

function loadImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 });
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk PDF.'));
    img.src = dataUrl;
  });
}

function getImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return 'JPEG';
  }
  if (dataUrl.startsWith('data:image/webp')) {
    return 'WEBP';
  }
  return 'PNG';
}

export async function exportRaportPdf(
  records: ViolationRecord[],
  schoolProfile: SchoolProfile,
  options: {
    student?: Student | null;
    kotaTitimangsa?: string;
    appName?: string;
  } = {},
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  let cursorY = 12;

  // Kop Sekolah / Header
  if (schoolProfile.kopSekolahDataUrl) {
    try {
      const dims = await loadImageDimensions(schoolProfile.kopSekolahDataUrl);
      const ratio = dims.height / dims.width;
      let drawW = contentWidth;
      let drawH = drawW * ratio;
      if (drawH > 32) {
        drawH = 32;
        drawW = drawH / ratio;
      }
      const drawX = marginX + (contentWidth - drawW) / 2;
      doc.addImage(
        schoolProfile.kopSekolahDataUrl,
        getImageFormat(schoolProfile.kopSekolahDataUrl),
        drawX,
        cursorY,
        drawW,
        drawH,
      );
      cursorY += drawH + 3;
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.5);
      doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
      cursorY += 7;
    } catch {
      cursorY += 4;
    }
  } else {
    if (schoolProfile.logoDataUrl) {
      try {
        doc.addImage(
          schoolProfile.logoDataUrl,
          getImageFormat(schoolProfile.logoDataUrl),
          marginX,
          cursorY,
          16,
          16,
        );
      } catch {
        // Ignore broken optional logo
      }
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(
      (schoolProfile.namaMadrasah || 'MADRASAH TSANAWIYAH SANTOSA').toUpperCase(),
      pageWidth / 2,
      cursorY + 6,
      { align: 'center' },
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Bimbingan Penyuluhan / Bimbingan Konseling (BP/BK)', pageWidth / 2, cursorY + 11, {
      align: 'center',
    });
    cursorY += 18;
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.6);
    doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
    cursorY += 7;
  }

  // Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(0, 0, 0);
  doc.text('RAPORT CATATAN PELANGGARAN & PRESTASI KETERTIBAN SISWA', pageWidth / 2, cursorY, {
    align: 'center',
  });
  cursorY += 5.5;

  const student = options.student || null;
  if (student) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, cursorY, contentWidth, 24, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);

    const col1X = marginX + 3;
    const col2X = marginX + contentWidth / 2 + 2;
    doc.text(`Nama Siswa : ${student.nama || '-'}`, col1X, cursorY + 5.5);
    doc.text(`Kelas : ${student.paralel || '-'}`, col2X, cursorY + 5.5);
    doc.text(`NISN : ${student.nisn || '-'}`, col1X, cursorY + 11);
    doc.text(
      `Orang Tua : ${student.ayahKandung || '-'} / ${student.ibuKandung || '-'}`,
      col2X,
      cursorY + 11,
    );
    doc.text(`Alamat : ${(student.alamatKp || '-').slice(0, 85)}`, col1X, cursorY + 16.5);

    const ringan = records.filter((r) => r.kategori === 'Ringan').length;
    const sedang = records.filter((r) => r.kategori === 'Sedang').length;
    const berat = records.filter((r) => r.kategori === 'Berat').length;
    const predikat =
      records.length === 0
        ? 'Teladan / Tertib (Nihil Pelanggaran)'
        : berat > 0
          ? 'Perlu Pembinaan Khusus'
          : sedang > 0
            ? 'Perlu Pembinaan Sedang'
            : 'Perlu Pembinaan Ringan';
    doc.setFont('helvetica', 'bold');
    doc.text(
      `Ringkasan: Total ${records.length} (Ringan: ${ringan}, Sedang: ${sedang}, Berat: ${berat}) · Predikat: ${predikat}`,
      col1X,
      cursorY + 21.5,
    );
    cursorY += 28;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `${schoolProfile.namaMadrasah || 'Madrasah'} · Rekap Raport Seluruh Siswa (${records.length} catatan)`,
      pageWidth / 2,
      cursorY,
      { align: 'center' },
    );
    cursorY += 5.5;
  }

  const head = student
    ? [['No', 'Waktu', 'Jenis Pelanggaran', 'Kategori', 'Status Proses', 'Foto']]
    : [['No', 'Waktu', 'Nama Siswa', 'Kelas', 'Jenis Pelanggaran', 'Kategori', 'Status Proses', 'Foto']];

  const body = records.map((item, idx) => {
    const waktu = `${formatShortSlashDate(item.tanggal)}\n${item.jam} WIB`;
    const jenis = item.keterangan ? `${item.jenisPelanggaran}\n(${item.keterangan})` : item.jenisPelanggaran;
    const fotoLabel = item.fotoDataUrl ? '' : '-';
    if (student) {
      return [String(idx + 1), waktu, jenis, item.kategori, item.status, fotoLabel];
    }
    return [
      String(idx + 1),
      waktu,
      item.studentSnapshot.nama || '-',
      item.studentSnapshot.kelas || '-',
      jenis,
      item.kategori,
      item.status,
      fotoLabel,
    ];
  });

  const fotoColIdx = student ? 5 : 7;

  const totalRingan = records.filter((r) => r.kategori === 'Ringan').length;
  const totalSedang = records.filter((r) => r.kategori === 'Sedang').length;
  const totalBerat = records.filter((r) => r.kategori === 'Berat').length;
  const totalPelanggaran = records.length;

  const foot =
    records.length > 0
      ? [
          student
            ? [
                '',
                'TOTAL',
                `Ringan: ${totalRingan} · Sedang: ${totalSedang} · Berat: ${totalBerat}`,
                'TOTAL',
                `${totalPelanggaran} Kali`,
                '-',
              ]
            : [
                '',
                'TOTAL',
                `${new Set(records.map((r) => r.studentId || r.studentSnapshot.nama.toLowerCase())).size} Siswa`,
                '-',
                `Ringan: ${totalRingan} · Sedang: ${totalSedang} · Berat: ${totalBerat}`,
                'TOTAL',
                `${totalPelanggaran} Kali`,
                '-',
              ],
        ]
      : undefined;

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head,
    body:
      body.length > 0
        ? body
        : [
            student
              ? ['-', '-', 'Belum ada catatan pelanggaran (Siswa Tertib)', '-', '-', '-']
              : ['-', '-', '-', '-', 'Belum ada catatan pelanggaran', '-', '-', '-'],
          ],
    foot,
    showFoot: 'lastPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      valign: 'middle',
      cellPadding: 2,
      minCellHeight: records.some((r) => Boolean(r.fotoDataUrl)) ? 14 : 8,
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      halign: 'left',
      minCellHeight: 8,
    },
    footStyles: {
      fillColor: [240, 253, 250],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      minCellHeight: 8,
    },
    columnStyles: student
      ? {
          0: { cellWidth: 10, halign: 'center' },
          1: { cellWidth: 26 },
          2: { cellWidth: 64 },
          3: { cellWidth: 22 },
          4: { cellWidth: 34 },
          5: { cellWidth: 26, halign: 'center' },
        }
      : {
          0: { cellWidth: 9, halign: 'center' },
          1: { cellWidth: 22 },
          2: { cellWidth: 30 },
          3: { cellWidth: 14 },
          4: { cellWidth: 42 },
          5: { cellWidth: 18 },
          6: { cellWidth: 26 },
          7: { cellWidth: 21, halign: 'center' },
        },
    didDrawCell: (hookData) => {
      if (hookData.section !== 'body' || hookData.column.index !== fotoColIdx) return;
      const rec = records[hookData.row.index];
      if (!rec?.fotoDataUrl) return;
      try {
        const pad = 1.5;
        const maxW = hookData.cell.width - pad * 2;
        const maxH = hookData.cell.height - pad * 2;
        const size = Math.min(maxW, maxH, 14);
        const drawX = hookData.cell.x + (hookData.cell.width - size) / 2;
        const drawY = hookData.cell.y + (hookData.cell.height - size) / 2;
        doc.addImage(
          rec.fotoDataUrl,
          getImageFormat(rec.fotoDataUrl),
          drawX,
          drawY,
          size,
          size,
        );
      } catch {
        // Ignore broken optional photo
      }
    },
  });

  if (records.length > 0) {
    const afterDetail = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
    let rekapY = (afterDetail?.finalY ?? cursorY + 20) + 8;
    if (rekapY + 26 > pageHeight - 14) {
      doc.addPage();
      rekapY = 18;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      student
        ? `REKAP JUMLAH PELANGGARAN YANG DILAKUKAN (${student.nama})`
        : 'REKAP JUMLAH PELANGGARAN YANG DILAKUKAN PER SISWA',
      marginX,
      rekapY,
    );
    rekapY += 3;

    if (student) {
      const byType = new Map<string, { jenis: string; kategori: string; count: number }>();
      records.forEach((r) => {
        const key = `${r.jenisPelanggaran.trim().toLowerCase()}::${r.kategori}`;
        const cur = byType.get(key) || {
          jenis: r.jenisPelanggaran,
          kategori: r.kategori,
          count: 0,
        };
        cur.count += 1;
        byType.set(key, cur);
      });
      const typeRows = Array.from(byType.values()).sort(
        (a, b) => b.count - a.count || a.jenis.localeCompare(b.jenis, 'id'),
      );

      autoTable(doc, {
        startY: rekapY,
        margin: { left: marginX, right: marginX },
        head: [['No', 'Jenis Pelanggaran', 'Kategori', 'Jumlah Dilakukan']],
        body: typeRows.map((row, idx) => [
          String(idx + 1),
          row.jenis,
          row.kategori,
          `${row.count} Kali`,
        ]),
        foot: [
          [
            '',
            'TOTAL PELANGGARAN YANG DILAKUKAN',
            `R:${totalRingan} · S:${totalSedang} · B:${totalBerat}`,
            `${totalPelanggaran} Kali`,
          ],
        ],
        showFoot: 'lastPage',
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8,
          textColor: [15, 23, 42],
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          cellPadding: 2,
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
        },
        footStyles: {
          fillColor: [240, 253, 250],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 12, halign: 'center' },
          1: { cellWidth: 102 },
          2: { cellWidth: 34 },
          3: { cellWidth: 34, halign: 'center' },
        },
      });
    } else {
      const byStudent = new Map<
        string,
        { nama: string; kelas: string; ringan: number; sedang: number; berat: number; total: number }
      >();
      records.forEach((r) => {
        const key = r.studentId || r.studentSnapshot.nama.trim().toLowerCase();
        const cur = byStudent.get(key) || {
          nama: r.studentSnapshot.nama || '-',
          kelas: r.studentSnapshot.kelas || '-',
          ringan: 0,
          sedang: 0,
          berat: 0,
          total: 0,
        };
        if (r.kategori === 'Ringan') cur.ringan += 1;
        else if (r.kategori === 'Sedang') cur.sedang += 1;
        else if (r.kategori === 'Berat') cur.berat += 1;
        cur.total += 1;
        byStudent.set(key, cur);
      });
      const studentRows = Array.from(byStudent.values()).sort(
        (a, b) =>
          b.total - a.total ||
          b.berat - a.berat ||
          b.sedang - a.sedang ||
          a.nama.localeCompare(b.nama, 'id'),
      );

      autoTable(doc, {
        startY: rekapY,
        margin: { left: marginX, right: marginX },
        head: [['No', 'Nama Siswa', 'Kelas', 'Ringan', 'Sedang', 'Berat', 'Total Dilakukan']],
        body: studentRows.map((row, idx) => [
          String(idx + 1),
          row.nama,
          row.kelas,
          String(row.ringan),
          String(row.sedang),
          String(row.berat),
          `${row.total} Kali`,
        ]),
        foot: [
          [
            '',
            `TOTAL KESELURUHAN (${studentRows.length} Siswa)`,
            '-',
            String(totalRingan),
            String(totalSedang),
            String(totalBerat),
            `${totalPelanggaran} Kali`,
          ],
        ],
        showFoot: 'lastPage',
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 8,
          textColor: [15, 23, 42],
          lineColor: [203, 213, 225],
          lineWidth: 0.2,
          cellPadding: 2,
        },
        headStyles: {
          fillColor: [241, 245, 249],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
        },
        footStyles: {
          fillColor: [240, 253, 250],
          textColor: [15, 23, 42],
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 11, halign: 'center' },
          1: { cellWidth: 66 },
          2: { cellWidth: 23 },
          3: { cellWidth: 18, halign: 'center' },
          4: { cellWidth: 18, halign: 'center' },
          5: { cellWidth: 18, halign: 'center' },
          6: { cellWidth: 28, halign: 'center' },
        },
      });
    }
  }

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  let footerY = (lastTable?.finalY ?? cursorY + 20) + 12;
  if (footerY + 34 > pageHeight - 14) {
    doc.addPage();
    footerY = 20;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(0, 0, 0);

  const leftX = marginX + 6;
  const rightX = pageWidth - marginX - 62;

  doc.text('Mengetahui,', leftX, footerY);
  doc.text('Kepala Madrasah', leftX, footerY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(schoolProfile.namaKepala || '......................', leftX, footerY + 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`NUPTK. ${schoolProfile.nuptkKepala || '-'}`, leftX, footerY + 28.5);

  doc.setFontSize(9);
  doc.text(todayTitimangsa(options.kotaTitimangsa || 'Garut'), rightX, footerY);
  doc.text('Koordinator BP/BK', rightX, footerY + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(schoolProfile.namaBpBk || '......................', rightX, footerY + 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`NUPTK. ${schoolProfile.nuptkBpBk || '-'}`, rightX, footerY + 28.5);

  const slug = student
    ? student.nama.replace(/[^a-zA-Z0-9_-]+/g, '-')
    : (options.appName || 'SantosaCare').replace(/[^a-zA-Z0-9_-]+/g, '-');
  doc.save(`Raport-Siswa-${slug}-${todayYmd()}.pdf`);
}
