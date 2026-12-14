import { describe, expect, it } from "vitest";
import { withExplicitSslMode } from "@/lib/db/ssl";

const base = "postgresql://u:p@db.example.com/app";

describe("withExplicitSslMode", () => {
  it.each(["prefer", "require", "verify-ca"])("names verify-full for sslmode=%s", (mode) => {
    expect(withExplicitSslMode(`${base}?sslmode=${mode}`)).toBe(`${base}?sslmode=verify-full`);
  });

  it("keeps other parameters around it", () => {
    expect(withExplicitSslMode(`${base}?channel_binding=require&sslmode=require&x=1`)).toBe(
      `${base}?channel_binding=require&sslmode=verify-full&x=1`,
    );
  });

  it("leaves disable, verify-full and a missing sslmode alone", () => {
    for (const url of [`${base}?sslmode=disable`, `${base}?sslmode=verify-full`, base]) {
      expect(withExplicitSslMode(url)).toBe(url);
    }
  });

  it("does not touch channel_binding=require", () => {
    const url = `${base}?channel_binding=require`;
    expect(withExplicitSslMode(url)).toBe(url);
  });
});
