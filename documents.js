export function blocksFromText(text = '') {
  return String(text).replace(/\r\n?/g, '\n').split('\n').map(line => {
    const value = line.trim();
    if (!value) return null;
    const heading = value.match(/^(#{1,3})\s+(.+)$/);
    if (heading) return { type: heading[1].length === 1 ? 'title' : heading[1].length === 2 ? 'heading' : 'subheading', text: heading[2] };
    if (/^-\s+/.test(value)) return { type: 'bullet', text: value.slice(2) };
    return { type: 'paragraph', text: value };
  }).filter(Boolean);
}

export function safeFileStem(packageInfo, kind) {
  const slug = `${packageInfo.company}-${packageInfo.title}`.normalize('NFKD').replace(/[^a-zA-Z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return `${slug || 'application'}-${kind === 'cv' ? 'CV' : 'Cover-Letter'}-DRAFT`;
}

export function renderDocumentPreview(container, text) {
  const tags = { title: 'h2', heading: 'h3', subheading: 'h4', paragraph: 'p', bullet: 'p' };
  container.replaceChildren(...blocksFromText(text).map(block => {
    const element = document.createElement(tags[block.type]);
    element.textContent = block.text;
    if (block.type === 'bullet') element.className = 'document-bullet';
    return element;
  }));
}

export async function makeWordBlob(text, docx) {
  const children = blocksFromText(text).map(block => {
    const size = { title: 34, heading: 26, subheading: 23, paragraph: 21, bullet: 21 }[block.type];
    return new docx.Paragraph({
      children: [new docx.TextRun({ text: block.text, font: 'Arial', size, bold: ['title', 'heading', 'subheading'].includes(block.type), color: '172D46' })],
      spacing: { before: ['heading', 'subheading'].includes(block.type) ? 180 : 0, after: block.type === 'bullet' ? 45 : 110, line: 280 },
      ...(block.type === 'bullet' ? { bullet: { level: 0 } } : {}),
      keepNext: ['title', 'heading', 'subheading'].includes(block.type)
    });
  });
  const document = new docx.Document({ sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 } } }, children }] });
  return docx.Packer.toBlob(document);
}

export function makePdfBlob(text, jsPDF, fontBytes) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  let binary = '';
  const bytes = new Uint8Array(fontBytes);
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  pdf.addFileToVFS('Lato-Regular.ttf', btoa(binary));
  pdf.addFont('Lato-Regular.ttf', 'Lato', 'normal');
  pdf.setFont('Lato');
  const width = 170, left = 20, bottom = 277;
  let y = 22;
  for (const block of blocksFromText(text)) {
    const size = { title: 17, heading: 12.5, subheading: 11, paragraph: 10.5, bullet: 10.5 }[block.type];
    const lineHeight = size > 12 ? 7 : 5.3;
    const before = ['heading', 'subheading'].includes(block.type) ? 3 : 0;
    const after = block.type === 'bullet' ? 1 : 2;
    const indent = block.type === 'bullet' ? 5 : 0;
    pdf.setFontSize(size);
    const lines = pdf.splitTextToSize(`${block.type === 'bullet' ? '• ' : ''}${block.text}`, width - indent);
    if (y + before + lineHeight * lines.length > bottom) { pdf.addPage(); y = 22; }
    y += before;
    for (const line of lines) {
      if (y + lineHeight > bottom) { pdf.addPage(); y = 22; }
      pdf.text(line, left + indent, y);
      y += lineHeight;
    }
    y += after;
  }
  return pdf.output('blob');
}

