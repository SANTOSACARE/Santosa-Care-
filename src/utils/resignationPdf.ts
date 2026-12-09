import { jsPDF } from 'jspdf';
import type { ResignationLetterData, SchoolProfile } from '../types.ts';
import { formatHariTanggalLengkap, todayYmd } from './dateFormat.ts';

function loadImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 });
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk PDF.'));
    img.src = dataUrl;
  });
}

function getImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'PNG';
}

async function drawSigBlock(
  doc: jsPDF,
  opts: {
    centerX: number;
    topY: number;
    topLine?: string;
    roleLine: string;
    nameLine: string;
    subLine?: string;
    sigDataUrl?: string;
  },
): Promise<void> {
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);

  if (opts.topLine) {
    doc.text(opts.topLine, opts.centerX, opts.topY, { align: 'center' });
  }
  doc.text(opts.roleLine, opts.centerX, opts.topY + 4.5, { align: 'center' });

  const boxTop = opts.topY + 6;
  const boxHeight = 16;
  if (opts.sigDataUrl) {
    try {
      const dims = await loadImageDimensions(opts.sigDataUrl);
      const maxW = 36;
      const maxH = 14;
      const ratio = dims.height / dims.width;
      let drawW = maxW;
      let drawH = drawW * ratio;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH / ratio;
      }
      doc.addImage(
        opts.sigDataUrl,
        getImageFormat(opts.sigDataUrl),
        opts.centerX - drawW / 2,
        boxTop + (boxHeight - drawH) / 2,
        drawW,
        drawH,
      );
    } catch {
      // ignore invalid optional signature
    }
  }

  const nameY = boxTop + boxHeight + 3.5;
  doc.setFont('times', 'bold');
  doc.setFontSize(10);
  const safeName = opts.nameLine || '( ........................ )';
  doc.text(safeName, opts.centerX, nameY, { align: 'center' });
  const nw = doc.getTextWidth(safeName);
  doc.setLineWidth(0.3);
  doc.line(opts.centerX - nw / 2, nameY + 0.8, opts.centerX + nw / 2, nameY + 0.8);

  if (opts.subLine) {
    doc.setFont('times', 'normal');
    doc.setFontSize(8.5);
    doc.text(opts.subLine, opts.centerX, nameY + 4.5, { align: 'center' });
  }
}

