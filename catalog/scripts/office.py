"""Small local document CLI. Never write back to the input file."""
import argparse
import json
import shutil
import subprocess
import tempfile
from pathlib import Path
from zipfile import ZipFile

from docx import Document
from openpyxl import Workbook, load_workbook
from pptx import Presentation
from pypdf import PdfReader, PdfWriter


def reserve(path):
    if path is None or path.exists() or path.is_symlink():
        raise ValueError("Choose a new output path")
    return path


def select(spec, count):
    indexes = [int(x) - 1 for x in spec.split(",")] if spec else list(range(count))
    if not indexes or min(indexes) < 0 or max(indexes) >= count:
        raise ValueError("Page outside input range")
    return indexes


def paragraphs(doc):
    yield from doc.paragraphs
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                yield from cell.paragraphs


def slide_paragraphs(slide):
    for shape in slide.shapes:
        if shape.has_text_frame:
            yield from shape.text_frame.paragraphs
        if shape.has_table:
            for row in shape.table.rows:
                for cell in row.cells:
                    yield from cell.text_frame.paragraphs


def replace_text(items, find, new):
    if not find or new is None:
        raise ValueError("Supply --find and --with-text")
    hits = 0
    for para in items:
        runs = list(para.runs)
        text = "".join(r.text for r in runs)
        positions = [(i, j) for i, r in enumerate(runs) for j in range(len(r.text))]
        cursor = len(text)
        while (start := text.rfind(find, 0, cursor)) >= 0:
            i, first = positions[start]
            j, last = positions[start + len(find) - 1]
            tail = runs[j].text[last+1:]
            runs[i].text = runs[i].text[:first] + new + tail
            for k in range(i+1, j+1):
                runs[k].text = ""
            cursor = start
            hits += 1
    if not hits:
        raise ValueError("No matching editable text")
    return hits


def set_value(cell, value, formulas):
    cell.value = value
    if isinstance(value, str) and value.startswith("=") and not formulas:
        cell.data_type = "s"


def create(path, data, opts):
    title = data.get("title", "")
    rows = data.get("rows", [])
    if path.suffix == ".docx":
        doc = Document()
        if title:
            doc.add_heading(title, level=0)
        for line in data.get("paragraphs", []):
            doc.add_paragraph(line)
        if rows:
            table = doc.add_table(rows=len(rows), cols=max(map(len, rows)))
            table.style = "Table Grid"
            for i, row in enumerate(rows):
                for j, value in enumerate(row):
                    table.cell(i, j).text = str(value)
        doc.save(path)
    elif path.suffix == ".xlsx":
        book = Workbook()
        for index, (name, records) in enumerate(data.get("sheets", {"Data": rows}).items()):
            sheet = book.active if index == 0 else book.create_sheet()
            sheet.title = name
            sheet.freeze_panes = "A2"
            for i, row in enumerate(records, 1):
                for j, value in enumerate(row, 1):
                    set_value(sheet.cell(i, j), value, opts.formulas)
        book.save(path)
    elif path.suffix == ".pptx":
        deck = Presentation()
        for item in data["slides"]:
            slide = deck.slides.add_slide(deck.slide_layouts[1])
            slide.shapes.title.text = item["title"]
            slide.placeholders[1].text = "\n".join(item.get("bullets", []))
            if item.get("notes"):
                slide.notes_slide.notes_text_frame.text = item["notes"]
        if not deck.slides:
            raise ValueError("Provide at least one slide")
        deck.save(path)
    elif path.suffix == ".pdf":
        from reportlab.pdfgen.canvas import Canvas
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.utils import simpleSplit
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont
        font = "Helvetica"
        if opts.font:
            font = "LocalFont"
            pdfmetrics.registerFont(TTFont(font, str(opts.font)))
        pages = data.get("pages", [data.get("paragraphs", [])])
        if not opts.font and any(ord(c) > 255 for c in json.dumps([title, pages], ensure_ascii=False)):
            raise ValueError("Supply --font with a matching TTF for Unicode text")
        pdf = Canvas(str(path), pagesize=A4)
        pdf.setTitle(title)
        for page in pages:
            y = A4[1] - 56
            for text, size in [(title, 18)] + [(s, 11) for s in page]:
                for line in simpleSplit(text, font, size, A4[0] - 100):
                    if y < 52:
                        pdf.showPage()
                        y = A4[1] - 56
                    pdf.setFont(font, size)
                    pdf.drawString(50, y, line)
                    y -= size + 6
                y -= 8
            pdf.showPage()
        pdf.save()
    else:
        raise ValueError("Expected .docx, .xlsx, .pptx or .pdf")


def convert(file, dest):
    tool = shutil.which("soffice")
    if not tool:
        raise RuntimeError("Install LibreOffice and put soffice on PATH")
    with tempfile.TemporaryDirectory() as temp:
        work = Path(temp)
        subprocess.run([tool, "-env:UserInstallation=" + (work/"profile").as_uri(),
                        "--headless", "--convert-to", dest.suffix[1:], "--outdir",
                        temp, str(file.resolve())], timeout=120, check=True)
        shutil.copyfile(work / (file.stem + dest.suffix), dest)


