import type { OfficeDocumentTheme } from '@memora/shared';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  PageNumber,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

interface DocxOptions {
  title?: string;
  theme?: OfficeDocumentTheme;
}

interface RunTheme {
  font?: string;
  color?: string;
}

function fontName(value: string | undefined, fallback: string): string {
  const name = (value ?? '').split(',')[0]?.replace(/["']/g, '').trim();
  return name || fallback;
}

function hexColor(value: string | undefined, fallback: string): string {
  const color = (value ?? '').replace('#', '').trim();
  return /^[0-9a-f]{6}$/i.test(color) ? color : fallback;
}

function inlineRuns(text: string, bold = false, style: RunTheme = {}): TextRun[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).filter(Boolean);
  return parts.map(part => {
    const runStyle = {
      ...(style.font ? { font: style.font } : {}),
      ...(style.color ? { color: style.color } : {}),
    };
    if (part.startsWith('**') && part.endsWith('**')) return new TextRun({ text: part.slice(2, -2), bold: true, ...runStyle });
    if (part.startsWith('*') && part.endsWith('*')) return new TextRun({ text: part.slice(1, -1), italics: true, ...runStyle });
    if (part.startsWith('`') && part.endsWith('`')) return new TextRun({ text: part.slice(1, -1), font: 'Courier New', shading: { fill: 'F1F5F9' } });
    return new TextRun({ text: part, bold, ...runStyle });
  });
}

function cleanCell(value: string): string {
  return value.trim().replace(/^\|/, '').replace(/\|$/, '').trim();
}

function splitTableRow(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cleanCell);
}

function headingLevel(marks: string): (typeof HeadingLevel)[keyof typeof HeadingLevel] {
  switch (marks.length) {
    case 1: return HeadingLevel.HEADING_1;
    case 2: return HeadingLevel.HEADING_2;
    case 3: return HeadingLevel.HEADING_3;
    case 4: return HeadingLevel.HEADING_4;
    case 5: return HeadingLevel.HEADING_5;
    default: return HeadingLevel.HEADING_6;
  }
}

interface TableTheme {
  headingFont: string;
  bodyFont: string;
  headingColor: string;
  textColor: string;
  accentColor: string;
}

function tableFromLines(lines: string[], theme: TableTheme): Table {
  const rows = lines.map(splitTableRow);
  const header = rows[0] ?? [];
  const body = rows.slice(1);
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 2, color: theme.accentColor },
      bottom: { style: BorderStyle.SINGLE, size: 2, color: theme.accentColor },
      left: { style: BorderStyle.SINGLE, size: 2, color: theme.accentColor },
      right: { style: BorderStyle.SINGLE, size: 2, color: theme.accentColor },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: 'D5DCE3' },
      insideVertical: { style: BorderStyle.SINGLE, size: 2, color: 'D5DCE3' },
    },
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: header.map(cell => new TableCell({
          shading: { fill: 'EAF2F2' },
          children: [new Paragraph({
            spacing: { before: 40, after: 40 },
            children: inlineRuns(cell, true, { font: theme.headingFont, color: theme.headingColor }),
          })],
        })),
      }),
      ...body.map((row, rowIndex) => new TableRow({
        cantSplit: true,
        children: row.map(cell => new TableCell({
          ...(rowIndex % 2 === 1 ? { shading: { fill: 'F8FAFC' } } : {}),
          children: [new Paragraph({
            spacing: { before: 30, after: 30 },
            children: inlineRuns(cell, false, { font: theme.bodyFont, color: theme.textColor }),
          })],
        })),
      })),
    ],
  });
}

