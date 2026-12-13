import { describe, expect, it } from "vitest";
import { csvCell, csvDownload, jsonDownload, toCsv } from "@/lib/csv";

describe("csvCell", () => {
  it("quotes every cell and doubles inner quotes", () => {
    expect(csvCell("plain")).toBe('"plain"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
  });

  it("keeps commas and line breaks inside the quotes", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell("line one\nline two")).toBe('"line one\nline two"');
    expect(csvCell("a\r\nb")).toBe('"a\r\nb"');
  });

  it.each(["=SUM(A1:A2)", "+1", "-2", "@cmd", "\tx", "\rx"])(
    "prefixes a formula-like cell %j with an apostrophe",
    (v) => {
      expect(csvCell(v)).toBe(`"'${v}"`);
    },
  );

  it("guards a formula even when it also needs quoting", () => {
    expect(csvCell('=HYPERLINK("http://x","y")')).toBe('"\'=HYPERLINK(""http://x"",""y"")"');
    expect(csvCell("=1,2")).toBe('"\'=1,2"');
  });

  it("leaves text that merely contains those characters alone", () => {
    expect(csvCell("a=b")).toBe('"a=b"');
    expect(csvCell("user@example.test")).toBe('"user@example.test"');
  });

  it("writes nothing for null and undefined, never 0", () => {
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
    expect(csvCell(0)).toBe('"0"');
    expect(csvCell(false)).toBe('"false"');
  });

  it("writes dates as ISO strings and objects as JSON", () => {
    expect(csvCell(new Date("2026-01-02T03:04:05.000Z"))).toBe('"2026-01-02T03:04:05.000Z"');
    expect(csvCell({ a: "b" })).toBe('"{""a"":""b""}"');
    expect(csvCell(["x"])).toBe('"[""x""]"');
  });

  it("guards a negative number, which a spreadsheet would read as a formula start", () => {
    expect(csvCell(-5)).toBe('"\'-5"');
  });
});

describe("toCsv", () => {
  it("writes a header row, CRLF line endings and a trailing line break", () => {
    expect(
      toCsv(
        ["name", "note"],
        [
          ["A", "x,y"],
          ["B", null],
        ],
      ),
    ).toBe('"name","note"\r\n"A","x,y"\r\n"B",""\r\n');
  });

  it("writes only the header for no rows", () => {
    expect(toCsv(["a"], [])).toBe('"a"\r\n');
  });
});

describe("downloads", () => {
  it("serves CSV as an attachment that is never cached", async () => {
    const res = csvDownload("x.csv", '"a"\r\n');
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="x.csv"');
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe('"a"\r\n');
  });

  it("serves JSON as an attachment", async () => {
    const res = jsonDownload("x.json", [{ a: 1 }]);
    expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(JSON.parse(await res.text())).toEqual([{ a: 1 }]);
  });
});