def run(args):
    file, cmd, dest = args.file, args.action, args.output
    data = json.loads(args.data.read_text(encoding="utf-8-sig")) if args.data else {}
    ext = file.suffix
    if cmd == "create":
        create(reserve(file), data, args)
        return {"created": str(file)}
    if cmd != "inspect":
        reserve(dest)
        if cmd not in ("render", "convert") and dest.suffix != ext:
            raise ValueError("Keep the input extension")
    if cmd in ("convert", "recalc"):
        if ext not in (".docx", ".xlsx", ".pptx") or dest.suffix != (".xlsx" if cmd == "recalc" else ".pdf"):
            raise ValueError("Convert Office files to PDF or recalculate XLSX")
        if cmd == "recalc" and ext != ".xlsx":
            raise ValueError("Expected an XLSX file")
        convert(file, dest)
    elif ext == ".pdf":
        reader = PdfReader(file)
        chosen = select(args.pages, len(reader.pages))
        if cmd == "inspect":
            return {"pages": [reader.pages[i].extract_text() for i in chosen],
                    "fields": list(reader.get_fields() or {})}
        if cmd == "render":
            import pypdfium2
            with pypdfium2.PdfDocument(str(file)) as pdf:
                dest.mkdir()
                for i in chosen:
                    pdf[i].render(scale=1.5).to_pil().save(dest / f"page-{i+1}.png")
        elif cmd in ("split", "merge", "fill", "annotate"):
            writer = PdfWriter()
            if cmd == "annotate":
                from pypdf.annotations import FreeText
                writer.clone_document_from_reader(reader)
                if not isinstance(data, list) or not data:
                    raise ValueError("Supply a list of page, rect and text entries")
                for item in data:
                    page = select(str(item["page"]), len(reader.pages))[0]
                    box = reader.pages[page].cropbox
                    x0, y0, x1, y1 = item["rect"]
                    if not (box.left <= x0 < x1 <= box.right and box.bottom <= y0 < y1 <= box.top):
                        raise ValueError("Annotation outside page")
                    writer.add_annotation(page_number=page, annotation=FreeText(
                        text=item["text"], rect=(x0, y0, x1, y1), border_color=None))
            elif cmd == "fill":
                if not data or set(data) - set(reader.get_fields() or {}):
                    raise ValueError("Unknown or empty form field selection")
                writer.clone_document_from_reader(reader)
                for page in writer.pages:
                    if "/Annots" in page:
                        writer.update_page_form_field_values(page, data, auto_regenerate=False)
            else:
                writer.append(reader, pages=chosen)
                if cmd == "merge":
                    if not args.extra:
                        raise ValueError("Give additional PDFs after input")
                    for other in args.extra:
                        writer.append(str(other))
            writer.write(str(dest))
        else:
            raise ValueError("Unsupported PDF operation")
    elif ext in (".docx", ".pptx", ".xlsx"):
        with ZipFile(file) as z:
            if sum(i.file_size for i in z.infolist()) > 256 * 1024**2 or z.testzip():
                raise ValueError("Invalid or oversized document")
        if ext == ".xlsx":
            book = load_workbook(file, data_only=args.cached and cmd == "inspect")
            if cmd == "inspect":
                return {s.title: list(s.values) for s in book}
            if cmd != "patch":
                raise ValueError("Use patch to edit a spreadsheet")
            for sheet, edits in data.items():
                for address, value in edits.items():
                    set_value(book[sheet][address], value, args.formulas)
            book.save(dest)
        else:
            doc = Document(file) if ext == ".docx" else Presentation(file)
            if cmd == "inspect":
                if ext == ".docx":
                    return {"paragraphs": [p.text for p in paragraphs(doc)]}
                return {"slides": [[p.text for p in slide_paragraphs(s)] for s in doc.slides]}
            if cmd == "comment" and ext == ".docx":
                if not args.find or not args.with_text:
                    raise ValueError("Specify --find and --with-text")
                match = next((p for p in paragraphs(doc) if args.find in p.text and p.runs), None)
                if match is None:
                    raise ValueError("Paragraph not found")
                doc.add_comment(match.runs, text=args.with_text, author="Ple Review")
            elif cmd == "reorder" and ext == ".pptx":
                order = select(args.pages, len(doc.slides))
                if sorted(order) != list(range(len(doc.slides))):
                    raise ValueError("Specify each slide exactly once")
                ids = doc.slides._sldIdLst
                original = list(ids)
                for i in order:
                    ids.append(original[i])
            elif cmd == "replace":
                items = paragraphs(doc) if ext == ".docx" else (p for s in doc.slides for p in slide_paragraphs(s))
                replace_text(items, args.find, args.with_text)
            else:
                raise ValueError("Unsupported action")
            doc.save(dest)
    else:
        raise ValueError("Unknown input extension")
    return {"output": str(dest)}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("action", choices="create inspect replace comment patch reorder split merge fill annotate render recalc convert".split())
    cli.add_argument("file", type=Path)
    cli.add_argument("extra", nargs="*", type=Path)
    for key in ("output", "data", "font"):
        cli.add_argument("--"+key, type=Path)
    cli.add_argument("--pages", help="Comma-separated 1-based page numbers")
    cli.add_argument("--find")
    cli.add_argument("--with-text")
    cli.add_argument("--formulas", action="store_true", help="Allow trusted formula input")
    cli.add_argument("--cached", action="store_true")
    print(json.dumps(run(cli.parse_args()), default=str))