function isTableSeparator(line: string): boolean {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

function footerRuns(template: string | undefined, theme: RunTheme): TextRun[] {
  const source = template?.trim() || 'Memora · {page} / {pages}';
  const normalized = /\{(?:page|pages)\}/.test(source) ? source : `${source} · {page} / {pages}`;
  const children: Array<string | (typeof PageNumber)[keyof typeof PageNumber]> = [];
  const pattern = /\{page\}|\{pages\}/g;
  let cursor = 0;
  for (const match of normalized.matchAll(pattern)) {
    if (match.index > cursor) children.push(normalized.slice(cursor, match.index));
    children.push(match[0] === '{page}' ? PageNumber.CURRENT : PageNumber.TOTAL_PAGES);
    cursor = match.index + match[0].length;
  }
  if (cursor < normalized.length) children.push(normalized.slice(cursor));
  return [new TextRun({
    children,
    size: 16,
    ...(theme.font ? { font: theme.font } : {}),
    ...(theme.color ? { color: theme.color } : {}),
  })];
}

/** Converte il Markdown finale in un documento Word leggibile. */
export async function renderDocxFromMarkdown(markdown: string, options: DocxOptions = {}): Promise<Buffer> {
  const theme = options.theme ?? {};
  const margins = {
    top: Math.round((theme.pageMargins?.top ?? 54) * 20),
    right: Math.round((theme.pageMargins?.right ?? 52) * 20),
    bottom: Math.round((theme.pageMargins?.bottom ?? 52) * 20),
    left: Math.round((theme.pageMargins?.left ?? 52) * 20),
  };
  const bodyFont = fontName(theme.fontFamily, 'Helvetica');
  const headingFont = fontName(theme.headingFontFamily ?? theme.fontFamily, 'Georgia');
  const headingColor = hexColor(theme.headingColor, '111827');
  const textColor = hexColor(theme.textColor, '263449');
  const accentColor = hexColor(theme.accentColor, 'CBD5E1');
  const tableTheme: TableTheme = { headingFont, bodyFont, headingColor, textColor, accentColor };
  const normalized = markdown.replaceAll('\r\n', '\n');
  const lines = normalized.split('\n');
  const children: Array<Paragraph | Table> = [];

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? '';
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (/^```/.test(trimmed)) {
      const code: string[] = [];
      index++;
      while (index < lines.length && !/^```/.test((lines[index] ?? '').trim())) {
        code.push(lines[index] ?? '');
        index++;
      }
      children.push(new Paragraph({
        shading: { fill: 'F8FAFC' },
        spacing: { before: 120, after: 120 },
        children: code.length > 0
          ? code.map((codeLine, codeIndex) => new TextRun({ text: codeLine, font: 'Courier New', size: 20, break: codeIndex > 0 ? 1 : 0 }))
          : [new TextRun({ text: '', font: 'Courier New', size: 20 })],
      }));
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      children.push(new Paragraph({
        heading: headingLevel(heading[1]!),
        children: inlineRuns(heading[2]!, false, { font: headingFont, color: headingColor }),
      }));
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      children.push(new Paragraph({
        bullet: { level: 0 },
        children: inlineRuns(line.replace(/^\s*[-*+]\s+/, '')),
      }));
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      children.push(new Paragraph({
        bullet: { level: 0 },
        children: inlineRuns(line.replace(/^\s*\d+[.)]\s+/, '')),
      }));
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      children.push(new Paragraph({
        indent: { left: 360 },
        children: inlineRuns(line.replace(/^\s*>\s?/, '')),
      }));
      continue;
    }

    if (trimmed.startsWith('|') && isTableSeparator(lines[index + 1] ?? '')) {
      const tableLines = [line];
      index += 2;
      while (index < lines.length && /^\s*\|/.test(lines[index] ?? '')) {
        tableLines.push(lines[index]!);
        index++;
      }
      index--;
      children.push(tableFromLines(tableLines, tableTheme));
      continue;
    }

    const paragraphLines = [trimmed];
    while (index + 1 < lines.length) {
      const next = (lines[index + 1] ?? '').trim();
      if (!next || /^(#{1,6})\s+/.test(next) || /^\s*[-*+]\s+/.test(lines[index + 1] ?? '') || /^\s*\d+[.)]\s+/.test(lines[index + 1] ?? '') || /^```/.test(next) || /^\s*\|/.test(next) || /^\s*>\s?/.test(lines[index + 1] ?? '')) break;
      paragraphLines.push(next);
      index++;
    }
    children.push(new Paragraph({ spacing: { after: 120 }, children: inlineRuns(paragraphLines.join(' '), false, { font: bodyFont, color: textColor }) }));
  }

  if (children.length === 0) {
    children.push(new Paragraph({ children: [new TextRun({ text: 'Documento vuoto.' })] }));
  }

  const headingStyles = theme.headingColor || theme.headingFontFamily || theme.fontFamily ? {
    heading1: { run: { font: headingFont, color: headingColor, size: 32, bold: true }, paragraph: { spacing: { before: 220, after: 80 } } },
    heading2: { run: { font: headingFont, color: headingColor, size: 26, bold: true }, paragraph: { spacing: { before: 180, after: 60 } } },
    heading3: { run: { font: headingFont, color: headingColor, size: 22, bold: true }, paragraph: { spacing: { before: 140, after: 40 } } },
    heading4: { run: { font: headingFont, color: headingColor, size: 20, bold: true }, paragraph: { spacing: { before: 120, after: 40 } } },
    heading5: { run: { font: headingFont, color: headingColor, size: 20, bold: true } },
    heading6: { run: { font: headingFont, color: headingColor, size: 20, bold: true } },
  } : {};
  const header = theme.header?.trim()
    ? new Header({
        children: [new Paragraph({
          spacing: { after: 80 },
          children: [new TextRun({ text: theme.header.trim(), font: headingFont, size: 16, color: headingColor })],
        })],
      })
    : undefined;
  const footer = theme.footer?.trim()
    ? new Footer({
        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: footerRuns(theme.footer, { font: bodyFont, color: textColor }) })],
      })
    : undefined;
  const document = new Document({
    ...(options.title ? { title: options.title } : {}),
    styles: {
      default: {
        document: {
          run: {
            ...(theme.fontFamily ? { font: bodyFont } : {}),
            ...(theme.bodySize ? { size: Math.round(theme.bodySize * 2) } : {}),
            ...(theme.textColor ? { color: textColor } : {}),
          },
        },
        ...headingStyles,
      },
    },
    sections: [{
      ...(header ? { headers: { default: header } } : {}),
      ...(footer ? { footers: { default: footer } } : {}),
      properties: { page: { margin: margins } },
      children,
    }],
  });
  return Packer.toBuffer(document);
}
