import { describe, expect, it } from "vitest";
import { defaultDisplayName, isGoogleReviewUrl } from "@/lib/reviews/shared";

describe("defaultDisplayName", () => {
  it("shortens to first name and last initial", () => {
    expect(defaultDisplayName("Priya  Sharma")).toBe("Priya S.");
    expect(defaultDisplayName("Anil Kumar Verma")).toBe("Anil V.");
  });
  it("keeps a single name and handles empty input", () => {
    expect(defaultDisplayName("Ravi")).toBe("Ravi");
    expect(defaultDisplayName("  ")).toBe("A parent");
  });
});

describe("isGoogleReviewUrl", () => {
  it("accepts Google Business Profile review links", () => {
    expect(isGoogleReviewUrl("https://g.page/r/CabcDEF123/review")).toBe(true);
    expect(isGoogleReviewUrl("https://search.google.com/local/writereview?placeid=ChIJ123")).toBe(true);
    expect(isGoogleReviewUrl("https://www.google.co.in/maps/place/x")).toBe(true);
  });
  it("rejects other hosts, look-alikes and plain http", () => {
    expect(isGoogleReviewUrl("https://example.com/review")).toBe(false);
    expect(isGoogleReviewUrl("https://google.com.evil.io/review")).toBe(false);
    expect(isGoogleReviewUrl("http://g.page/r/x/review")).toBe(false);
    expect(isGoogleReviewUrl("not a url")).toBe(false);
  });
});