export async function exportResignationPdf(
  data: ResignationLetterData,
  schoolProfile: SchoolProfile,
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 20;
  const contentWidth = pageWidth - marginX * 2;
  let y = 16;

  // Title Header
  doc.setFont('times', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.text('SURAT PERNYATAAN PENGUNDURAN DIRI SISWA', pageWidth / 2, y, { align: 'center' });
  const tw = doc.getTextWidth('SURAT PERNYATAAN PENGUNDURAN DIRI SISWA');
  doc.setLineWidth(0.45);
  doc.line(pageWidth / 2 - tw / 2, y + 1.2, pageWidth / 2 + tw / 2, y + 1.2);
  y += 6;

  doc.setFont('times', 'normal');
  doc.setFontSize(10.5);
  doc.text(`Nomor: ${data.nomorSurat || '-'}`, pageWidth / 2, y, { align: 'center' });
  y += 10;

  // Titimangsa & Addressed To Principal
  doc.setFontSize(11);
  doc.text(data.titimangsaFormatted || '', pageWidth - marginX, y, { align: 'right' });
  y += 8;

  doc.text('Kepada Yth.', marginX, y);
  y += 5.2;
  doc.setFont('times', 'bold');
  doc.text(`Kepala ${schoolProfile.namaMadrasah || 'Madrasah / Sekolah'}`, marginX, y);
  y += 5.2;
  doc.setFont('times', 'normal');
  doc.text('Di Tempat', marginX, y);
  y += 9;

  doc.setFont('times', 'italic');
  doc.text('Assalamualaikum Wr. Wb.', marginX, y);
  y += 7;

  doc.setFont('times', 'normal');
  doc.text('Saya yang bertanda tangan di bawah ini:', marginX, y);
  y += 6.5;

  const labelX = marginX + 6;
  const valX = marginX + 46;
  const infoRows: Array<[string, string]> = [
    ['Nama Lengkap Siswa', data.studentName || '-'],
    ['NISN', data.nisn || '-'],
    ['Kelas', data.studentClass || '-'],
    ['Tempat, Tgl Lahir', data.ttl || '-'],
    ['Orang Tua / Wali', `${data.parentSignerName || '-'} (${data.parentRelation})`],
    ['Alamat', data.address || '-'],
  ];

  for (const [lbl, val] of infoRows) {
    doc.text(lbl, labelX, y);
    const wrapped = doc.splitTextToSize(`: ${val}`, contentWidth - 46) as string[];
    doc.text(wrapped, valX, y);
    y += wrapped.length * 5 + 0.8;
  }
  y += 4;

  const effectiveFormatted = formatHariTanggalLengkap(data.effectiveDate);
  const para1 = doc.splitTextToSize(
    `Dengan ini mengajukan permohonan pengunduran diri sebagai peserta didik di ${schoolProfile.namaMadrasah || 'Madrasah / Sekolah'}, terhitung mulai tanggal ${effectiveFormatted}.`,
    contentWidth,
  ) as string[];
  doc.text(para1, marginX, y);
  y += para1.length * 5.2 + 4;

  const reasonText =
    data.reason?.trim() || 'Pertimbangan keluarga dan kelanjutan pendidikan peserta didik.';
  const para2 = doc.splitTextToSize(`Adapun alasan pengunduran diri ini adalah: ${reasonText}`, contentWidth) as string[];
  doc.text(para2, marginX, y);
  y += para2.length * 5.2 + 4;

  const para3 = doc.splitTextToSize(
    `Surat pernyataan pengunduran diri ini dibuat dengan penuh kesadaran tanpa ada paksaan dari pihak manapun serta telah diketahui dan disetujui oleh Orang Tua/Wali dan pihak sekolah.`,
    contentWidth,
  ) as string[];
  doc.text(para3, marginX, y);
  y += para3.length * 5.2 + 4;

  doc.text(
    'Demikian surat pengunduran diri ini disampaikan, atas perhatian Bapak/Ibu Kepala Sekolah kami ucapkan terima kasih.',
    marginX,
    y,
    { maxWidth: contentWidth },
  );
  y += 12;

  doc.setFont('times', 'italic');
  doc.text('Wassalamu’alaikum Wr. Wb.', marginX, y);
  y += 10;

  if (y + 82 > pageHeight - 14) {
    doc.addPage();
    y = 20;
  }

  const colLeftX = marginX + 36;
  const colRightX = pageWidth - marginX - 36;

  // Row 1: Orang Tua/Wali & Pemohon (Siswa)
  await drawSigBlock(doc, {
    centerX: colLeftX,
    topY: y,
    topLine: 'Mengetahui & Menyetujui,',
    roleLine: `Orang Tua / ${data.parentRelation}`,
    nameLine: data.parentSignerName || '-',
    sigDataUrl: data.signatures.ttdOrangTua,
  });

  await drawSigBlock(doc, {
    centerX: colRightX,
    topY: y,
    topLine: data.titimangsaFormatted || '',
    roleLine: 'Hormat saya, Pemohon (Siswa)',
    nameLine: data.studentName || '-',
    subLine: data.nisn && data.nisn !== '-' ? `NISN. ${data.nisn}` : undefined,
    sigDataUrl: data.signatures.ttdSiswa,
  });

  const row2Y = y + 36;
  // Row 2: Wali Kelas & Koordinator BP/BK
  await drawSigBlock(doc, {
    centerX: colLeftX,
    topY: row2Y,
    roleLine: `Wali Kelas ${data.studentClass || ''}`.trim(),
    nameLine: data.waliKelasName || '......................',
    subLine: data.waliKelasNuptk ? `NUPTK. ${data.waliKelasNuptk}` : undefined,
    sigDataUrl: data.signatures.ttdWaliKelas,
  });

  await drawSigBlock(doc, {
    centerX: colRightX,
    topY: row2Y,
    roleLine: 'Koordinator BP/BK',
    nameLine: schoolProfile.namaBpBk || '......................',
    subLine: `NUPTK. ${schoolProfile.nuptkBpBk || '-'}`,
    sigDataUrl: data.signatures.ttdBpBk,
  });

  // Row 3: Kepala Sekolah / Madrasah centered
  const row3Y = row2Y + 36;
  if (row3Y + 34 > pageHeight - 12) {
    doc.addPage();
    await drawSigBlock(doc, {
      centerX: pageWidth / 2,
      topY: 22,
      topLine: 'Menyetujui / Mengetahui,',
      roleLine: `Kepala ${schoolProfile.namaMadrasah || 'Madrasah / Sekolah'}`,
      nameLine: schoolProfile.namaKepala || '......................',
      subLine: `NUPTK. ${schoolProfile.nuptkKepala || '-'}`,
      sigDataUrl:
        data.kepalaTtdMode === 'auto'
          ? schoolProfile.stempelTtdDataUrl
          : data.signatures.ttdKepalaSekolah,
    });
  } else {
    await drawSigBlock(doc, {
      centerX: pageWidth / 2,
      topY: row3Y,
      topLine: 'Menyetujui / Mengetahui,',
      roleLine: `Kepala ${schoolProfile.namaMadrasah || 'Madrasah / Sekolah'}`,
      nameLine: schoolProfile.namaKepala || '......................',
      subLine: `NUPTK. ${schoolProfile.nuptkKepala || '-'}`,
      sigDataUrl:
        data.kepalaTtdMode === 'auto'
          ? schoolProfile.stempelTtdDataUrl
          : data.signatures.ttdKepalaSekolah,
    });
  }

  const slug = (data.studentName || 'Siswa').replace(/[^a-zA-Z0-9_-]+/g, '-');
  doc.save(`Surat-Pengunduran-Diri-${slug}-${todayYmd()}.pdf`);
}
